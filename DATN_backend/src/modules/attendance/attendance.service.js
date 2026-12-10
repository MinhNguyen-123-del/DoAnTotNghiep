const mongoose = require("mongoose");
const AdministrativeClass = require(
    "../administrative-class/administrative-class.model"
);
const scheduleService = require(
    "./schedule/course-schedule.service"
);
const Subject = require("../academic/models/subject.model");
const Semester = require("../academic/models/semester.model");
const { withSemesterLock } = require("../academic/semester-lifecycle.service");
const StudentProfile = require("../students/student-profile.model");
const User = require("../users/user.model");
const AcademicAlert = require("../analytics/academic-alert.model");

const CourseClass = require("./models/course-class.model");
const CourseEnrollment = require("./models/course-enrollment.model");
const CourseSession = require("./models/course-session.model");
const AttendanceRecord = require("./models/attendance-record.model");

const CONFIG = require("./attendance.config");
const courseAccessService = require(
    "./course-access.service"
);
// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateObjectId = (id, fieldName) => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${fieldName} khong hop le`);
    }
};

const findOrThrow = async (Model, id, name) => {
    validateObjectId(id, `${name} ID`);

    const document = await Model.findById(id);

    if (!document) {
        throw createError(`Khong tim thay ${name}`, 404);
    }

    return document;
};

const ensureClassAccess = async (
    courseClass,
    requester
) => {
    return courseAccessService.ensureCourseClassAccess(
        courseClass,
        requester
    );
};
const getValidAdministrativeClass = async (classId) => {
    const administrativeClass = await findOrThrow(
        AdministrativeClass,
        classId,
        "lop hanh chinh"
    );

    if (administrativeClass.status !== "active") {
        throw createError(
            "Lop hanh chinh khong hoat dong",
            422
        );
    }

    return administrativeClass;
};
// =====================================================
// 2. TINH TOAN CHUYEN CAN
// =====================================================

const calculateAttendanceResult = (courseClass, records) => {
    if (!courseClass.attendanceRequired) {
        return {
            attendanceRequired: false,
            absentCount: 0,
            lateCount: 0,
            excusedCount: 0,
            equivalentAbsences: 0,
            maxAllowedAbsences: null,
            status: "not_required",
            isWarning: false,
            isExamIneligible: false
        };
    }

    const absentCount = records.filter(
        record => record.status === "absent"
    ).length;

    const lateCount = records.filter(
        record => record.status === "late"
    ).length;

    const excusedCount = records.filter(
        record => record.status === "excused"
    ).length;

    const equivalentAbsences =
        absentCount +
        Math.floor(lateCount / CONFIG.LATE_PER_ABSENCE);

    const maxAllowedAbsences = Number(
        courseClass.maxAllowedAbsences
    );

    const isExamIneligible =
        equivalentAbsences > maxAllowedAbsences;

    const isWarning =
        equivalentAbsences > 0 &&
        equivalentAbsences >= maxAllowedAbsences &&
        !isExamIneligible;

    return {
        attendanceRequired: true,
        absentCount,
        lateCount,
        excusedCount,
        equivalentAbsences,
        maxAllowedAbsences,
        status: isExamIneligible
            ? "exam_ineligible"
            : isWarning
                ? "warning"
                : "normal",
        isWarning,
        isExamIneligible
    };
};

// =====================================================
// 3. QUAN LY LOP HOC PHAN
// =====================================================

