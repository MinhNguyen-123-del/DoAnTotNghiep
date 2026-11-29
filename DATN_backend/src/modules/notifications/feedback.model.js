
const mongoose = require("mongoose");

const feedbackSchema = new mongoose.Schema(
  {
    // Người gửi đánh giá
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    // ID cuộc hội thoại (nếu có)
    conversationId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // ID tin nhắn AI được đánh giá (nếu có)
    messageId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },

    // Loại đánh giá
    feedbackType: {
      type: String,
      enum: ["helpful", "not_helpful"],
      required: true,
    },

    // Số sao đánh giá
    rating: {
      type: Number,
      min: 1,
      max: 5,
      default: null,
    },

    // Nội dung nhận xét
    comment: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },

    // Trạng thái xử lý phản hồi
    status: {
      type: String,
      enum: ["pending", "reviewed", "resolved"],
      default: "pending",
      index: true,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Tối ưu truy vấn phản hồi của người dùng
feedbackSchema.index({
  user: 1,
  createdAt: -1,
});

module.exports = mongoose.model("Feedback", feedbackSchema);
