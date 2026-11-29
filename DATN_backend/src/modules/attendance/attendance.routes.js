
const express = require("express");
const router = express.Router();

const authenticate = require("../../middlewares/auth.middleware");

const {
    requirePermission
} = require("../../middlewares/permission.middleware");

const {
    checkStudentAccess
} = require("../../middlewares/student-access.middleware");

const controller = require("./attendance.controller");

// =====================================================
// AUTHENTICATION
// =====================================================

router.use(authenticate);

// =====================================================
// QUAN LY LOP HOC PHAN - ADMIN
// =====================================================

// Tao lop hoc phan
router.post(
    "/classes",
    requirePermission("attendance:write"),
    requireRole("admin"),
    controller.createCourseClass
);

// Ghi danh sinh vien
router.post(
    "/classes/:courseClassId/enrollments",
    requirePermission("attendance:write"),
    requireRole("admin"),
    controller.enrollStudents
);

// Tu dong ghi danh theo lop hanh chinh
router.post(
    "/course-classes/:courseClassId/enroll-administrative-class",
    requirePermission("attendance:write"),
    requireRole("admin"),
    controller.enrollAdministrativeClassStudents
);

// =====================================================
// XEM LOP HOC PHAN
// =====================================================

router.get(
    "/classes",
    requirePermission("attendance:read"),
    requireRole("admin", "instructor"),
    controller.getCourseClasses
);

// =====================================================
// GIANG VIEN QUAN LY DIEM DANH
// =====================================================

// Tao buoi hoc
router.post(
    "/classes/:courseClassId/sessions",
    requirePermission("attendance:write"),
    requireRole("admin", "instructor"),
    controller.createCourseSession
);

// Luu diem danh
router.put(
    "/sessions/:courseSessionId/records",
    requirePermission("attendance:write"),
    requireRole("admin", "instructor"),
    controller.saveAttendanceRecords
);

// Tong hop chuyen can lop hoc phan
router.get(
    "/classes/:courseClassId/summary",
    requirePermission("attendance:read"),
    requireRole("admin", "instructor"),
    controller.getCourseClassSummary
);

// =====================================================
// SINH VIEN XEM DIEM DANH
// =====================================================

router.get(
    "/students/:studentId",
    requirePermission("attendance:read"),
    requireRole("admin", "student"),
    checkStudentAccess(),
    controller.getStudentAttendance
);

module.exports = router;

// Middleware gioi han vai tro cho cac nghiep vu
// chua duoc tach thanh permission rieng.
function requireRole(...roles) {
    return (req, res, next) => {
        if (!roles.includes(req.user?.role)) {
            return res.status(403).json({
                success: false,
                message: "Ban khong co quyen thuc hien chuc nang nay"
            });
        }

        next();
    };
}