const createCourseClassUnlocked = async (data) => {
    const subject = await findOrThrow(
        Subject,
        data.subject,
        "mon hoc"
    );
    if (subject.status !== "active") throw createError("Không thể tạo lớp học phần cho môn đã ngừng hoạt động", 409);

    await findOrThrow(
        Semester,
        data.semester,
        "hoc ky"
    );

    if (data.instructor) {
        const instructor = await findOrThrow(
            User,
            data.instructor,
            "giang vien"
        );

        if (instructor.role !== "instructor") {
            throw createError(
                "Nguoi duoc phan cong phai co role instructor"
            );
        }
    }

    const attendanceRequired =
        data.attendanceRequired !== false;

    const defaultTotalSessions =
        Number(subject.credits) *
        CONFIG.SESSIONS_PER_CREDIT;

    const totalSessions = attendanceRequired
        ? Number(data.totalSessions ?? defaultTotalSessions)
        : 0;

    const maxAllowedAbsences = attendanceRequired
        ? Number(
            data.maxAllowedAbsences ??
            Math.floor(totalSessions * 0.2)
        )
        : 0;

    if (
        attendanceRequired &&
        (!Number.isInteger(totalSessions) || totalSessions < 1)
    ) {
        throw createError(
            "Tong so buoi hoc phai la so nguyen duong"
        );
    }

    if (
        !Number.isInteger(maxAllowedAbsences) ||
        maxAllowedAbsences < 0
    ) {
        throw createError(
            "So buoi nghi toi da khong hop le"
        );
    }

    if (
        attendanceRequired &&
        maxAllowedAbsences > totalSessions
    ) {
        throw createError(
            "So buoi nghi toi da khong duoc vuot qua tong so buoi hoc",
            422
        );
    }

    try {
        return await CourseClass.create({
            ...data,
            gradingComponents: CourseClass.getDefaultGradingComponents(),
            attendanceRequired,
            totalSessions,
            maxAllowedAbsences
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Ma lop hoc phan da ton tai",
                409
            );
        }

        throw error;
    }
};

const createCourseClass = async data => withSemesterLock(data.semester, () => createCourseClassUnlocked(data));

const getCourseClasses = async (requester) => {
    const filter = await courseAccessService.getCourseClassFilter(
        requester
    );

    return CourseClass.find(filter)
        .populate("subject", "subjectCode subjectName credits")
        .populate("semester", "semesterCode semesterName academicYear")
        .populate("instructor", "email role")
        .populate({ path: "administrativeClass", select: "classCode className cohort major", populate: { path: "major", select: "name majorCode faculty", populate: { path: "faculty", select: "name facultyCode" } } })
        .sort({ createdAt: -1 })
        .lean();
};

// =====================================================
// 4. GHI DANH SINH VIEN
// =====================================================

const enrollStudents = async (courseClassId, studentIds) => {
    const courseClass = await findOrThrow(
        CourseClass,
        courseClassId,
        "lop hoc phan"
    );

    const classFaculty = await courseAccessService.getCourseClassFaculty(
        courseClass
    );

    if (!classFaculty || classFaculty.status !== "active") {
        throw createError("Lop hoc phan chua co khoa hop le", 422);
    }

    if (
        !Array.isArray(studentIds) ||
        studentIds.length === 0
    ) {
        throw createError(
            "Danh sach sinh vien khong duoc de trong"
        );
    }

    const uniqueStudentIds = [
        ...new Set(studentIds.map(String))
    ];
    const cohortSemester = courseClass.cohortSemester ? await require("../academic/cohort-semester.model").findOne({_id:courseClass.cohortSemester,isDeleted:false}).populate("curriculumVersion").lean() : null;
    if (courseClass.cohortSemester && !cohortSemester) throw createError("Học kỳ của khóa không còn hoạt động", 409);

    for (const studentId of uniqueStudentIds) {
        const student = await findOrThrow(
            StudentProfile,
            studentId,
            "sinh vien"
        );

        if (!student.administrativeClass) {
            throw createError("Sinh vien chua duoc gan lop hanh chinh", 422);
        }
        if (cohortSemester && (String(student.administrativeClass)!==String(courseClass.administrativeClass) || String(student.curriculumVersion)!==String(cohortSemester.curriculumVersion?._id) || student.academicStatus!=="studying")) throw createError("Sinh viên không thuộc lớp, phiên bản hoặc trạng thái học tập phù hợp", 422);

        const studentFaculty = await courseAccessService.getCourseClassFaculty({
            administrativeClass: student.administrativeClass
        });

        if (!studentFaculty || studentFaculty.status !== "active") {
            throw createError("Khong xac dinh duoc khoa hop le cua sinh vien", 422);
        }

        if (String(studentFaculty._id) !== String(classFaculty._id)) {
            throw createError("Khong the ghi danh sinh vien khac khoa", 422);
        }
    }

    await CourseEnrollment.bulkWrite(
        uniqueStudentIds.map(studentId => ({
            updateOne: {
                filter: {
                    courseClass: courseClassId,
                    student: studentId
                },
                update: {
                    $set: {
                        status: "enrolled"
                    },
                    $setOnInsert: {
                        courseClass: courseClassId,
                        student: studentId
                    }
                },
                upsert: true
            }
        }))
    );

    return CourseEnrollment.find({
        courseClass: courseClassId,
        student: { $in: uniqueStudentIds }
    })
        .populate("student", "studentCode fullName")
        .lean();
};
// =====================================================
// TU DONG GHI DANH SINH VIEN THEO LOP HANH CHINH
// =====================================================

