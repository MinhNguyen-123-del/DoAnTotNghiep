const mongoose = require("mongoose");

const AdministrativeClass = require(
    "./administrative-class.model"
);

const Major = mongoose.model("Major");
const StudentProfile = mongoose.model("StudentProfile");
const CourseClass = mongoose.model("CourseClass");
const CourseEnrollment = mongoose.model("CourseEnrollment");
const studentAdminService = require("../students/student-admin.service");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, name = "ID") => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${name} khong hop le`);
    }
};

const getClassAndMajor = async (classId) => {
    validateId(classId, "Class ID");

    const administrativeClass =
        await AdministrativeClass.findById(classId);

    if (!administrativeClass) {
        throw createError("Khong tim thay lop hanh chinh", 404);
    }

    const major = await Major.findById(
        administrativeClass.major
    );

    if (!major) {
        throw createError("Nganh dao tao khong ton tai", 404);
    }

    return { administrativeClass, major };
};

const validateStudentForClass = (
    student,
    administrativeClass,
    major
) => {
    if (administrativeClass.status !== "active") {
        throw createError(
            "Lop hanh chinh khong hoat dong",
            422
        );
    }

    if (major.status !== "active") {
        throw createError(
            "Nganh dao tao khong hoat dong",
            422
        );
    }

    if (student.academicStatus !== "studying") {
        throw createError(
            "Sinh vien khong o trang thai dang hoc",
            422
        );
    }

    const studentMajorCode = String(
        student.major?.code || ""
    ).trim().toUpperCase();

    if (studentMajorCode !== major.majorCode) {
        throw createError(
            "Sinh vien khong thuoc nganh cua lop",
            422
        );
    }

    if (
        String(student.cohort).trim() !==
        String(administrativeClass.cohort).trim()
    ) {
        throw createError(
            "Sinh vien khong cung khoa voi lop",
            422
        );
    }
};

// =====================================================
// 1. THEM SINH VIEN VAO LOP
// =====================================================

const addStudentToClass = async (classId, studentId, actor) => {
    validateId(studentId, "Student ID");

    const { administrativeClass, major } =
        await getClassAndMajor(classId);

    const student = await StudentProfile.findById(studentId);

    if (!student) {
        throw createError("Khong tim thay sinh vien", 404);
    }

    validateStudentForClass(
        student,
        administrativeClass,
        major
    );

    await studentAdminService.validateClassTransfer(student, classId);

    if (student.administrativeClass) {
        if (
            String(student.administrativeClass) ===
            String(administrativeClass._id)
        ) {
            throw createError(
                "Sinh vien da thuoc lop nay",
                409
            );
        }

        throw createError(
            "Sinh vien da thuoc lop khac. Hay su dung chuc nang chuyen lop",
            409
        );
    }

    return studentAdminService.auditChange(studentId, actor, "student:class_assign", { targetClassId: administrativeClass._id }, async () => {
    const result = await StudentProfile.findOneAndUpdate(
        {
            _id: studentId,
            administrativeClass: null
        },
        {
            $set: {
                administrativeClass: administrativeClass._id
            }
        },
        {
            new: true,
            runValidators: true
        }
    );

    if (!result) {
        throw createError(
            "Sinh vien da duoc phan vao lop boi yeu cau khac",
            409
        );
    }

    return result;
    });
};

// =====================================================
// 2. DANH SACH SINH VIEN TRONG LOP
// =====================================================

const getStudentsByClass = async (classId) => {
    await getClassAndMajor(classId);

    return StudentProfile.find({
        administrativeClass: classId
    })
        .select(
            "studentCode fullName gender cohort major academicStatus administrativeClass"
        )
        .sort({ studentCode: 1 })
        .lean();
};

// =====================================================
// 3. CHUYEN LOP
// =====================================================

const transferStudent = async (
    studentId,
    targetClassId,
    actor
) => {
    validateId(studentId, "Student ID");

    const { administrativeClass, major } =
        await getClassAndMajor(targetClassId);

    const student = await StudentProfile.findById(studentId);

    if (!student) {
        throw createError("Khong tim thay sinh vien", 404);
    }

    validateStudentForClass(
        student,
        administrativeClass,
        major
    );

    await studentAdminService.validateClassTransfer(student, targetClassId);

    if (
        String(student.administrativeClass || "") ===
        String(targetClassId)
    ) {
        throw createError(
            "Sinh vien da thuoc lop dich",
            409
        );
    }

    // Giu nguyen ghi danh, diem va ke hoach hoc tap khi chuyen lop.
    return studentAdminService.auditChange(
        studentId,
        actor,
        "student:class_transfer",
        {
            previousClassId: student.administrativeClass || null,
            targetClassId: administrativeClass._id
        },
        async () => {
    const result = await StudentProfile.findOneAndUpdate(
        {
            _id: studentId,
            administrativeClass: student.administrativeClass || null
        },
        {
            $set: {
                administrativeClass: administrativeClass._id
            }
        },
        {
            new: true,
            runValidators: true
        }
    );

    if (!result) {
        throw createError(
            "Thong tin lop cua sinh vien da thay doi. Vui long thu lai",
            409
        );
    }

    return result;
        }
    );
};

// =====================================================
// 4. GO SINH VIEN KHOI LOP
// =====================================================

const removeStudentFromClass = async (
    classId,
    studentId,
    actor
) => {
    validateId(classId, "Class ID");
    validateId(studentId, "Student ID");

    await getClassAndMajor(classId);

    const student = await StudentProfile.findById(studentId);

    if (!student) {
        throw createError("Khong tim thay sinh vien", 404);
    }

    if (
        String(student.administrativeClass || "") !==
        String(classId)
    ) {
        throw createError(
            "Sinh vien khong thuoc lop nay",
            409
        );
    }

    const enrollments = await CourseEnrollment.find({
        student: studentId,
        status: "enrolled"
    }).select("courseClass");

    if (enrollments.length > 0) {
        const courseClassIds = enrollments.map(
            (item) => item.courseClass
        );

        const activeCount = await CourseClass.countDocuments({
            _id: { $in: courseClassIds },
            status: { $in: ["planned", "ongoing"] }
        });

        if (activeCount > 0) {
            throw createError(
                "Sinh vien con dang ky hoc phan chua ket thuc",
                409
            );
        }
    }

    return studentAdminService.auditChange(studentId, actor, "student:class_remove", { previousClassId: classId }, async () => {
    const result = await StudentProfile.findOneAndUpdate(
        {
            _id: studentId,
            administrativeClass: classId
        },
        {
            $set: { administrativeClass: null }
        },
        {
            new: true,
            runValidators: true
        }
    );

    if (!result) {
        throw createError(
            "Thong tin lop da thay doi",
            409
        );
    }

    return result;
    });
};

// =====================================================
// 5. DANH SACH LOP HOC PHAN
// =====================================================

const getCourseClassesByAdministrativeClass = async (
    classId
) => {
    await getClassAndMajor(classId);

    return CourseClass.find({
        administrativeClass: classId
    })
        .populate("subject")
        .populate("semester")
        .populate("instructor", "fullName email")
        .sort({ createdAt: -1 })
        .lean();
};

module.exports = {
    validateStudentForClass,
    addStudentToClass,
    getStudentsByClass,
    transferStudent,
    removeStudentFromClass,
    getCourseClassesByAdministrativeClass
};
