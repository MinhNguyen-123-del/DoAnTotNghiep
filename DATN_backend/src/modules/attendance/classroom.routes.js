const express = require("express");

const authenticate = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");

const controller = require("./classroom.controller");

const router = express.Router();

router.use(authenticate);

// Xem danh sach phong hoc
router.get(
    "/",
    authorize("admin", "instructor", "student"),
    controller.getClassrooms
);

// Xem chi tiet phong hoc
router.get(
    "/:classroomId",
    authorize("admin", "instructor", "student"),
    controller.getClassroomById
);

// Admin tao phong hoc
router.post(
    "/",
    authorize("admin"),
    controller.createClassroom
);

// Admin cap nhat phong hoc
router.patch(
    "/:classroomId",
    authorize("admin"),
    controller.updateClassroom
);

// Admin ngung su dung phong hoc
router.patch(
    "/:classroomId/deactivate",
    authorize("admin"),
    controller.deactivateClassroom
);

module.exports = router;