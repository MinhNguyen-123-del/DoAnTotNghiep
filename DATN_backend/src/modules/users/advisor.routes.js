
const express = require("express");

const router = express.Router();

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const { authorize } = require(
    "../../middlewares/role.middleware"
);

const { requirePermission } = require(
    "../../middlewares/permission.middleware"
);

const controller = require(
    "./advisor.controller"
);

// =====================================================
// XAC THUC
// =====================================================

router.use(authenticate);

// =====================================================
// 1. ADMIN QUAN LY CO VAN
// =====================================================

// Danh sách cố vấn

router.get(
    "/",

    authorize("admin"),

    controller.getAdvisors
);

// Thống kê khoa đã có hoặc chưa có cố vấn

router.get(
    "/faculty-coverage",

    authorize("admin"),

    controller.getFacultyCoverage
);

// =====================================================
// 2. ADVISOR QUAN LY PHAM VI PHU TRACH
// =====================================================

// Thông tin cố vấn hiện tại

router.get(
    "/me",

    authorize("advisor"),

    requirePermission("academic:read"),

    controller.getMyProfile
);

// Danh sách lớp được phân công

router.get(
    "/me/classes",

    authorize("advisor"),

    requirePermission("academic:read"),

    controller.getMyClasses
);

// Danh sách sinh viên được phân công

router.get(
    "/me/students",

    authorize("advisor"),

    requirePermission("academic:read"),

    controller.getMyStudents
);

// =====================================================
// 3. ADMIN PHAN CONG KHOA CHO CO VAN
// =====================================================

router.patch(
    "/:advisorId/faculty",

    authorize("admin"),

    requirePermission("users:manage"),

    controller.assignFaculty
);

module.exports = router;
