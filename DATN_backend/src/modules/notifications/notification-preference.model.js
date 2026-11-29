
const mongoose = require("mongoose");

const notificationPreferenceSchema = new mongoose.Schema(
  {
    // Tài khoản sở hữu cài đặt thông báo
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },

    // Nhận thông báo lịch thi
    examSchedule: {
      type: Boolean,
      default: true,
    },

    // Nhận thông báo nhắc deadline
    deadlineReminder: {
      type: Boolean,
      default: true,
    },

    // Nhận cảnh báo thiếu tín chỉ
    creditWarning: {
      type: Boolean,
      default: true,
    },

    // Nhận thông báo cập nhật quy chế
    regulationUpdate: {
      type: Boolean,
      default: true,
    },

    // Nhận thông báo hệ thống
    systemNotification: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

module.exports = mongoose.model(
  "NotificationPreference",
  notificationPreferenceSchema
);
