const mongoose = require("mongoose");
const StudentProfile = require("../modules/students/student-profile.model");
const AdministrativeClass = require(
    "../modules/administrative-class/administrative-class.model"
);
const CourseEnrollment = require(
    "../modules/attendance/models/course-enrollment.model"
);
const CourseClass = require(
    "../modules/attendance/models/course-class.model"
);

// =====================================================
// KIEM TRA PHAM VI TRUY CAP HO SO SINH VIEN
// =====================================================

const checkStudentAccess = (options = {}) => {
    const source = options.source || "params";
    const field = options.field || "studentId";

    return async (req, res, next) => {
        try {
            const studentId = req[source]?.[field];

            if (!studentId) {
                return res.status(400).json({
                    success: false,
                    message: "Thieu Student ID"
                });
            }

            if (!mongoose.isValidObjectId(studentId)) {
                return res.status(400).json({
                    success: false,
                    message: "Student ID khong hop le"
                });
            }

            const student = await StudentProfile.findById(studentId)
                .select("user administrativeClass");

            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: "Khong tim thay ho so sinh vien"
                });
            }

            // Admin co quyen truy cap toan bo du lieu.
            if (req.user.role === "admin") {
                req.targetStudent = student;
                return next();
            }

            // Sinh vien chi duoc xem ho so cua chinh minh.
            if (
                req.user.role === "student" &&
                String(student.user) === String(req.user.userId)
            ) {
                req.targetStudent = student;
                return next();
            }

            // Advisor chi truy cap sinh vien cua lop hanh chinh duoc phan cong.
            if (
                req.user.role === "advisor" &&
                student.administrativeClass
            ) {
                const administrativeClass = await AdministrativeClass.findOne({
                    _id: student.administrativeClass,
                    homeroomTeacher: req.user.userId,
                    status: "active"
                }).select("_id");

                if (administrativeClass) {
                    req.targetStudent = student;
                    return next();
                }
            }

            // Lecturer chi truy cap sinh vien trong lop hoc phan minh phu trach.
            if (req.user.role === "instructor") {
                const enrollments = await CourseEnrollment.find({
                    student: student._id,
                    status: "enrolled"
                }).select("courseClass");

                const courseClassIds = enrollments.map(
                    enrollment => enrollment.courseClass
                );

                if (courseClassIds.length > 0) {
                    const assignedCourseClass = await CourseClass.exists({
                        _id: { $in: courseClassIds },
                        instructor: req.user.userId,
                        status: { $ne: "cancelled" }
                    });

                    if (assignedCourseClass) {
                        req.targetStudent = student;
                        return next();
                    }
                }
            }

            return res.status(403).json({
                success: false,
                message: "Ban khong co quyen truy cap ho so sinh vien nay"
            });
        } catch (error) {
            next(error);
        }
    };
};

module.exports = {
    checkStudentAccess
};
