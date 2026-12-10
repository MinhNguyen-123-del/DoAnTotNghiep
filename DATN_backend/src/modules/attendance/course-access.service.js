
const mongoose = require("mongoose");

const User = require("../users/user.model");

const Faculty = require("../curriculums/faculty.model");

const Major = require("../curriculums/major.model");

const AdministrativeClass = require(
    "../administrative-class/administrative-class.model"
);

// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// =====================================================
// 2. KIEM TRA TAI KHOAN
// =====================================================

const getRequester = async requester => {

    if (
        !requester?.userId ||
        !mongoose.isValidObjectId(requester.userId)
    ) {
        throw createError(
            "Vui lòng đăng nhập",
            401
        );
    }

    const user = await User.findOne({
        _id: requester.userId,
        role: requester.role,
        status: "active",
        $or: [{ isVerified: true }, { staffVerified: true }]
    })
        .select("_id role faculty")
        .lean();

    if (!user) {
        throw createError(
            "Tài khoản không đủ điều kiện hoạt động",
            403
        );
    }

    return user;
};

// =====================================================
// 3. KIEM TRA KHOA CUA INSTRUCTOR
// =====================================================

const ensureInstructorFaculty = async user => {

    if (user.role !== "instructor") {
        throw createError(
            "Tài khoản không phải Instructor",
            403
        );
    }

    if (!user.faculty) {
        throw createError(
            "Instructor chưa được phân công khoa",
            403
        );
    }

    const faculty = await Faculty.findOne({
        _id: user.faculty,
        status: "active"
    })
        .select("_id facultyCode name")
        .lean();

    if (!faculty) {
        throw createError(
            "Khoa phụ trách không tồn tại hoặc không hoạt động",
            403
        );
    }

    return faculty;
};

// =====================================================
// 4. XAC DINH KHOA CUA LOP HOC PHAN
// =====================================================

const getCourseClassFaculty = async courseClass => {

    const administrativeClassId =
        courseClass.administrativeClass?._id ||
        courseClass.administrativeClass;

    if (!administrativeClassId) {
        return null;
    }

    const administrativeClass =
        await AdministrativeClass.findById(
            administrativeClassId
        )
            .select("major")
            .lean();

    if (!administrativeClass?.major) {
        return null;
    }

    const major = await Major.findById(
        administrativeClass.major
    )
        .select("faculty")
        .lean();

    if (!major?.faculty) {
        return null;
    }

    return Faculty.findById(
        major.faculty
    )
        .select("_id facultyCode name status")
        .lean();
};

// =====================================================
// 5. KIEM TRA QUYEN QUAN LY LOP HOC PHAN
// =====================================================

const ensureCourseClassAccess = async (
    courseClass,
    requester
) => {

    const user = await getRequester(requester);

    if (user.role === "admin") {
        return user;
    }

    if (user.role !== "instructor") {
        throw createError(
            "Bạn không có quyền quản lý lớp học phần",
            403
        );
    }

    // Kiem tra lop co duoc giao cho tai khoan khong

    const instructorId =
        courseClass.instructor?._id ||
        courseClass.instructor;

    if (
        !instructorId ||
        String(instructorId) !== String(user._id)
    ) {
        throw createError(
            "Bạn không có quyền quản lý lớp học phần này",
            403
        );
    }

    // Kiem tra khoa cua Instructor

    const instructorFaculty =
        await ensureInstructorFaculty(user);

    // Kiem tra khoa cua lop hoc phan

    const classFaculty =
        await getCourseClassFaculty(courseClass);

    if (
        !classFaculty ||
        classFaculty.status !== "active"
    ) {
        throw createError(
            "Lớp học phần chưa xác định được khoa hợp lệ",
            403
        );
    }

    // Khong cho phep quan ly khac khoa

    if (
        String(classFaculty._id) !==
        String(instructorFaculty._id)
    ) {
        throw createError(
            "Bạn không được quản lý lớp học phần thuộc khoa khác",
            403
        );
    }

    return user;
};

// =====================================================
// 6. TAO BO LOC DANH SACH LOP HOC PHAN
// =====================================================

const getCourseClassFilter = async requester => {

    const user = await getRequester(requester);

    if (user.role === "admin") {
        return {};
    }

    const faculty =
        await ensureInstructorFaculty(user);

    // Lay tat ca nganh thuoc khoa

    const majors = await Major.find({
        faculty: faculty._id
    })
        .select("_id")
        .lean();

    const majorIds = majors.map(
        item => item._id
    );

    // Lay cac lop hanh chinh thuoc nganh

    const administrativeClasses =
        await AdministrativeClass.find({
            major: {
                $in: majorIds
            }
        })
            .select("_id")
            .lean();

    const administrativeClassIds =
        administrativeClasses.map(
            item => item._id
        );

    // Chi lay lop cung khoa va duoc phan cong

    return {
        instructor: user._id,

        administrativeClass: {
            $in: administrativeClassIds
        }
    };
};

// =====================================================
// 7. KIEM TRA PHAN CONG KHI ADMIN TAO LOP
// =====================================================

const validateInstructorAssignment = async (
    courseClass
) => {

    if (!courseClass.instructor) {
        return;
    }

    const instructor = await User.findById(
        courseClass.instructor
    )
        .select("_id role faculty status isVerified staffVerified")
        .lean();

    if (
        !instructor ||
        instructor.role !== "instructor"
    ) {
        throw createError(
            "Tài khoản giảng viên không hợp lệ",
            422
        );
    }

    if (
        instructor.status !== "active" ||
        (instructor.isVerified !== true && instructor.staffVerified !== true)
    ) {
        throw createError(
            "Tài khoản Instructor chưa đủ điều kiện hoạt động",
            422
        );
    }

    if (!instructor.faculty) {
        throw createError(
            "Instructor chưa được phân công khoa",
            422
        );
    }

    const instructorFaculty =
        await Faculty.findOne({
            _id: instructor.faculty,
            status: "active"
        }).lean();

    if (!instructorFaculty) {
        throw createError(
            "Khoa của Instructor không hợp lệ",
            422
        );
    }

    const classFaculty =
        await getCourseClassFaculty(courseClass);

    if (
        !classFaculty ||
        classFaculty.status !== "active"
    ) {
        throw createError(
            "Lớp học phần chưa xác định được khoa hợp lệ",
            422
        );
    }

    if (
        String(instructorFaculty._id) !==
        String(classFaculty._id)
    ) {
        throw createError(
            "Không được phân công Instructor khác khoa",
            422
        );
    }
};

// =====================================================
// 8. EXPORT
// =====================================================

module.exports = {
    getRequester,
    ensureInstructorFaculty,
    getCourseClassFaculty,
    ensureCourseClassAccess,
    getCourseClassFilter,
    validateInstructorAssignment
};
