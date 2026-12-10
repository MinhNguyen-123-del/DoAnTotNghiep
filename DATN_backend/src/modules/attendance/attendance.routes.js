
const express = require("express");
const router = express.Router();

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const {
    requirePermission
} = require(
    "../../middlewares/permission.middleware"
);

const {
    checkStudentAccess
} = require(
    "../../middlewares/student-access.middleware"
);

const controller = require(
    "./attendance.controller"
);

const courseManagementController = require(
    "./course-management.controller"
);

// =====================================================
// AUTHENTICATION
// =====================================================

router.use(authenticate);

// =====================================================
// 1. QUAN LY LOP HOC PHAN - ADMIN
// =====================================================

// Tao lop hoc phan

router.post(
    "/classes",
    requirePermission("attendance:write"),
    requireRole("admin"),
    controller.createCourseClass
);

router.patch(
    "/classes/:courseClassId/instructor",
    requireRole("admin"),
    requirePermission("attendance:write"),
    async (req, res, next) => {
        try { return res.json({ success: true, data: await require("./instructor-assignment.service").assignInstructor(req) }); }
        catch (error) { return next(error); }
    }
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
// 2. XEM DANH SACH LOP HOC PHAN
// =====================================================

router.get(
    "/classes",
    requirePermission("attendance:read"),
    requireRole("admin", "instructor"),
    controller.getCourseClasses
);

// =====================================================
// 3. QUAN LY BUOI HOC VA DIEM DANH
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
// 4. QUAN LY LOP HOC PHAN TICH HOP
// =====================================================

// Lay danh sach sinh vien, buoi hoc,
// diem danh va diem thanh phan.

router.get(
    "/classes/:courseClassId/management",

    requireRole("admin", "instructor"),

    requirePermission("attendance:read"),

    requirePermission("academic:read"),

    courseManagementController.getCourseManagement
);

// =====================================================
// 5. SINH VIEN XEM DIEM DANH
// =====================================================

router.get(
    "/students/:studentId",
    requirePermission("attendance:read"),
    requireRole("admin", "student"),
    checkStudentAccess(),
    controller.getStudentAttendance
);

// =====================================================
// 6. MIDDLEWARE KIEM TRA VAI TRO
// =====================================================

function requireRole(...roles) {

    return (req, res, next) => {

        if (!roles.includes(req.user?.role)) {

            return res.status(403).json({
                success: false,
                message:
                    "Bạn không có quyền thực hiện chức năng này"
            });
        }

        next();
    };
}

// =====================================================
// EXPORT
// =====================================================

module.exports = router;
