
const express = require("express");
const router = express.Router();

const authenticate = require(
    "../../../middlewares/auth.middleware"
);

const controller = require("./exam-schedule.controller");
const validation = require("./exam-schedule.validation");

// Middleware kiểm tra dữ liệu Joi
const validate = (schema, source = "body") => {
    return (req, res, next) => {
        const { error, value } = schema.validate(
            req[source],
            {
                abortEarly: false,
                stripUnknown: true,
                convert: true
            }
        );

        if (error) {
            return res.status(400).json({
                success: false,
                message: "Dữ liệu không hợp lệ",
                errors: error.details.map(
                    (item) => item.message
                )
            });
        }

        if (source === "body") {
            req.body = value;
        } else if (source === "query") {
            req.validatedQuery = value;
        } else if (source === "params") {
            req.validatedParams = value;
        }

        next();
    };
};

// Middleware phân quyền
const allowRoles = (...roles) => {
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
};

// Tất cả API yêu cầu đăng nhập
router.use(authenticate);

// 1. Admin tạo lịch thi
router.post(
    "/",
    allowRoles("admin"),
    validate(validation.createExamScheduleSchema),
    controller.createExamSchedule
);

// 2. Admin xem danh sách lịch thi
router.get(
    "/",
    allowRoles("admin"),
    validate(validation.examScheduleQuerySchema, "query"),
    controller.getExamSchedules
);

// 3. Admin xem chi tiết lịch thi
router.get(
    "/:examScheduleId",
    allowRoles("admin"),
    validate(validation.examScheduleIdParamsSchema, "params"),
    controller.getExamScheduleById
);

// 4. Admin cập nhật lịch thi
router.patch(
    "/:examScheduleId",
    allowRoles("admin"),
    validate(validation.examScheduleIdParamsSchema, "params"),
    validate(validation.updateExamScheduleSchema),
    controller.updateExamSchedule
);

module.exports = router;
