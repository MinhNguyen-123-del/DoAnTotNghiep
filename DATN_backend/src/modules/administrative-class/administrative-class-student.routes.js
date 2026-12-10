const express = require("express");

const router = express.Router();

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const { authorize } = require(
    "../../middlewares/role.middleware"
);
const { requirePermission } = require("../../middlewares/permission.middleware");

const controller = require(
    "./administrative-class-student.controller"
);

// ==========================================
// XAC THUC VA PHAN QUYEN
// ==========================================

// Bat buoc dang nhap
router.use(authenticate);

// Chi admin duoc quan ly sinh vien trong lop
router.use(authorize("admin"));

// ==========================================
// 1. THEM SINH VIEN VAO LOP
// POST /api/administrative-classes/:id/students
// ==========================================

router.post(
    "/:id/students",
    requirePermission("users:manage"),
    controller.addStudent
);

// ==========================================
// 2. DANH SACH SINH VIEN TRONG LOP
// GET /api/administrative-classes/:id/students
// ==========================================

router.get(
    "/:id/students",
    controller.getStudents
);

// ==========================================
// 3. CHUYEN LOP
// PATCH /api/administrative-classes/students/:studentId/transfer
// ==========================================

router.patch(
    "/students/:studentId/transfer",
    requirePermission("users:manage"),
    controller.transferStudent
);

// ==========================================
// 4. GO SINH VIEN KHOI LOP
// DELETE /api/administrative-classes/:id/students/:studentId
// ==========================================

router.delete(
    "/:id/students/:studentId",
    requirePermission("users:manage"),
    controller.removeStudent
);

// ==========================================
// 5. LAY DANH SACH LOP HOC PHAN
// GET /api/administrative-classes/:id/course-classes
// ==========================================

router.get(
    "/:id/course-classes",
    controller.getCourseClasses
);

module.exports = router;