const enrollAdministrativeClassStudents = async (
    courseClassId
) => {
    const courseClass = await findOrThrow(
        CourseClass,
        courseClassId,
        "lop hoc phan"
    );

    if (!courseClass.administrativeClass) {
        throw createError(
            "Lop hoc phan chua duoc gan lop hanh chinh",
            422
        );
    }

    if (courseClass.status !== "planned") {
        throw createError(
            "Chi duoc ghi danh khi lop hoc phan o trang thai planned",
            422
        );
    }

    const administrativeClass =
        await getValidAdministrativeClass(
            courseClass.administrativeClass
        );

    const students = await StudentProfile.find({
        administrativeClass: administrativeClass._id,
        academicStatus: "studying"
    })
        .select("_id")
        .lean();

    if (students.length === 0) {
        throw createError(
            "Lop hanh chinh khong co sinh vien dang hoc",
            422
        );
    }

    const studentIds = students.map(
        student => student._id
    );

    // Tai su dung ham ghi danh da co
    const enrollments = await enrollStudents(
        courseClassId,
        studentIds
    );

    return {
        courseClass: {
            id: courseClass._id,
            classCode: courseClass.classCode,
            name: courseClass.name
        },
        administrativeClass: {
            id: administrativeClass._id,
            classCode: administrativeClass.classCode,
            className: administrativeClass.className
        },
        totalStudents: students.length,
        enrolledStudents: enrollments.length,
        enrollments
    };
};
// =====================================================
// 5. TAO BUOI HOC
// =====================================================

const createCourseSession = async (
    courseClassId,
    data,
    requester
) => {
    const courseClass = await findOrThrow(
        CourseClass,
        courseClassId,
        "lop hoc phan"
    );

    await ensureClassAccess(courseClass, requester);

    if (
        ["cancelled", "completed"].includes(courseClass.status)
    ) {
        throw createError(
            "Khong the tao buoi hoc cho lop da ket thuc hoac bi huy",
            422
        );
    }

    if (!courseClass.attendanceRequired) {
        throw createError(
            "Lop hoc phan nay khong ap dung diem danh",
            422
        );
    }

    const sessionNumber = Number(data.sessionNumber);
    const sessionDate = new Date(data.sessionDate);

    if (
        !Number.isInteger(sessionNumber) ||
        sessionNumber < 1
    ) {
        throw createError(
            "So thu tu buoi hoc khong hop le"
        );
    }

    if (Number.isNaN(sessionDate.getTime())) {
        throw createError(
            "Ngay hoc khong hop le"
        );
    }

    if (sessionNumber > courseClass.totalSessions) {
        throw createError(
            "So buoi hoc vuot qua tong so buoi cua lop",
            422
        );
    }

    try {
        return await CourseSession.create({
            courseClass: courseClassId,
            sessionNumber,
            sessionDate,
            note: data.note || "",
            attendanceSyncStatus: "not_required"
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Buoi hoc nay da ton tai",
                409
            );
        }

        throw error;
    }
};

// =====================================================
// 6. TONG HOP CHUYEN CAN SINH VIEN
// =====================================================

const getStudentAttendanceSummary = async (
    courseClass,
    studentId
) => {
    const sessions = await CourseSession.find({
        courseClass: courseClass._id,
        status: "completed"
    })
        .select("_id")
        .lean();

    const sessionIds = sessions.map(
        session => session._id
    );

    const records = sessionIds.length
        ? await AttendanceRecord.find({
            courseSession: { $in: sessionIds },
            student: studentId
        }).lean()
        : [];

    return {
        student: studentId,
        completedSessionCount: sessions.length,
        ...calculateAttendanceResult(courseClass, records)
    };
};

