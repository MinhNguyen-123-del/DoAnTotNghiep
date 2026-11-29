
const service = require("./notification.service");

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

const send = (res, message, data, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

const createNotification = handle(async (req, res) => {
  console.log("BODY NHAN DUOC:", req.body);
  console.log("RECIPIENT:", req.body?.recipient);

  const result = await service.createNotification(req.body);

  return send(
    res,
    result.skipped
      ? "Người dùng đã tắt loại thông báo này"
      : "Tạo thông báo thành công",
    result,
    result.skipped ? 200 : 201
  );
});

const getNotifications = handle(async (req, res) => {
  const result = await service.getNotifications(
    req.user.userId,
    req.query
  );

  return send(res, "Lấy danh sách thông báo thành công", result);
});

const countUnread = handle(async (req, res) => {
  const result = await service.countUnread(req.user.userId);
  return send(res, "Đếm thông báo chưa đọc thành công", result);
});

const markAsRead = handle(async (req, res) => {
  const result = await service.markAsRead(
    req.user.userId,
    req.params.notificationId
  );

  return send(res, "Đánh dấu đã đọc thành công", result);
});

const markAllAsRead = handle(async (req, res) => {
  const result = await service.markAllAsRead(req.user.userId);
  return send(res, "Đánh dấu tất cả đã đọc thành công", result);
});

const deleteNotification = handle(async (req, res) => {
  const result = await service.deleteNotification(
    req.user.userId,
    req.params.notificationId
  );

  return send(res, "Xóa thông báo thành công", result);
});

const getPreferences = handle(async (req, res) => {
  const result = await service.getPreferences(req.user.userId);
  return send(res, "Lấy cài đặt thông báo thành công", result);
});

const updatePreferences = handle(async (req, res) => {
  const result = await service.updatePreferences(
    req.user.userId,
    req.body
  );

  return send(res, "Cập nhật cài đặt thông báo thành công", result);
});

const createFeedback = handle(async (req, res) => {
  const result = await service.createFeedback(
    req.user.userId,
    req.body
  );

  return send(res, "Gửi phản hồi thành công", result, 201);
});

const getMyFeedback = handle(async (req, res) => {
  const result = await service.getMyFeedback(req.user.userId);
  return send(res, "Lấy phản hồi của tôi thành công", result);
});

const getAllFeedback = handle(async (req, res) => {
  const result = await service.getAllFeedback();
  return send(res, "Lấy tất cả phản hồi thành công", result);
});

const updateFeedbackStatus = handle(async (req, res) => {
  const result = await service.updateFeedbackStatus(
    req.params.feedbackId,
    req.body.status
  );

  return send(res, "Cập nhật trạng thái phản hồi thành công", result);
});

module.exports = {
  createNotification,
  getNotifications,
  countUnread,
  markAsRead,
  markAllAsRead,
  deleteNotification,
  getPreferences,
  updatePreferences,
  createFeedback,
  getMyFeedback,
  getAllFeedback,
  updateFeedbackStatus,
};
