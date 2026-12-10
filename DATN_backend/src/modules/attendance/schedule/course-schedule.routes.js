const express = require("express");

const router = express.Router();

const controller = require("./course-schedule.controller");

// Middleware xác thực và phân quyền.
// Đường dẫn này giả định middleware nằm trong src/middlewares.
const authenticate = require(
    "../../../middlewares/auth.middleware"
);

const { authorize } = require(
    "../../../middlewares/role.middleware"
);

// =====================================================
// TAT CA API DEU CAN DANG NHAP
// =====================================================

router.use(authenticate);

router.get("/shifts", authorize("admin", "instructor"), (_req, res) => {
    const { SHIFT_CONFIG } = require("./schedule.config");
    res.json({ success: true, data: Object.entries(SHIFT_CONFIG).map(([id, config]) => ({ id: Number(id), ...config })) });
});

// =====================================================
// 1. TAO LICH HOC
// Admin va giang vien phu trach
// =====================================================

router.post(
    "/classes/:courseClassId",
    authorize("admin", "instructor"),
    controller.createSchedule
);

// =====================================================
// 2. XEM LICH HOC CUA LOP
// Admin va giang vien phu trach
// =====================================================

router.get(
    "/classes/:courseClassId",
    authorize("admin", "instructor"),
    controller.getSchedules
);

// =====================================================
// 3. CAP NHAT LICH HOC
// Admin va giang vien phu trach
// =====================================================

router.patch(
    "/sessions/:courseSessionId",
    authorize("admin", "instructor"),
    controller.updateSchedule
);

// =====================================================
// 4. HUY BUOI HOC
// Admin va giang vien phu trach
// =====================================================

router.patch(
    "/sessions/:courseSessionId/cancel",
    authorize("admin", "instructor"),
    controller.cancelSchedule
);

module.exports = router;
