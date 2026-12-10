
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
    "./academic-grading.controller"
);

// =====================================================
// XAC THUC
// =====================================================

router.use(authenticate);

// =====================================================
// PHAN QUYEN
// =====================================================

// Admin va Instructor duoc xem bang diem.
// Service tiep tuc kiem tra pham vi lop hoc phan.

const gradingReadAccess = [
    authorize("admin", "instructor"),
    requirePermission("academic:read")
];

// Admin va Instructor duoc nhap diem.
// Instructor chi duoc nhap diem lop duoc phan cong.

const gradingWriteAccess = [
    authorize("admin", "instructor"),
    requirePermission("academic:read"),
    requirePermission("attendance:write")
];

// Chi Admin duoc cau hinh va xac nhan diem.

const adminGradingAccess = [
    authorize("admin"),
    requirePermission("academic:write")
];

// =====================================================
// 1. CAU HINH TRONG SO
// =====================================================

// Admin cau hinh trong so.

router.put(
    "/classes/:courseClassId/grading-config",
    adminGradingAccess,
    controller.configureGrading
);

// Xem cau hinh trong so.

router.get(
    "/classes/:courseClassId/grading-config",
    gradingReadAccess,
    controller.getGradingConfiguration
);

// =====================================================
// 2. BANG DIEM LOP HOC PHAN
// =====================================================

router.get(
    "/classes/:courseClassId/grades",
    gradingReadAccess,
    controller.getCourseClassGrades
);

// =====================================================
// 3. NHAP VA CAP NHAT DIEM
// =====================================================

router.put(
    "/classes/:courseClassId/students/:studentId/grades",
    gradingWriteAccess,
    controller.saveStudentGrades
);

// =====================================================
// 4. ADMIN XAC NHAN DIEM
// =====================================================

router.patch(
    "/classes/:courseClassId/records/:recordId/confirm",
    adminGradingAccess,
    controller.confirmStudentGrade
);

// =====================================================
// 5. ADMIN TU CHOI DIEM
// =====================================================

router.patch(
    "/classes/:courseClassId/records/:recordId/reject",
    adminGradingAccess,
    controller.rejectStudentGrade
);

module.exports = router;
