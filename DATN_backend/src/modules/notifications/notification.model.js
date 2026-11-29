
const mongoose = require("mongoose");

const notificationSchema = new mongoose.Schema(
  {
    // Người nhận thông báo
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // Tiêu đề thông báo
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },

    // Nội dung thông báo
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },

    // Phân loại thông báo
    type: {
      type: String,
      enum: [
        "exam_schedule",
        "deadline_reminder",
        "credit_warning",
        "regulation_update",
        "system",
      ],
      default: "system",
      index: true,
    },

    // Nguồn phát sinh thông báo
    source: {
      type: String,
      enum: [
        "academic",
        "study_plan",
        "knowledge",
        "system",
      ],
      default: "system",
    },

    // ID của dữ liệu liên quan
    referenceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
// Khóa định danh chống gửi thông báo trùng lặp
    deduplicationKey: {
      type: String,
      trim: true,
      default: null,
    },
    // Đường dẫn điều hướng ở frontend
    actionUrl: {
      type: String,
      trim: true,
      default: "",
    },

    // Trạng thái đã đọc
    isRead: {
      type: Boolean,
      default: false,
      index: true,
    },

    // Thời gian đọc
    readAt: {
      type: Date,
      default: null,
    },

    // Thời gian gửi
    sentAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Tối ưu truy vấn danh sách thông báo
notificationSchema.index({
  recipient: 1,
  createdAt: -1,
});

// Tối ưu truy vấn thông báo chưa đọc
notificationSchema.index({
  recipient: 1,
  isRead: 1,
  createdAt: -1,
});
// Ngăn tạo thông báo tự động trùng lặp
notificationSchema.index(
  { deduplicationKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      deduplicationKey: { $type: "string" },
    },
  }
);
  module.exports = mongoose.model(
    "Notification",
    notificationSchema
  );