// =====================================================
// 7. CAP NHAT CANH BAO
// =====================================================

const updateAttendanceAlert = async (
    courseClass,
    studentId
) => {
    const summary = await getStudentAttendanceSummary(
        courseClass,
        studentId
    );

    const syncAlert = async (
        type,
        shouldBeActive,
        payload
    ) => {
        const filter = {
            student: studentId,
            courseClass: courseClass._id,
            type
        };

        if (!shouldBeActive) {
            await AcademicAlert.updateMany(
                {
                    ...filter,
                    status: "active"
                },
                {
                    $set: {
                        status: "resolved",
                        resolvedAt: new Date()
                    }
                }
            );

            return;
        }

        const alert = await AcademicAlert.findOne({
            ...filter,
            status: "active"
        });

        if (alert) {
            Object.assign(alert, payload, {
                detectedAt: new Date()
            });

            await alert.save();
            return;
        }

        try {
            await AcademicAlert.create({
                ...filter,
                semester: courseClass.semester,
                ...payload,
                status: "active"
            });
        } catch (error) {
            if (error.code !== 11000) {
                throw error;
            }

            const activeAlert = await AcademicAlert.findOne({
                ...filter,
                status: "active"
            });

            if (!activeAlert) {
                throw error;
            }

            Object.assign(activeAlert, payload, {
                detectedAt: new Date()
            });

            await activeAlert.save();
        }
    };

    const details = {
        ...summary,
        courseClassCode: courseClass.classCode,
        subject: courseClass.subject
    };

    await syncAlert(
        "attendance_warning",
        summary.isWarning,
        {
            severity: "medium",
            title: "Canh bao nghi hoc",
            message: "Sinh vien da cham nguong nghi hoc toi da.",
            details
        }
    );

    await syncAlert(
        "exam_ineligible",
        summary.isExamIneligible,
        {
            severity: "high",
            title: "Khong du dieu kien du thi",
            message: "Sinh vien da vuot qua so buoi nghi toi da.",
            details
        }
    );

    return summary;
};

// =====================================================
// 8. KHOA VA DONG BO CANH BAO
// =====================================================

// Khoa theo buoi hoc de tranh hai request
// cung luu diem danh mot buoi tai cung thoi diem.

const claimSync = async (
    sessionId,
    allowStale = false
) => {
    const filter = {
        _id: sessionId,
        attendanceSyncStatus: {
            $ne: "processing"
        }
    };

    if (allowStale) {
        filter.$or = [
            {
                attendanceSyncStatus: {
                    $ne: "processing"
                }
            },
            {
                attendanceSyncStatus: "processing",
                attendanceSyncStartedAt: {
                    $lt: new Date(
                        Date.now() - 10 * 60 * 1000
                    )
                }
            },
            {
                attendanceSyncStatus: "processing",
                attendanceSyncStartedAt: null
            }
        ];

        delete filter.attendanceSyncStatus;
    }

    return CourseSession.findOneAndUpdate(
        filter,
        {
            $set: {
                attendanceSyncStatus: "processing",
                attendanceSyncStartedAt: new Date(),
                attendanceSyncedAt: null,
                attendanceSyncError: ""
            }
        },
        { new: true }
    );
};

const markSyncResult = async (
    sessionId,
    status,
    errorMessage = ""
) => {
    await CourseSession.updateOne(
        {
            _id: sessionId,
            attendanceSyncStatus: "processing"
        },
        {
            $set: {
                attendanceSyncStatus: status,
                attendanceSyncedAt:
                    status === "synced"
                        ? new Date()
                        : null,
                attendanceSyncError:
                    status === "failed"
                        ? String(errorMessage).slice(0, 1000)
                        : "",
                attendanceSyncStartedAt: null
            }
        }
    );
};

const syncSessionAlerts = async (
    courseClass,
    studentIds
) => {
    const summaries = [];

    for (const studentId of studentIds) {
        const summary = await updateAttendanceAlert(
            courseClass,
            studentId
        );

        summaries.push(summary);
    }

    return summaries;
};


