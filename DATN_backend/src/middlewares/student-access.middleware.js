
const mongoose = require("mongoose");

const StudentProfile = require(
    "../modules/students/student-profile.model"
);

const AdministrativeClass = require(
    "../modules/administrative-class/administrative-class.model"
);

const CourseEnrollment = require(
    "../modules/attendance/models/course-enrollment.model"
);

const CourseClass = require(
    "../modules/attendance/models/course-class.model"
);

const User = require(
    "../modules/users/user.model"
);

const Major = require(
    "../modules/curriculums/major.model"
);

const Faculty = require(
    "../modules/curriculums/faculty.model"
);

// =====================================================
// 1. HAM HO TRO
// =====================================================

const normalizeCode = value =>
    String(value || "")
        .trim()
        .toUpperCase();

// =====================================================
// 2. KIEM TRA PHAM VI CO VAN HOC TAP
// =====================================================

const checkAdvisorScope = async (
    advisorId,
    student
) => {

    if (
        !mongoose.isValidObjectId(advisorId) ||
        !student ||
        !student.administrativeClass
    ) {
        return false;
    }

    // Kiểm tra tài khoản cố vấn

    const advisor = await User.findOne({
        _id: advisorId,
        role: "advisor",
        status: "active",
        $or: [{ isVerified: true }, { staffVerified: true }]
    })
        .select("faculty")
        .lean();

    // Cố vấn phải được phân công khoa

    if (!advisor || !advisor.faculty) {
        return false;
    }

    // Kiểm tra lớp hành chính được phân công

    const administrativeClass =
        await AdministrativeClass.findOne({
            _id: student.administrativeClass,

            homeroomTeacher: advisorId,

            status: "active"
        })
            .select("major cohort")
            .lean();

    if (!administrativeClass) {
        return false;
    }

    // Kiểm tra ngành đào tạo và khoa công tác

    const [major, faculty] = await Promise.all([

        Major.findOne({
            _id: administrativeClass.major,

            faculty: advisor.faculty,

            status: "active"
        })
            .select("majorCode faculty")
            .lean(),

        Faculty.findOne({
            _id: advisor.faculty,

            status: "active"
        })
            .select("facultyCode")
            .lean()

    ]);

    if (!major || !faculty) {
        return false;
    }

    // Kiểm tra thông tin đào tạo của sinh viên

    const studentFacultyCode =
        normalizeCode(student.faculty?.code);

    const studentMajorCode =
        normalizeCode(student.major?.code);

    const studentCohort =
        normalizeCode(student.cohort);

    // Không cấp quyền nếu thiếu thông tin

    if (
        !studentFacultyCode ||
        !studentMajorCode ||
        !studentCohort
    ) {
        return false;
    }

    // Không cho truy cập sinh viên khác khoa

    if (
        studentFacultyCode !==
        normalizeCode(faculty.facultyCode)
    ) {
        return false;
    }

    // Không cho truy cập sinh viên khác ngành của lớp

    if (
        studentMajorCode !==
        normalizeCode(major.majorCode)
    ) {
        return false;
    }

    // Không cho truy cập sinh viên khác khóa của lớp

    if (
        studentCohort !==
        normalizeCode(administrativeClass.cohort)
    ) {
        return false;
    }

    return true;
};

// =====================================================
// 3. KIEM TRA PHAM VI TRUY CAP HO SO SINH VIEN
// =====================================================

const checkStudentAccess = (options = {}) => {

    const source = options.source || "params";

    const field = options.field || "studentId";

    return async (req, res, next) => {

        try {

            // Kiểm tra xác thực

            if (
                !req.user?.userId ||
                !req.user?.role
            ) {
                return res.status(401).json({
                    success: false,

                    message:
                        "Vui lòng đăng nhập để tiếp tục"
                });
            }

            const studentId =
                req[source]?.[field];

            // Kiểm tra Student ID

            if (!studentId) {
                return res.status(400).json({
                    success: false,

                    message: "Thiếu Student ID"
                });
            }

            if (
                !mongoose.isValidObjectId(studentId)
            ) {
                return res.status(400).json({
                    success: false,

                    message:
                        "Student ID không hợp lệ"
                });
            }

            // Lấy thông tin sinh viên

            const student =
                await StudentProfile.findById(
                    studentId
                )
                    .select(
                        "user administrativeClass " +
                        "faculty major cohort"
                    );

            if (!student) {
                return res.status(404).json({
                    success: false,

                    message:
                        "Không tìm thấy hồ sơ sinh viên"
                });
            }

            // =========================================
            // ADMIN
            // =========================================

            // Admin được truy cập toàn bộ sinh viên

            if (req.user.role === "admin") {

                req.targetStudent = student;

                return next();
            }

            // =========================================
            // STUDENT
            // =========================================

            // Sinh viên chỉ truy cập hồ sơ cá nhân

            if (
                req.user.role === "student" &&

                String(student.user) ===
                String(req.user.userId)
            ) {

                req.targetStudent = student;

                return next();
            }

            // =========================================
            // ADVISOR
            // =========================================

            // Cố vấn chỉ truy cập sinh viên đúng phạm vi

            if (req.user.role === "advisor") {

                const isAllowed =
                    await checkAdvisorScope(

                        req.user.userId,

                        student

                    );

                if (isAllowed) {

                    req.targetStudent = student;

                    return next();
                }
            }

            // =========================================
            // INSTRUCTOR
            // =========================================

            // Giảng viên chỉ truy cập sinh viên
            // thuộc lớp học phần mình phụ trách

            if (
                req.user.role === "instructor"
            ) {

                const enrollments =
                    await CourseEnrollment.find({

                        student: student._id,

                        status: "enrolled"

                    })
                        .select("courseClass");

                const courseClassIds =
                    enrollments.map(
                        item => item.courseClass
                    );

                if (courseClassIds.length > 0) {

                    const assignedCourseClass =
                        await CourseClass.exists({

                            _id: {
                                $in: courseClassIds
                            },

                            instructor:
                                req.user.userId,

                            status: {
                                $ne: "cancelled"
                            }

                        });

                    if (assignedCourseClass) {

                        req.targetStudent = student;

                        return next();
                    }
                }
            }

            // =========================================
            // TU CHOI TRUY CAP
            // =========================================

            return res.status(403).json({

                success: false,

                message:
                    "Bạn không có quyền truy cập " +
                    "sinh viên ngoài phạm vi được phân công"

            });

        } catch (error) {

            next(error);

        }
    };
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {

    checkStudentAccess,

    checkAdvisorScope

};
