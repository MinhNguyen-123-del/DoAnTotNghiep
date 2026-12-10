
const express = require("express");

const router = express.Router();

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const { authorize } = require(
    "../../middlewares/role.middleware"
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
    "./analytics.controller"
);

// =====================================================
// 1. AUTHENTICATION
// =====================================================

// Tat ca API Analytics deu yeu cau dang nhap

router.use(authenticate);

// =====================================================
// 2. RBAC + OWNERSHIP
// =====================================================

// Admin: Xem tat ca sinh vien
// Advisor: Xem sinh vien duoc phan cong
// Student: Chi xem du lieu cua minh
// Instructor: Khong duoc truy cap Analytics

const canReadStudentAnalytics = [

    authorize(
        "admin",
        "advisor",
        "student"
    ),

    requirePermission("academic:read"),

    checkStudentAccess()
];

// Chi Admin va Advisor duoc tao canh bao hoc tap.
// Advisor chi duoc thao tac voi sinh vien phu trach.

const canWriteStudentAnalytics = [

    authorize(
        "admin",
        "advisor"
    ),

    requirePermission("analytics:read"),

    checkStudentAccess()
];

// =====================================================
// 3. XU HUONG GPA
// =====================================================

router.get(
    "/students/:studentId/gpa-trend",

    ...canReadStudentAnalytics,

    controller.getGPATrend
);

// =====================================================
// 4. PHAN TICH MON HOC
// =====================================================

router.get(
    "/students/:studentId/subjects",

    ...canReadStudentAnalytics,

    controller.getSubjectAnalysis
);

// =====================================================
// 5. PHAN TICH NGUY CO HOC TAP
// =====================================================

router.get(
    "/students/:studentId/risk",

    ...canReadStudentAnalytics,

    controller.getAcademicRisk
);

// =====================================================
// 6. CANH BAO TIN CHI
// =====================================================

router.get(
    "/students/:studentId/credit-warning",

    ...canReadStudentAnalytics,

    controller.getCreditWarning
);

// =====================================================
// 7. DU BAO GPA
// =====================================================

router.post(
    "/students/:studentId/gpa-forecast",

    ...canReadStudentAnalytics,

    controller.forecastGPA
);

// =====================================================
// 8. DE XUAT CAI THIEN HOC TAP
// =====================================================

router.get(
    "/students/:studentId/improvement-plan",

    ...canReadStudentAnalytics,

    controller.getImprovementPlan
);

// =====================================================
// 9. DANH SACH CANH BAO HOC TAP
// =====================================================

router.get(
    "/students/:studentId/alerts",

    ...canReadStudentAnalytics,

    controller.getAlerts
);

// =====================================================
// 10. TAO CANH BAO HOC TAP
// =====================================================

router.post(
    "/students/:studentId/alerts/generate",

    ...canWriteStudentAnalytics,

    controller.generateAlerts
);

// =====================================================
// EXPORT
// =====================================================

module.exports = router;