// =====================================================
// 9. API DONG BO LAI CANH BAO
// =====================================================

const resyncAttendanceAlerts = async (
    courseSessionId,
    requester
) => {
    if (requester.role !== "admin") {
        throw createError(
            "Chi Admin duoc dong bo lai canh bao",
            403
        );
    }

    const session = await findOrThrow(
        CourseSession,
        courseSessionId,
        "buoi hoc"
    );

    if (session.status !== "completed") {
        throw createError(
            "Chi dong bo buoi hoc da diem danh",
            422
        );
    }

    const courseClass = await findOrThrow(
        CourseClass,
        session.courseClass,
        "lop hoc phan"
    );

    if (!courseClass.attendanceRequired) {
        throw createError(
            "Lop nay khong yeu cau diem danh",
            422
        );
    }

    const claimed = await claimSync(
        session._id,
        true
    );

    if (!claimed) {
        throw createError(
            "Buoi hoc dang dong bo",
            409
        );
    }

    try {
        const enrollments = await CourseEnrollment.find({
            courseClass: courseClass._id,
            status: "enrolled"
        })
            .select("student")
            .lean();

        const studentIds = enrollments.map(
            enrollment => String(enrollment.student)
        );

        if (!studentIds.length) {
            throw createError(
                "Lop khong co sinh vien dang ghi danh",
                422
            );
        }

        const recordCount =
            await AttendanceRecord.countDocuments({
                courseSession: session._id,
                student: {
                    $in: studentIds
                }
            });

        if (recordCount !== studentIds.length) {
            throw createError(
                "Du lieu diem danh chua du. Can luu lai diem danh truoc khi dong bo",
                422
            );
        }

        const summaries = await syncSessionAlerts(
            courseClass,
            studentIds
        );

        // Khoi phuc trang thai lop neu lan luu truoc
        // da diem danh nhung chua cap nhat trang thai.

        await CourseClass.updateOne(
            {
                _id: courseClass._id,
                status: "planned"
            },
            {
                $set: {
                    status: "ongoing"
                }
            },
            {
                runValidators: true
            }
        );

        await markSyncResult(
            session._id,
            "synced"
        );

        return {
            sessionId: session._id,
            attendanceSyncStatus: "synced",
            summaries
        };

    } catch (error) {

        await markSyncResult(
            session._id,
            "failed",
            error.message
        );

        throw error;
    }
};

// =====================================================
// 10. LUU DIEM DANH
// =====================================================

