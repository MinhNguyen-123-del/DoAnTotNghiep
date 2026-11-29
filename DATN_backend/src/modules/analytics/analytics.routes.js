
const express = require("express");
const router = express.Router();

const authenticate = require("../../middlewares/auth.middleware");

const {
    requirePermission
} = require("../../middlewares/permission.middleware");

const {
    checkStudentAccess
} = require("../../middlewares/student-access.middleware");

const controller = require("./analytics.controller");

// =====================================================
// AUTHENTICATION
// =====================================================

// Tat ca API Analytics deu yeu cau dang nhap
router.use(authenticate);

// =====================================================
// RBAC + OWNERSHIP
// =====================================================

// Kiem tra quyen doc du lieu hoc tap
// va pham vi sinh vien duoc truy cap
const canReadStudentAnalytics = [
    requirePermission("academic:read"),
    checkStudentAccess()
];

// Kiem tra quyen ghi du lieu hoc tap
// va pham vi sinh vien duoc thao tac
const canWriteStudentAnalytics = [
    requirePermission("academic:write"),
    checkStudentAccess()
];

// =====================================================
// ANALYTICS ROUTES
// =====================================================

// 1. Xu huong GPA
router.get(
    "/students/:studentId/gpa-trend",
    ...canReadStudentAnalytics,
    controller.getGPATrend
);

// 2. Phan tich mon hoc
router.get(
    "/students/:studentId/subjects",
    ...canReadStudentAnalytics,
    controller.getSubjectAnalysis
);

// 3. Phan tich nguy co hoc tap
router.get(
    "/students/:studentId/risk",
    ...canReadStudentAnalytics,
    controller.getAcademicRisk
);

// 4. Canh bao tin chi
router.get(
    "/students/:studentId/credit-warning",
    ...canReadStudentAnalytics,
    controller.getCreditWarning
);

// 5. Du bao GPA
router.post(
    "/students/:studentId/gpa-forecast",
    ...canReadStudentAnalytics,
    controller.forecastGPA
);

// 6. De xuat cai thien hoc tap
router.get(
    "/students/:studentId/improvement-plan",
    ...canReadStudentAnalytics,
    controller.getImprovementPlan
);

// 7. Danh sach canh bao hoc tap
router.get(
    "/students/:studentId/alerts",
    ...canReadStudentAnalytics,
    controller.getAlerts
);

// 8. Tao canh bao hoc tap
router.post(
    "/students/:studentId/alerts/generate",
    ...canWriteStudentAnalytics,
    controller.generateAlerts
);

module.exports = router;
