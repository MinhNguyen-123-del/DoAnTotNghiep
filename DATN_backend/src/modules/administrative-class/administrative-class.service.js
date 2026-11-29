const mongoose = require("mongoose");

const AdministrativeClass = require(
    "./administrative-class.model"
);

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================================
// HAM HO TRO
// =====================================================

const validateId = (id, fieldName = "ID") => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${fieldName} khong hop le`);
    }
};

const normalizeCode = (value) => {
    return String(value || "")
        .trim()
        .toUpperCase();
};

// =====================================================
// 1. TAO LOP HANH CHINH
// =====================================================

const createAdministrativeClass = async (data) => {
    if (!data || typeof data !== "object") {
        throw createError("Du lieu khong hop le");
    }

    const classCode = normalizeCode(data.classCode);
    const className = String(data.className || "").trim();
    const cohort = String(data.cohort || "").trim();

    if (!classCode || !className || !cohort || !data.major) {
        throw createError(
            "Vui long nhap day du ma lop, ten lop, nganh va khoa"
        );
    }

    validateId(data.major, "Major ID");

    if (data.homeroomTeacher) {
        validateId(
            data.homeroomTeacher,
            "Homeroom teacher ID"
        );
    }

    // Kiem tra nganh co ton tai va dang hoat dong
    const Major = mongoose.model("Major");

    const major = await Major.findById(data.major);

    if (!major) {
        throw createError(
            "Khong tim thay nganh dao tao",
            404
        );
    }

    if (major.status !== "active") {
        throw createError(
            "Nganh dao tao khong hoat dong",
            422
        );
    }

    // Kiem tra ma lop trung
    const existingClass = await AdministrativeClass.findOne({
        classCode
    });

    if (existingClass) {
        throw createError(
            "Ma lop da ton tai",
            409
        );
    }

    // Kiem tra giang vien chu nhiem neu co
    if (data.homeroomTeacher) {
        const User = mongoose.model("User");

        const teacher = await User.findById(
            data.homeroomTeacher
        );

        if (!teacher) {
            throw createError(
                "Khong tim thay giang vien chu nhiem",
                404
            );
        }
    }

    try {
        const result = await AdministrativeClass.create({
            classCode,
            className,
            major: data.major,
            cohort,
            homeroomTeacher: data.homeroomTeacher || null,
            note: data.note || ""
        });

        return result;
    } catch (error) {
        if (error.code === 11000) {
            throw createError(
                "Ma lop da ton tai",
                409
            );
        }

        throw error;
    }
};

// =====================================================
// 2. LAY DANH SACH LOP HANH CHINH
// =====================================================

const getAdministrativeClasses = async (query = {}) => {
    const filter = {};

    if (query.major) {
        validateId(query.major, "Major ID");
        filter.major = query.major;
    }

    if (query.cohort) {
        filter.cohort = query.cohort;
    }

    if (query.status) {
        if (!["active", "inactive"].includes(query.status)) {
            throw createError(
                "Trang thai lop khong hop le"
            );
        }

        filter.status = query.status;
    }

    const classes = await AdministrativeClass.find(filter)
        .populate(
            "major",
            "majorCode name faculty status"
        )
        .populate(
            "homeroomTeacher",
            "fullName email role"
        )
        .sort({
            cohort: -1,
            classCode: 1
        })
        .lean();

    return classes;
};

// =====================================================
// 3. LAY CHI TIET LOP HANH CHINH
// =====================================================

const getAdministrativeClassById = async (id) => {
    validateId(id, "Class ID");

    const administrativeClass =
        await AdministrativeClass.findById(id)
            .populate(
                "major",
                "majorCode name faculty status"
            )
            .populate(
                "homeroomTeacher",
                "fullName email role"
            );

    if (!administrativeClass) {
        throw createError(
            "Khong tim thay lop hanh chinh",
            404
        );
    }

    return administrativeClass;
};

// =====================================================
// 4. CAP NHAT LOP HANH CHINH
// =====================================================

const updateAdministrativeClass = async (id, data) => {
    validateId(id, "Class ID");

    if (!data || typeof data !== "object") {
        throw createError("Du lieu cap nhat khong hop le");
    }

    const administrativeClass =
        await AdministrativeClass.findById(id);

    if (!administrativeClass) {
        throw createError(
            "Khong tim thay lop hanh chinh",
            404
        );
    }

    // Khong cho phep doi ma lop, nganh, khoa
    // de tranh anh huong sinh vien da duoc phan lop.

    if (data.className !== undefined) {
        const className = String(data.className).trim();

        if (!className) {
            throw createError(
                "Ten lop khong duoc de trong"
            );
        }

        administrativeClass.className = className;
    }

    if (data.homeroomTeacher !== undefined) {
        if (data.homeroomTeacher === null) {
            administrativeClass.homeroomTeacher = null;
        } else {
            validateId(
                data.homeroomTeacher,
                "Homeroom teacher ID"
            );

            const User = mongoose.model("User");

            const teacher = await User.findById(
                data.homeroomTeacher
            );

            if (!teacher) {
                throw createError(
                    "Khong tim thay giang vien chu nhiem",
                    404
                );
            }

            administrativeClass.homeroomTeacher =
                data.homeroomTeacher;
        }
    }

    if (data.note !== undefined) {
        administrativeClass.note = String(data.note);
    }

    await administrativeClass.save();

    return administrativeClass;
};

// =====================================================
// 5. NGUNG HOAT DONG LOP HANH CHINH
// =====================================================

const deactivateAdministrativeClass = async (id) => {
    validateId(id, "Class ID");

    const administrativeClass =
        await AdministrativeClass.findById(id);

    if (!administrativeClass) {
        throw createError(
            "Khong tim thay lop hanh chinh",
            404
        );
    }

    // Khong cho ngung hoat dong neu con sinh vien
    const StudentProfile = mongoose.model("StudentProfile");

    const studentCount =
        await StudentProfile.countDocuments({
            administrativeClass: id,
            academicStatus: "studying"
        });

    if (studentCount > 0) {
        throw createError(
            `Lop con ${studentCount} sinh vien dang hoc. Khong the ngung hoat dong`,
            409
        );
    }

    // Khong cho ngung hoat dong neu con hoc phan
    // chua ket thuc.
    const CourseClass = mongoose.model("CourseClass");

    const activeCourseCount =
        await CourseClass.countDocuments({
            administrativeClass: id,
            status: {
                $in: ["planned", "ongoing"]
            }
        });

    if (activeCourseCount > 0) {
        throw createError(
            `Lop con ${activeCourseCount} hoc phan chua ket thuc`,
            409
        );
    }

    administrativeClass.status = "inactive";

    await administrativeClass.save();

    return administrativeClass;
};

module.exports = {
    createAdministrativeClass,
    getAdministrativeClasses,
    getAdministrativeClassById,
    updateAdministrativeClass,
    deactivateAdministrativeClass
};