const saveAttendanceRecords = async (
    courseSessionId,
    records,
    requester
) => {

    // =================================================
    // 10.1. KIEM TRA BUOI HOC VA LOP HOC PHAN
    // =================================================

    const session = await findOrThrow(
        CourseSession,
        courseSessionId,
        "buoi hoc"
    );

    const courseClass = await findOrThrow(
        CourseClass,
        session.courseClass,
        "lop hoc phan"
    );

    await ensureClassAccess(
        courseClass,
        requester
    );

    if (
        ["cancelled", "completed"].includes(
            courseClass.status
        )
    ) {
        throw createError(
            "Khong the diem danh lop hoc phan da ket thuc hoac bi huy",
            422
        );
    }

    if (!courseClass.attendanceRequired) {
        throw createError(
            "Lop hoc phan nay khong ap dung diem danh",
            422
        );
    }

    if (
        !Array.isArray(records) ||
        records.length === 0
    ) {
        throw createError(
            "Danh sach diem danh khong duoc de trong"
        );
    }

    if (session.status === "cancelled") {
        throw createError(
            "Khong the diem danh buoi hoc da huy",
            422
        );
    }

    // =================================================
    // 10.2. KIEM TRA DU LIEU DIEM DANH
    // =================================================

    const studentIds = records.map(
        record => String(record.student)
    );

    if (
        new Set(studentIds).size !== studentIds.length
    ) {
        throw createError(
            "Danh sach diem danh co sinh vien trung lap"
        );
    }

    for (const record of records) {

        validateObjectId(
            record.student,
            "Student ID"
        );

        if (
            !CONFIG.ATTENDANCE_STATUSES.includes(
                record.status
            )
        ) {
            throw createError(
                "Trang thai diem danh khong hop le"
            );
        }
    }

    // =================================================
    // 10.3. KIEM TRA SINH VIEN DA GHI DANH
    // =================================================

    const enrollments = await CourseEnrollment.find({
        courseClass: courseClass._id,
        status: "enrolled"
    })
        .select("student")
        .lean();

    const enrolledStudentIds = new Set(
        enrollments.map(
            enrollment => String(enrollment.student)
        )
    );

    const includesOnlyEnrolledStudents =
        studentIds.every(
            studentId =>
                enrolledStudentIds.has(studentId)
        );

    if (
        !includesOnlyEnrolledStudents ||
        studentIds.length !== enrolledStudentIds.size
    ) {
        throw createError(
            "Diem danh phai bao gom dung tat ca sinh vien dang ghi danh",
            422
        );
    }

    // =================================================
    // 10.4. KHOA BUOI HOC TRUOC KHI LUU
    // =================================================

    const claimed = await claimSync(
        session._id,
        false
    );

    if (!claimed) {
        throw createError(
            "Buoi hoc dang duoc xu ly. Vui long thu lai sau",
            409
        );
    }

    try {

        // =============================================
        // 10.5. LUU DU LIEU DIEM DANH
        // =============================================

        await AttendanceRecord.bulkWrite(

            records.map(record => ({

                updateOne: {

                    filter: {
                        courseSession: session._id,
                        student: record.student
                    },

                    update: {

                        $set: {
                            status: record.status,
                            note: record.note || "",
                            recordedBy: requester.userId
                        },

                        $setOnInsert: {
                            courseSession: session._id,
                            student: record.student
                        }
                    },

                    upsert: true
                }
            }))
        );

        // =============================================
        // 10.6. CAP NHAT TRANG THAI BUOI HOC
        // =============================================

        await CourseSession.updateOne(
            {
                _id: session._id,
                attendanceSyncStatus: "processing"
            },
            {
                $set: {
                    status: "completed"
                }
            }
        );

        // =============================================
        // 10.7. DONG BO CANH BAO CHUYEN CAN
        // =============================================

        const summaries = await syncSessionAlerts(
            courseClass,
            studentIds
        );

        // =============================================
        // 10.8. TU DONG BAT DAU LOP HOC PHAN
        // =============================================

        // Sau khi luu diem danh thanh cong,
        // chuyen lop tu planned sang ongoing.
        // Khong thay doi lop da ongoing.

        await CourseClass.updateOne(
            {
                _id: courseClass._id,
                status: "planned"
            },
            {
                $set: {
                    status: "ongoing"
                }
            },
            {
                runValidators: true
            }
        );

        // =============================================
        // 10.9. DANH DAU DONG BO THANH CONG
        // =============================================

        await markSyncResult(
            session._id,
            "synced"
        );

        return summaries;

    } catch (error) {

        await markSyncResult(
            session._id,
            "failed",
            error.message
        );

        throw error;
    }
};

// =====================================================
// 11. TONG HOP CHUYEN CAN CUA LOP
// =====================================================

const getCourseClassSummary = async (
    courseClassId,
    requester
) => {
    const courseClass = await findOrThrow(
        CourseClass,
        courseClassId,
        "lop hoc phan"
    );

    await ensureClassAccess(courseClass, requester);

    const enrollments = await CourseEnrollment.find({
        courseClass: courseClass._id,
        status: "enrolled"
    })
        .populate(
            "student",
            "studentCode fullName"
        )
        .lean();

    const students = [];

    for (const enrollment of enrollments) {
        if (!enrollment.student) continue;

        const summary =
            await getStudentAttendanceSummary(
                courseClass,
                enrollment.student._id
            );

        students.push({
            student: enrollment.student,
            ...summary
        });
    }

    return {
        courseClass,
        students
    };
};

// =====================================================
// 12. SINH VIEN XEM CHUYEN CAN
// =====================================================

