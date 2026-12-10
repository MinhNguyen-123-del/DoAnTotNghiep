
const mongoose = require("mongoose");

const AcademicRecord = require(
    "./models/academic-record.model"
);

const CourseClass = require(
    "../attendance/models/course-class.model"
);

const CourseEnrollment = require(
    "../attendance/models/course-enrollment.model"
);

const StudentProfile = require(
    "../students/student-profile.model"
);

const User = require(
    "../users/user.model"
);

const AcademicService = require(
    "./academic.service"
);

const AttendanceService = require(
    "../attendance/attendance.service"
);
const courseAccessService = require(
    "../attendance/course-access.service"
);
// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, fieldName = "ID") => {
    if (
        typeof id !== "string" &&
        !(id instanceof mongoose.Types.ObjectId)
    ) {
        throw createError(`${fieldName} không hợp lệ`);
    }

    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${fieldName} không hợp lệ`);
    }
};

const normalizeCode = value =>
    String(value || "").trim().toLowerCase();

const isValidScore = score =>
    typeof score === "number" &&
    Number.isFinite(score) &&
    score >= 0 &&
    score <= 10;

// =====================================================
// 2. KIEM TRA TAI KHOAN
// =====================================================

const ensureRequester = async requester => {
    if (!requester?.userId || !requester?.role) {
        throw createError(
            "Vui lòng đăng nhập",
            401
        );
    }

    validateId(requester.userId, "User ID");

    const user = await User.findOne({
        _id: requester.userId,
        role: requester.role,
        status: "active",
        $or: [{ isVerified: true }, { staffVerified: true }]
    }).select("_id role").lean();

    if (!user) {
        throw createError(
            "Tài khoản không đủ điều kiện hoạt động",
            403
        );
    }

    return user;
};

const ensureAdmin = async requester => {
    await ensureRequester(requester);

    if (requester.role !== "admin") {
        throw createError(
            "Chỉ Admin được thực hiện chức năng này",
            403
        );
    }
};

// =====================================================
// 3. KIEM TRA LOP HOC PHAN
// =====================================================

const getCourseClassOrThrow = async courseClassId => {
    validateId(courseClassId, "Course Class ID");

    const courseClass = await CourseClass.findById(
        courseClassId
    );

    if (!courseClass) {
        throw createError(
            "Không tìm thấy lớp học phần",
            404
        );
    }

    return courseClass;
};

const ensureGradingAccess = async (
    courseClass,
    requester
) => {
    return courseAccessService.ensureCourseClassAccess(
        courseClass,
        requester
    );
};                                                                          

const ensureGradingEditable = courseClass => {
    if (courseClass.status === "cancelled") {
        throw createError(
            "Lớp học phần đã bị hủy",
            422
        );
    }

    if (courseClass.status === "planned") {
        throw createError(
            "Lớp học phần chưa bắt đầu",
            422
        );
    }
};

// =====================================================
// 4. KIEM TRA SINH VIEN THUOC LOP
// =====================================================

const ensureEnrollment = async (
    courseClassId,
    studentId
) => {
    validateId(studentId, "Student ID");

    const enrollment = await CourseEnrollment.findOne({
        courseClass: courseClassId,
        student: studentId,
        status: "enrolled"
    }).lean();

    if (!enrollment) {
        throw createError(
            "Sinh viên không thuộc lớp học phần này",
            422
        );
    }

    const student = await StudentProfile.findById(
        studentId
    );

    if (!student) {
        throw createError(
            "Không tìm thấy sinh viên",
            404
        );
    }

    return student;
};

// =====================================================
// 5. KIEM TRA CAU HINH TRONG SO
// =====================================================

const validateGradingComponents = components => {
    if (
        !Array.isArray(components) ||
        components.length === 0
    ) {
        throw createError(
            "Danh sách đầu điểm không được để trống"
        );
    }

    if (components.length > 20) {
        throw createError(
            "Không được cấu hình quá 20 đầu điểm"
        );
    }

    const normalized = components.map(
        (item, index) => {
            if (!item || typeof item !== "object") {
                throw createError(
                    "Cấu hình đầu điểm không hợp lệ"
                );
            }

            const code = normalizeCode(item.code);

            const name = String(
                item.name || ""
            ).trim();

            const weight = item.weight;

            if (!/^[a-z][a-z0-9_]*$/.test(code)) {
                throw createError(
                    "Mã đầu điểm không hợp lệ"
                );
            }

            if (!name || name.length > 100) {
                throw createError(
                    "Tên đầu điểm không hợp lệ"
                );
            }

            if (
                !Number.isInteger(weight) ||
                weight < 1 ||
                weight > 100
            ) {
                throw createError(
                    "Trọng số phải là số nguyên từ 1 đến 100"
                );
            }

            return {
                code,
                name,
                weight,
                displayOrder: index + 1
            };
        }
    );

    const codes = normalized.map(
        item => item.code
    );

    if (new Set(codes).size !== codes.length) {
        throw createError(
            "Mã đầu điểm không được trùng nhau"
        );
    }

    const totalWeight = normalized.reduce(
        (total, item) => total + item.weight,
        0
    );

    if (totalWeight !== 100) {
        throw createError(
            "Tổng trọng số phải bằng 100%"
        );
    }

    return normalized;
};

// =====================================================
// 6. ADMIN CAU HINH TRONG SO
// =====================================================

const configureGrading = async (
    courseClassId,
    components,
    requester,
    options = {}
) => {
    await ensureAdmin(requester);

    const courseClass =
        await getCourseClassOrThrow(courseClassId);

    if (courseClass.status === "cancelled") {
        throw createError(
            "Không thể cấu hình lớp đã hủy",
            422
        );
    }

    const existingRecord = await AcademicRecord.exists({
        $or: [
            {
                courseClass: courseClassId
            },
            {
                courseClass: null,
                subject: courseClass.subject,
                semester: courseClass.semester
            }
        ]
    });

    if (existingRecord) {
        throw createError(
            "Đã có dữ liệu điểm liên quan. Cần kiểm tra dữ liệu cũ trước khi thay đổi trọng số",
            409
        );
    }

    const normalized = validateGradingComponents(components);
    const defaults = CourseClass.getDefaultGradingComponents();
    if (normalized.length !== defaults.length || normalized.some((item, i) => item.code !== defaults[i].code || item.weight !== defaults[i].weight)) throw createError("Chỉ được áp dụng cấu hình điểm chung", 422);
    if (options.onlyIfEmpty || courseClass.gradingComponents?.length) {
        const updated = await CourseClass.findOneAndUpdate(
            { _id: courseClass._id, status: { $ne: "cancelled" }, $or: [{ gradingComponents: { $exists: false } }, { gradingComponents: { $size: 0 } }] },
            { $set: { gradingComponents: normalized } },
            { returnDocument: "after", runValidators: true }
        );
        if (!updated) throw createError("Lớp đã có cấu hình hoặc đã thay đổi; không ghi đè", 409);
        return updated;
    }
    courseClass.gradingComponents = normalized;

    await courseClass.save();

    return courseClass;
};

// =====================================================
// 7. LAY CAU HINH DIEM
// =====================================================

const getGradingConfiguration = async (
    courseClassId,
    requester
) => {
    const courseClass =
        await getCourseClassOrThrow(courseClassId);

    await ensureGradingAccess(
        courseClass,
        requester
    );

    return {
        courseClassId: courseClass._id,
        classCode: courseClass.classCode,
        gradingComponents:
            courseClass.gradingComponents,
        isConfigured:
            courseClass.gradingComponents.length > 0
    };
};

// =====================================================
// 8. QUY DOI DIEM CHU
// =====================================================

const convertGradeLetter = gradePoint4 => {
    const gradeMap = {
        "4": "A",
        "3.5": "B+",
        "3": "B",
        "2.5": "C+",
        "2": "C",
        "1.5": "D+",
        "1": "D",
        "0": "F"
    };

    const gradeLetter = gradeMap[
        String(gradePoint4)
    ];

    if (!gradeLetter) {
        throw createError(
            "Điểm hệ 4 không hợp lệ"
        );
    }

    return gradeLetter;
};

// =====================================================
// 9. TINH DIEM TONG KET
// =====================================================

const calculateFinalGrade = componentScores => {
    if (
        !Array.isArray(componentScores) ||
        componentScores.length === 0
    ) {
        throw createError(
            "Chưa cấu hình điểm thành phần"
        );
    }

    validateGradingComponents(componentScores);

    for (const item of componentScores) {
        if (
            item.score !== null &&
            !isValidScore(item.score)
        ) {
            throw createError(
                `Điểm ${item.name} phải từ 0 đến 10`
            );
        }
    }

    const isComplete = componentScores.every(
        item => isValidScore(item.score)
    );

    // Chua du dau diem thi khong tinh tong ket

    if (!isComplete) {
        return {
            isComplete: false,
            finalScore10: null,
            gradePoint4: null,
            gradeLetter: null,
            isPassed: null
        };
    }

    const weightedScore = componentScores.reduce(
        (total, item) =>
            total + item.score * item.weight,
        0
    );

    // Lam tron den hai chu so thap phan

    const finalScore10 =
        Math.round(weightedScore) / 100;

    // Su dung thang quy doi cua Backend hien tai

    const gradePoint4 =
        AcademicService.convertScore10ToGradePoint4(
            finalScore10
        );

    const gradeLetter =
        convertGradeLetter(gradePoint4);

    return {
        isComplete: true,
        finalScore10,
        gradePoint4,
        gradeLetter,
        isPassed: gradePoint4 >= 1
    };
};

// =====================================================
// 10. XAY DUNG DIEM THANH PHAN
// =====================================================

const buildComponentScores = (
    components,
    submittedScores,
    previousScores = []
) => {
    if (
        !Array.isArray(submittedScores) ||
        submittedScores.length === 0
    ) {
        throw createError(
            "Danh sách điểm nhập không được để trống"
        );
    }

    const allowedCodes = new Set(
        components.map(item => item.code)
    );

    const submittedMap = new Map();

    for (const item of submittedScores) {
        if (!item || typeof item !== "object") {
            throw createError(
                "Dữ liệu điểm không hợp lệ"
            );
        }

        const code = normalizeCode(item.code);

        if (!allowedCodes.has(code)) {
            throw createError(
                `Đầu điểm ${code} không thuộc cấu hình lớp`
            );
        }

        if (submittedMap.has(code)) {
            throw createError(
                `Đầu điểm ${code} bị trùng`
            );
        }

        if (
            item.score !== null &&
            !isValidScore(item.score)
        ) {
            throw createError(
                `Điểm ${code} phải từ 0 đến 10 hoặc null`
            );
        }

        submittedMap.set(code, item.score);
    }

    const previousMap = new Map(
        previousScores.map(item => [
            item.code,
            item.score
        ])
    );

    // Trong so chi duoc lay tu Backend

    return components.map(item => ({
        code: item.code,
        name: item.name,
        weight: item.weight,
        displayOrder: item.displayOrder,

        score: submittedMap.has(item.code)
            ? submittedMap.get(item.code)
            : previousMap.get(item.code) ?? null
    }));
};

// =====================================================
// 11. LAY DU LIEU CHUONG TRINH DAO TAO
// =====================================================

const getAcademicContext = async (
    studentId,
    subjectId
) => {
    const curriculumData =
        await AcademicService.getStudentCurriculumData(
            studentId
        );

    const curriculumSubject =
        curriculumData.curriculumSubjects.find(
            item => {
                const id =
                    item.subject?._id ||
                    item.subject;

                return String(id) ===
                    String(subjectId);
            }
        );

    if (!curriculumSubject) {
        throw createError(
            "Học phần không thuộc chương trình đào tạo của sinh viên",
            422
        );
    }

    const Subject = mongoose.model("Subject");

    const subject = await Subject.findById(
        subjectId
    ).select("isIncludedInGPA");

    if (!subject) {
        throw createError(
            "Không tìm thấy môn học",
            404
        );
    }

    const creditsSnapshot = Number(
        curriculumSubject.credits
    );

    if (
        !Number.isFinite(creditsSnapshot) ||
        creditsSnapshot <= 0
    ) {
        throw createError(
            "Số tín chỉ không hợp lệ",
            422
        );
    }

    return {
        creditsSnapshot,
        includedInGPA:
            subject.isIncludedInGPA
    };
};

// =====================================================
// 12. XAC DINH LAN HOC
// =====================================================

const getNextAttemptNumber = async (
    studentId,
    courseClass
) => {
    const existingSameSemester =
        await AcademicRecord.exists({
            student: studentId,
            subject: courseClass.subject,
            semester: courseClass.semester
        });

    if (existingSameSemester) {
        throw createError(
            "Sinh viên đã có kết quả môn học trong học kỳ này",
            409
        );
    }

    const unresolvedRecord =
        await AcademicRecord.exists({
            student: studentId,
            subject: courseClass.subject,
            status: {
                $in: ["pending", "rejected"]
            }
        });

    if (unresolvedRecord) {
        throw createError(
            "Còn kết quả lần học trước chưa được xử lý",
            409
        );
    }

    const latestRecord =
        await AcademicRecord.findOne({
            student: studentId,
            subject: courseClass.subject
        })
            .sort({
                attemptNumber: -1
            })
            .select("attemptNumber")
            .lean();

    return latestRecord
        ? latestRecord.attemptNumber + 1
        : 1;
};

// =====================================================
// 13. CAP NHAT BAN GHI AN TOAN
// =====================================================

const saveRecordChanges = async (
    record,
    expectedStatus,
    expectedUpdatedAt,
    changes
) => {
    record.set(changes);

    await record.validate();

    const updatedRecord =
        await AcademicRecord.findOneAndUpdate(
            {
                _id: record._id,
                courseClass: record.courseClass,
                status: expectedStatus,
                updatedAt: expectedUpdatedAt
            },
            {
                $set: changes
            },
            {
                new: true,
                runValidators: true
            }
        );

    if (!updatedRecord) {
        throw createError(
            "Dữ liệu điểm đã thay đổi. Vui lòng tải lại",
            409
        );
    }

    return updatedRecord;
};

// =====================================================
// 14. NHAP VA CAP NHAT DIEM
// =====================================================

const saveStudentGrades = async (
    courseClassId,
    studentId,
    data,
    requester
) => {
    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data)
    ) {
        throw createError(
            "Dữ liệu nhập điểm không hợp lệ"
        );
    }

    const courseClass =
        await getCourseClassOrThrow(courseClassId);

    await ensureGradingAccess(
        courseClass,
        requester
    );

    ensureGradingEditable(courseClass);

    await ensureEnrollment(
        courseClassId,
        studentId
    );

    let record = await AcademicRecord.findOne({
        courseClass: courseClassId,
        student: studentId
    });

    if (
        record &&
        !["pending", "rejected"].includes(
            record.status
        )
    ) {
        throw createError(
            "Không thể sửa điểm đã xác nhận hoặc đã hủy",
            409
        );
    }

    if (
        record &&
        (
            String(record.subject) !==
                String(courseClass.subject) ||
            String(record.semester) !==
                String(courseClass.semester)
        )
    ) {
        throw createError(
            "Bản ghi điểm không khớp lớp học phần",
            409
        );
    }

    const components = record
        ? record.componentScores
        : courseClass.gradingComponents;

    if (!components?.length) {
        throw createError(
            "Lớp học phần chưa được cấu hình trọng số",
            422
        );
    }

    const componentScores =
        buildComponentScores(
            components,
            data.componentScores,
            record?.componentScores || []
        );

    const grade = calculateFinalGrade(
        componentScores
    );

    let note = record?.note || "";

    if (data.note !== undefined) {
        if (
            typeof data.note !== "string" ||
            data.note.length > 1000
        ) {
            throw createError(
                "Ghi chú không hợp lệ"
            );
        }

        note = data.note.trim();
    }

    const changes = {
        componentScores,

        finalScore10: grade.finalScore10,
        gradePoint4: grade.gradePoint4,
        gradeLetter: grade.gradeLetter,
        isPassed: grade.isPassed,

        status: "pending",

        recordedBy: requester.userId,
        recordedAt: new Date(),

        confirmedBy: null,
        confirmedAt: null,

        rejectionReason: "",
        note
    };

    // Cap nhat diem da nhap

    if (record) {
        record = await saveRecordChanges(
            record,
            record.status,
            record.updatedAt,
            changes
        );

        return {
            record,
            isComplete: grade.isComplete
        };
    }

    // Tao ket qua hoc tap moi

    const academicContext =
        await getAcademicContext(
            studentId,
            courseClass.subject
        );

    const attemptNumber =
        await getNextAttemptNumber(
            studentId,
            courseClass
        );

    try {
        record = await AcademicRecord.create({
            student: studentId,
            subject: courseClass.subject,
            semester: courseClass.semester,
            courseClass: courseClassId,

            attemptNumber,

            creditsSnapshot:
                academicContext.creditsSnapshot,

            includedInGPA:
                academicContext.includedInGPA,

            ...changes
        });
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Kết quả học tập đã tồn tại",
                409
            );
        }

        throw error;
    }

    return {
        record,
        isComplete: grade.isComplete
    };
};

// =====================================================
// 15. LAY BANG DIEM CUA LOP HOC PHAN
// =====================================================

const getCourseClassGrades = async (
    courseClassId,
    requester
) => {
    const courseClass =
        await getCourseClassOrThrow(courseClassId);

    await ensureGradingAccess(
        courseClass,
        requester
    );

    const enrollments =
        await CourseEnrollment.find({
            courseClass: courseClassId,
            status: "enrolled"
        })
            .populate(
                "student",
                "studentCode fullName"
            )
            .lean();

    const validEnrollments =
        enrollments.filter(
            item => item.student
        );

    const studentIds =
        validEnrollments.map(
            item => item.student._id
        );

    const records =
        await AcademicRecord.find({
            courseClass: courseClassId,
            student: {
                $in: studentIds
            }
        })
            .populate(
                "recordedBy",
                "email role"
            )
            .populate(
                "confirmedBy",
                "email role"
            )
            .lean();

    const recordMap = new Map(
        records.map(item => [
            String(item.student),
            item
        ])
    );

    const students =
        validEnrollments.map(item => {
            const record = recordMap.get(
                String(item.student._id)
            );

            const componentScores = record
                ? record.componentScores
                : courseClass.gradingComponents.map(
                    component => ({
                        code: component.code,
                        name: component.name,
                        weight: component.weight,
                        displayOrder:
                            component.displayOrder,
                        score: null
                    })
                );

            return {
                student: item.student,

                recordId:
                    record?._id || null,

                componentScores,

                finalScore10:
                    record?.finalScore10 ?? null,

                gradePoint4:
                    record?.gradePoint4 ?? null,

                gradeLetter:
                    record?.gradeLetter ?? null,

                isPassed:
                    record?.isPassed ?? null,

                status:
                    record?.status || "not_entered",

                recordedBy:
                    record?.recordedBy || null,

                recordedAt:
                    record?.recordedAt || null,

                confirmedBy:
                    record?.confirmedBy || null,

                confirmedAt:
                    record?.confirmedAt || null,

                rejectionReason:
                    record?.rejectionReason || "",

                note:
                    record?.note || ""
            };
        });

    students.sort((a, b) =>
        String(a.student.studentCode)
            .localeCompare(
                String(b.student.studentCode)
            )
    );

    return {
        courseClass: {
            _id: courseClass._id,
            classCode: courseClass.classCode,
            name: courseClass.name,
            subject: courseClass.subject,
            semester: courseClass.semester,
            status: courseClass.status
        },

        gradingComponents:
            courseClass.gradingComponents,

        summary: {
            totalStudents: students.length,

            notEntered: students.filter(
                item => item.status === "not_entered"
            ).length,

            pending: students.filter(
                item => item.status === "pending"
            ).length,

            confirmed: students.filter(
                item => item.status === "confirmed"
            ).length,

            rejected: students.filter(
                item => item.status === "rejected"
            ).length,

            completedScores: students.filter(
                item => item.finalScore10 !== null
            ).length
        },

        students
    };
};

// =====================================================
// 16. LAY BAN GHI DIEM
// =====================================================

const getRecordOrThrow = async (
    courseClassId,
    recordId
) => {
    validateId(recordId, "Record ID");

    const record = await AcademicRecord.findOne({
        _id: recordId,
        courseClass: courseClassId
    });

    if (!record) {
        throw createError(
            "Không tìm thấy kết quả học tập trong lớp này",
            404
        );
    }

    return record;
};

// =====================================================
// 17. ADMIN XAC NHAN DIEM
// =====================================================

const confirmStudentGrade = async (
    courseClassId,
    recordId,
    requester
) => {
    await ensureAdmin(requester);

    const courseClass =
        await getCourseClassOrThrow(courseClassId);

    ensureGradingEditable(courseClass);

    const record = await getRecordOrThrow(
        courseClassId,
        recordId
    );

    if (record.status !== "pending") {
        throw createError(
            "Chỉ xác nhận kết quả đang chờ duyệt",
            409
        );
    }

    await ensureEnrollment(
        courseClassId,
        record.student
    );

    if (
        String(record.subject) !==
            String(courseClass.subject) ||
        String(record.semester) !==
            String(courseClass.semester)
    ) {
        throw createError(
            "Kết quả không khớp lớp học phần",
            422
        );
    }

    const grade = calculateFinalGrade(
        record.componentScores
    );

    if (!grade.isComplete) {
        throw createError(
            "Chưa nhập đầy đủ điểm thành phần",
            422
        );
    }

    // Kiem tra dieu kien du thi

    if (courseClass.attendanceRequired) {
        const attendance =
            await AttendanceService
                .getStudentAttendanceSummary(
                    courseClass,
                    record.student
                );

        if (attendance.isExamIneligible) {
            const error = createError(
                "Sinh viên không đủ điều kiện dự thi do vượt giới hạn nghỉ học",
                422
            );

            error.details = attendance;

            throw error;
        }

        if (
            attendance.completedSessionCount <
            courseClass.totalSessions
        ) {
            throw createError(
                "Chưa hoàn thành đủ số buổi điểm danh",
                422
            );
        }

        const CourseSession =
            mongoose.model("CourseSession");

        const AttendanceRecord =
            mongoose.model("AttendanceRecord");

        const sessions =
            await CourseSession.find({
                courseClass: courseClass._id,
                status: "completed"
            }).select("_id").lean();

        const attendanceCount =
            await AttendanceRecord.countDocuments({
                courseSession: {
                    $in: sessions.map(
                        item => item._id
                    )
                },
                student: record.student
            });

        if (attendanceCount !== sessions.length) {
            throw createError(
                "Sinh viên chưa có đầy đủ dữ liệu điểm danh",
                422
            );
        }
    }

    // Xac nhan diem chinh thuc

    return saveRecordChanges(
        record,
        "pending",
        record.updatedAt,
        {
            finalScore10: grade.finalScore10,
            gradePoint4: grade.gradePoint4,
            gradeLetter: grade.gradeLetter,
            isPassed: grade.isPassed,

            status: "confirmed",

            confirmedBy: requester.userId,
            confirmedAt: new Date(),

            rejectionReason: ""
        }
    );
};

// =====================================================
// 18. ADMIN TU CHOI XAC NHAN DIEM
// =====================================================

const rejectStudentGrade = async (
    courseClassId,
    recordId,
    reason,
    requester
) => {
    await ensureAdmin(requester);

    const courseClass =
        await getCourseClassOrThrow(courseClassId);

    const record = await getRecordOrThrow(
        courseClass._id,
        recordId
    );

    if (record.status !== "pending") {
        throw createError(
            "Chỉ từ chối kết quả đang chờ duyệt",
            409
        );
    }

    if (
        typeof reason !== "string" ||
        !reason.trim() ||
        reason.length > 1000
    ) {
        throw createError(
            "Vui lòng nhập lý do từ chối hợp lệ"
        );
    }

    return saveRecordChanges(
        record,
        "pending",
        record.updatedAt,
        {
            status: "rejected",
            rejectionReason: reason.trim(),
            confirmedBy: null,
            confirmedAt: null
        }
    );
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    configureGrading,
    getGradingConfiguration,
    validateGradingComponents,
    calculateFinalGrade,
    saveStudentGrades,
    getCourseClassGrades,
    confirmStudentGrade,
    rejectStudentGrade
};
