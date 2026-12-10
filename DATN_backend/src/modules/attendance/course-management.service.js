
const mongoose = require("mongoose");

const CourseClass = require(
    "./models/course-class.model"
);

const CourseEnrollment = require(
    "./models/course-enrollment.model"
);

const CourseSession = require(
    "./models/course-session.model"
);

const AttendanceRecord = require(
    "./models/attendance-record.model"
);

const AcademicRecord = require(
    "../academic/models/academic-record.model"
);

const attendanceService = require(
    "./attendance.service"
);
const courseAccessService = require("./course-access.service");

require("./models/classroom.model");

// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (
    message,
    statusCode = 400
) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================================
// 2. KIEM TRA QUYEN QUAN LY LOP HOC PHAN
// =====================================================

// =====================================================
// 3. LAY DU LIEU QUAN LY LOP HOC PHAN
// =====================================================

const getCourseManagement = async (
    courseClassId,
    requester
) => {

    // Kiem tra ID lop hoc phan

    if (!mongoose.isValidObjectId(courseClassId)) {
        throw createError(
            "ID lớp học phần không hợp lệ",
            400
        );
    }

    // Tim lop hoc phan

    const courseClass = await CourseClass.findById(
        courseClassId
    );

    if (!courseClass) {
        throw createError(
            "Không tìm thấy lớp học phần",
            404
        );
    }

    // Kiem tra quyen truy cap

    await courseAccessService.ensureCourseClassAccess(
        courseClass,
        requester
    );

    // Lay thong tin chi tiet lop hoc phan

    await courseClass.populate([
        {
            path: "subject",
            select: "subjectCode subjectName credits"
        },
        {
            path: "semester",
            select: "semesterCode semesterName academicYear"
        },
        {
            path: "administrativeClass",
            select: "classCode className"
        },
        {
            path: "instructor",
            select: "email role"
        }
    ]);

    // =================================================
    // 4. LAY DANH SACH SINH VIEN VA BUOI HOC
    // =================================================

    const [enrollments, sessions] =
        await Promise.all([

            CourseEnrollment.find({
                courseClass: courseClass._id,
                status: "enrolled"
            })
                .populate(
                    "student",
                    "studentCode fullName"
                )
                .lean(),

            CourseSession.find({
                courseClass: courseClass._id
            })
                .populate(
                    "classroom",
                    "roomCode building"
                )
                .sort({
                    sessionNumber: 1
                })
                .lean()

        ]);

    // Loai bo ghi danh khong con ho so sinh vien

    const validEnrollments = enrollments.filter(
        item => item.student
    );

    // Sap xep theo ma sinh vien

    validEnrollments.sort(
        (a, b) =>
            String(a.student.studentCode || "")
                .localeCompare(
                    String(b.student.studentCode || ""),
                    "vi"
                )
    );

    const studentIds = validEnrollments.map(
        item => item.student._id
    );

    const sessionIds = sessions.map(
        item => item._id
    );

    // =================================================
    // 5. LAY DU LIEU DIEM DANH VA DIEM HOC TAP
    // =================================================

    const [attendanceRecords, academicRecords] =
        await Promise.all([

            AttendanceRecord.find({
                courseSession: {
                    $in: sessionIds
                },
                student: {
                    $in: studentIds
                }
            })
                .select(
                    "courseSession student status note"
                )
                .lean(),

            AcademicRecord.find({
                courseClass: courseClass._id,
                student: {
                    $in: studentIds
                }
            })
                .select(
                    "student componentScores finalScore10 " +
                    "gradePoint4 gradeLetter isPassed " +
                    "status rejectionReason note " +
                    "recordedAt confirmedAt"
                )
                .lean()

        ]);

    // =================================================
    // 6. TAO MAP TRA CUU DU LIEU DIEM DANH
    // =================================================

    const attendanceByStudent = new Map();

    for (const record of attendanceRecords) {

        const studentId = String(record.student);

        if (!attendanceByStudent.has(studentId)) {

            attendanceByStudent.set(
                studentId,
                new Map()
            );
        }

        attendanceByStudent
            .get(studentId)
            .set(
                String(record.courseSession),
                record
            );
    }

    // Tao Map tra cuu diem hoc tap

    const academicByStudent = new Map(
        academicRecords.map(record => [
            String(record.student),
            record
        ])
    );

    // =================================================
    // 7. DANH SACH BUOI HOC DA HOAN THANH
    // =================================================

    const completedSessions = sessions.filter(
        session => session.status === "completed"
    );

    const completedSessionIds = new Set(
        completedSessions.map(
            session => String(session._id)
        )
    );

    // =================================================
    // 8. CAU HINH CAC DAU DIEM
    // =================================================

    const gradingComponents = [
        ...(courseClass.gradingComponents || [])
    ]
        .sort(
            (a, b) =>
                a.displayOrder - b.displayOrder
        )
        .map(component => ({
            code: component.code,
            name: component.name,
            weight: component.weight,
            displayOrder: component.displayOrder
        }));

    // =================================================
    // 9. TONG HOP DU LIEU TUNG SINH VIEN
    // =================================================

    const students = validEnrollments.map(
        (enrollment, index) => {

            const student = enrollment.student;

            const studentId = String(
                student._id
            );

            const recordMap =
                attendanceByStudent.get(studentId) ||
                new Map();

            const academicRecord =
                academicByStudent.get(studentId);

            // =========================================
            // 9.1. DIEM DANH THEO TUNG BUOI
            // =========================================

            const attendance = sessions.map(
                session => {

                    const record = recordMap.get(
                        String(session._id)
                    );

                    return {
                        sessionId: session._id,

                        sessionNumber:
                            session.sessionNumber,

                        sessionDate:
                            session.sessionDate,

                        sessionStatus:
                            session.status,

                        attendanceStatus:
                            record?.status ||
                            "not_recorded",

                        note:
                            record?.note || ""
                    };
                }
            );

            // =========================================
            // 9.2. TONG HOP CHUYEN CAN
            // =========================================

            const completedRecords = [
                ...recordMap.values()
            ].filter(
                record =>
                    completedSessionIds.has(
                        String(record.courseSession)
                    )
            );

            // Tai su dung logic Attendance Service

            const attendanceSummary =
                attendanceService.calculateAttendanceResult(
                    courseClass,
                    completedRecords
                );

            const presentCount =
                completedRecords.filter(
                    record =>
                        record.status === "present"
                ).length;

            const missingAttendanceCount =
                courseClass.attendanceRequired
                    ? Math.max(
                        0,
                        completedSessions.length -
                        completedRecords.length
                    )
                    : 0;

            // =========================================
            // 9.3. DIEM THANH PHAN
            // =========================================

            const scoreMap = new Map(
                (
                    academicRecord?.componentScores ||
                    []
                ).map(component => [
                    component.code,
                    component
                ])
            );

            const componentScores =
                gradingComponents.map(
                    component => ({
                        code: component.code,

                        name: component.name,

                        weight: component.weight,

                        displayOrder:
                            component.displayOrder,

                        score:
                            scoreMap.get(
                                component.code
                            )?.score ?? null
                    })
                );

            // Kiem tra da nhap du diem hay chua

            const isComplete =
                gradingComponents.length > 0 &&
                componentScores.every(
                    component =>
                        typeof component.score === "number" &&
                        Number.isFinite(component.score) &&
                        component.score >= 0 &&
                        component.score <= 10
                );

            // =========================================
            // 9.4. TRA VE DU LIEU SINH VIEN
            // =========================================

            return {

                order: index + 1,

                enrollmentId:
                    enrollment._id,

                student: {
                    _id: student._id,

                    studentCode:
                        student.studentCode,

                    fullName:
                        student.fullName
                },

                attendance,

                attendanceSummary: {

                    completedSessionCount:
                        completedSessions.length,

                    recordedSessionCount:
                        completedRecords.length,

                    missingAttendanceCount,

                    presentCount,

                    ...attendanceSummary
                },

                grades: {

                    recordId:
                        academicRecord?._id ||
                        null,

                    componentScores,

                    finalScore10:
                        academicRecord?.finalScore10 ??
                        null,

                    gradePoint4:
                        academicRecord?.gradePoint4 ??
                        null,

                    gradeLetter:
                        academicRecord?.gradeLetter ??
                        null,

                    isPassed:
                        academicRecord?.isPassed ??
                        null,

                    status:
                        academicRecord?.status ||
                        "not_entered",

                    isComplete,

                    rejectionReason:
                        academicRecord?.rejectionReason ||
                        "",

                    note:
                        academicRecord?.note ||
                        "",

                    recordedAt:
                        academicRecord?.recordedAt ||
                        null,

                    confirmedAt:
                        academicRecord?.confirmedAt ||
                        null
                }
            };
        }
    );

    // =================================================
    // 10. THONG KE TONG QUAN LOP HOC PHAN
    // =================================================

    const summary = {

        totalStudents:
            students.length,

        totalSessions:
            courseClass.totalSessions,

        createdSessions:
            sessions.length,

        completedSessions:
            completedSessions.length,

        scheduledSessions:
            sessions.filter(
                session =>
                    session.status === "scheduled"
            ).length,

        cancelledSessions:
            sessions.filter(
                session =>
                    session.status === "cancelled"
            ).length,

        remainingSessions:
            Math.max(
                0,
                courseClass.totalSessions -
                completedSessions.length
            ),

        attendanceProgress:
            courseClass.totalSessions > 0
                ? Math.min(
                    100,
                    Math.round(
                        completedSessions.length /
                        courseClass.totalSessions *
                        100
                    )
                )
                : null,

        attendanceWarnings:
            students.filter(
                item =>
                    item.attendanceSummary.isWarning
            ).length,

        examIneligibleStudents:
            students.filter(
                item =>
                    item.attendanceSummary
                        .isExamIneligible
            ).length,

        gradesNotEntered:
            students.filter(
                item =>
                    item.grades.status === "not_entered"
            ).length,

        gradesPending:
            students.filter(
                item =>
                    item.grades.status === "pending"
            ).length,

        gradesConfirmed:
            students.filter(
                item =>
                    item.grades.status === "confirmed"
            ).length,

        gradesRejected:
            students.filter(
                item =>
                    item.grades.status === "rejected"
            ).length,

        gradesCancelled:
            students.filter(
                item =>
                    item.grades.status === "cancelled"
            ).length,

        gradesCompleted:
            students.filter(
                item =>
                    item.grades.isComplete &&
                    item.grades.status !== "cancelled"
            ).length
    };

    // =================================================
    // 11. TRA VE DU LIEU CHO FRONTEND
    // =================================================

    return {

        courseClass: {

            _id:
                courseClass._id,

            classCode:
                courseClass.classCode,

            name:
                courseClass.name,

            subject:
                courseClass.subject,

            semester:
                courseClass.semester,

            instructor:
                courseClass.instructor,

            administrativeClass:
                courseClass.administrativeClass,

            attendanceRequired:
                courseClass.attendanceRequired,

            totalSessions:
                courseClass.totalSessions,

            maxAllowedAbsences:
                courseClass.maxAllowedAbsences,

            status:
                courseClass.status,

            note:
                courseClass.note
        },

        summary,

        sessions: sessions.map(session => ({

            _id:
                session._id,

            sessionNumber:
                session.sessionNumber,

            sessionDate:
                session.sessionDate,

            startTime: session.startTime ?? null,
            endTime: session.endTime ?? null,

            classroom:
                session.classroom || null,

            shift:
                session.shift ?? null,

            status:
                session.status,

            attendanceSyncStatus:
                session.attendanceSyncStatus,

            note:
                session.note || ""
        })),

        gradingComponents,

        students
    };
};

// =====================================================
// 12. EXPORT
// =====================================================

module.exports = {
    getCourseManagement
};