const getStudentAttendance = async (
    studentId,
    requester
) => {
    const student = await findOrThrow(
        StudentProfile,
        studentId,
        "sinh vien"
    );

    if (
        requester.role === "student" &&
        String(student.user) !== String(requester.userId)
    ) {
        throw createError(
            "Ban khong co quyen xem du lieu nay",
            403
        );
    }

    if (
        !["student", "admin"].includes(
            requester.role
        )
    ) {
        throw createError(
            "Ban khong co quyen xem du lieu nay",
            403
        );
    }

    const enrollments = await CourseEnrollment.find({
        student: studentId,
        status: "enrolled"
    })
        .populate({
            path: "courseClass",
            populate: [
                {
                    path: "subject",
                    select: "subjectCode subjectName credits"
                },
                {
                    path: "semester",
                    select: "semesterCode semesterName"
                }
            ]
        })
        .lean();

    const classes = [];

    for (const enrollment of enrollments) {
        const courseClass = enrollment.courseClass;

        if (!courseClass) continue;

        const summary =
            await getStudentAttendanceSummary(
                courseClass,
                studentId
            );

        const sessions = await CourseSession.find({
            courseClass: courseClass._id
        })
            .sort({ sessionNumber: 1 })
            .lean();

        const sessionIds = sessions.map(
            session => session._id
        );

        const records = sessionIds.length
            ? await AttendanceRecord.find({
                courseSession: {
                    $in: sessionIds
                },
                student: studentId
            }).lean()
            : [];

        const recordBySessionId = new Map(
            records.map(record => [
                String(record.courseSession),
                record
            ])
        );

        const history = sessions.map(session => {
            const record = recordBySessionId.get(
                String(session._id)
            );

            return {
                sessionId: session._id,
                sessionNumber: session.sessionNumber,
                sessionDate: session.sessionDate,
                sessionStatus: session.status,
                attendanceStatus:
                    record?.status || "not_recorded",
                note: record?.note || ""
            };
        });

        classes.push({
            courseClass,
            ...summary,
            history
        });
    }

    return {
        student: {
            id: student._id,
            studentCode: student.studentCode,
            fullName: student.fullName
        },
        classes
    };
};

// =====================================================
// 13. KIEM TRA DIEU KIEN DU THI THEO CHUYEN CAN
// =====================================================

const getStudentExamEligibility = async (
    studentId,
    subjectId,
    semesterId
) => {
    validateObjectId(studentId, "Student ID");
    validateObjectId(subjectId, "Subject ID");
    validateObjectId(semesterId, "Semester ID");

    const courseClasses = await CourseClass.find({
        subject: subjectId,
        semester: semesterId,
        attendanceRequired: true,
        status: { $ne: "cancelled" }
    }).lean();

    if (courseClasses.length === 0) {
        return {
            eligible: true,
            attendanceRequired: false,
            classes: []
        };
    }

    const courseClassIds = courseClasses.map(
        courseClass => courseClass._id
    );

    const enrollments = await CourseEnrollment.find({
        courseClass: { $in: courseClassIds },
        student: studentId,
        status: "enrolled"
    }).lean();

    const enrolledClassIds = new Set(
        enrollments.map(enrollment => String(enrollment.courseClass))
    );

    const classes = [];

    for (const courseClass of courseClasses) {
        if (!enrolledClassIds.has(String(courseClass._id))) {
            continue;
        }

        classes.push({
            courseClass: {
                id: courseClass._id,
                classCode: courseClass.classCode,
                name: courseClass.name
            },
            ...(await getStudentAttendanceSummary(
                courseClass,
                studentId
            ))
        });
    }

    const ineligibleClasses = classes.filter(
        item => item.isExamIneligible
    );

    return {
        eligible: ineligibleClasses.length === 0,
        attendanceRequired: classes.length > 0,
        classes,
        ineligibleClasses
    };
};

// =====================================================
// 14. EXPORT
// =====================================================

module.exports = {
    createCourseClassUnlocked,
    createCourseClass,
    getCourseClasses,
    enrollStudents,
    enrollAdministrativeClassStudents,
    createCourseSession,
    saveAttendanceRecords,
    resyncAttendanceAlerts,
    getCourseClassSummary,
    getStudentAttendance,
    getStudentExamEligibility,
    getStudentAttendanceSummary,
    calculateAttendanceResult
};
