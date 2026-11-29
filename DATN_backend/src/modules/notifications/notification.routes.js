
const express = require("express");
const router = express.Router();

const authenticate = require("../../middlewares/auth.middleware");
const controller = require("./notification.controller");
const validation = require("./notification.validation");


const validate = (schema, source = "body") => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
      convert: true,
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: "Dữ liệu không hợp lệ",
        errors: error.details.map((item) => item.message),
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

const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Bạn không có quyền thực hiện chức năng này",
      });
    }

    next();
  };
};

// Tất cả API đều yêu cầu đăng nhập
router.use(authenticate);

// Tạo thông báo thủ công: chỉ Admin
router.post(
  "/",
  allowRoles("admin"),
  validate(validation.createNotificationSchema),
  controller.createNotification
);

// Danh sách thông báo của tài khoản hiện tại
router.get(
  "/",
  validate(validation.notificationQuerySchema, "query"),
  controller.getNotifications
);

// Đếm thông báo chưa đọc
router.get("/unread-count", controller.countUnread);

// Đánh dấu tất cả thông báo đã đọc
router.patch("/read-all", controller.markAllAsRead);

// Lấy cài đặt thông báo
router.get("/preferences", controller.getPreferences);

// Cập nhật cài đặt thông báo
router.patch(
  "/preferences",
  validate(validation.updatePreferenceSchema),
  controller.updatePreferences
);

// Đánh dấu một thông báo đã đọc
router.patch(
  "/:notificationId/read",
  validate(validation.notificationIdParamsSchema, "params"),
  controller.markAsRead
);

// Xóa một thông báo
router.delete(
  "/:notificationId",
  validate(validation.notificationIdParamsSchema, "params"),
  controller.deleteNotification
);

// Gửi đánh giá AI
router.post(
  "/feedback",
  validate(validation.createFeedbackSchema),
  controller.createFeedback
);

// Xem đánh giá của bản thân
router.get("/feedback/me", controller.getMyFeedback);

// Admin xem tất cả đánh giá
router.get(
  "/feedback",
  allowRoles("admin"),
  controller.getAllFeedback
);

// Admin xử lý đánh giá
router.patch(
  "/feedback/:feedbackId/status",
  allowRoles("admin"),
  validate(validation.feedbackIdParamsSchema, "params"),
  validate(validation.updateFeedbackStatusSchema),
  controller.updateFeedbackStatus
);

module.exports = router;
