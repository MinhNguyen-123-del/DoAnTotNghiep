const express = require("express");

const router = express.Router();

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const { authorize } = require(
    "../../middlewares/role.middleware"
);

const controller = require(
    "./administrative-class.controller"
);

// ==========================================
// XAC THUC VA PHAN QUYEN
// ==========================================

// Bat buoc dang nhap
router.use(authenticate);

// Chi admin duoc quan ly lop hanh chinh
router.use(authorize("admin"));

// ==========================================
// 1. TAO LOP HANH CHINH
// POST /api/administrative-classes
// ==========================================

router.post(
    "/",
    controller.createAdministrativeClass
);

// ==========================================
// 2. LAY DANH SACH LOP HANH CHINH
// GET /api/administrative-classes
// ==========================================

router.get(
    "/",
    controller.getAdministrativeClasses
);

// ==========================================
// 3. LAY CHI TIET LOP
// GET /api/administrative-classes/:id
// ==========================================

router.get(
    "/:id",
    controller.getAdministrativeClassById
);

// ==========================================
// 4. CAP NHAT LOP
// PATCH /api/administrative-classes/:id
// ==========================================

router.patch(
    "/:id",
    controller.updateAdministrativeClass
);

// ==========================================
// 5. NGUNG HOAT DONG LOP
// PATCH /api/administrative-classes/:id/deactivate
// ==========================================

router.patch(
    "/:id/deactivate",
    controller.deactivateAdministrativeClass
);

module.exports = router;