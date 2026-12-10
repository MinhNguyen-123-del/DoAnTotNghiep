const mongoose = require("mongoose");

const Notification = require("./notification.model");
const NotificationPreference = require("./notification-preference.model");
const Feedback = require("./feedback.model");

const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

const preferenceFields = {
  exam_schedule: "examSchedule",
  deadline_reminder: "deadlineReminder",
  credit_warning: "creditWarning",
  regulation_update: "regulationUpdate",
  system: "systemNotification",
};

// Lấy cài đặt thông báo
const getPreferences = async (userId) => {
  return NotificationPreference.findOneAndUpdate(
    { user: userId },
    { $setOnInsert: { user: userId } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

// Cập nhật cài đặt thông báo
const updatePreferences = async (userId, data) => {
  await getPreferences(userId);

  return NotificationPreference.findOneAndUpdate(
    { user: userId },
    { $set: data },
    { new: true, runValidators: true }
  );
};

// Tạo thông báo và kiểm tra trùng lặp
const createNotification = async (data) => {
  if (!data || !data.recipient) {
    throw createError(
      "Thiếu thông tin người nhận thông báo",
      400
    );
  }

  const preferences = await getPreferences(data.recipient);
  const field = preferenceFields[data.type || "system"];

  if (field && preferences[field] === false) {
    return {
      notification: null,
      skipped: true,
      reason: "Người dùng đã tắt loại thông báo này",
    };
  }

  try {
    const notification = await Notification.create(data);

    return {
      notification,
      skipped: false,
    };
  } catch (error) {
    // Bỏ qua thông báo đã tồn tại
    if (
      error.code === 11000 &&
      data.deduplicationKey &&
      error.keyPattern?.deduplicationKey
    ) {
      return {
        notification: null,
        skipped: true,
        reason: "Thông báo này đã được gửi trước đó",
      };
    }

    throw error;
  }
};

// Lấy danh sách thông báo
const getNotifications = async (userId, query = {}) => {
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const filter = { recipient: userId };

  if (query.isRead !== undefined) {
    filter.isRead = query.isRead;
  }
  if (query.type) filter.type = query.type;

  const [data, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    Notification.countDocuments(filter),
  ]);

  return {
    data,
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
};

// Đếm thông báo chưa đọc
const countUnread = async (userId) => {
  const count = await Notification.countDocuments({
    recipient: userId,
    isRead: false,
  });

  return { unreadCount: count };
};

// Đánh dấu một thông báo đã đọc
const markAsRead = async (userId, notificationId) => {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipient: userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  );

  if (!notification) {
    throw createError("Không tìm thấy thông báo", 404);
  }

  return notification;
};

// Đánh dấu tất cả thông báo đã đọc
const markAllAsRead = async (userId) => {
  const result = await Notification.updateMany(
    { recipient: userId, isRead: false },
    { $set: { isRead: true, readAt: new Date() } }
  );

  return { modifiedCount: result.modifiedCount };
};

// Xóa thông báo
const deleteNotification = async (userId, notificationId) => {
  const notification = await Notification.findOneAndDelete({
    _id: notificationId,
    recipient: userId,
  });

  if (!notification) {
    throw createError("Không tìm thấy thông báo", 404);
  }

  return { deleted: true };
};

// Tạo phản hồi AI
const createFeedback = async (userId, data) => {
  return Feedback.create({
    ...data,
    user: userId,
  });
};

// Lấy phản hồi của người dùng
const getMyFeedback = async (userId) => {
  return Feedback.find({ user: userId })
    .sort({ createdAt: -1 })
    .lean();
};

// Admin lấy tất cả phản hồi
const getAllFeedback = async () => {
  return Feedback.find()
    .sort({ createdAt: -1 })
    .lean();
};

// Cập nhật trạng thái phản hồi
const updateFeedbackStatus = async (feedbackId, status) => {
  if (!mongoose.isValidObjectId(feedbackId)) {
    throw createError("Feedback ID không hợp lệ");
  }

  const feedback = await Feedback.findByIdAndUpdate(
    feedbackId,
    { $set: { status } },
    { new: true, runValidators: true }
  );

  if (!feedback) {
    throw createError("Không tìm thấy phản hồi", 404);
  }

  return feedback;
};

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
