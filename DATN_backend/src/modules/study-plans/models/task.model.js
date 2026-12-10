const mongoose = require("mongoose");

// Model quản lý công việc và thời hạn học tập của sinh viên
const taskSchema = new mongoose.Schema(
  {
    // Sinh viên sở hữu công việc
    student: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudentProfile",
      required: [true, "Sinh viên không được để trống"],
    },

    // Kế hoạch học tập chứa công việc
    studyPlan: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "StudyPlan",
      default: null,
      required: function () { return (this.source ?? this.getUpdate?.()?.$setOnInsert?.source) !== "instructor"; },
    },

    // Môn học liên quan (không bắt buộc)
    plannedCourse: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PlannedCourse",
      default: null,
    },

    // Tiêu đề công việc
    title: {
      type: String,
      required: [true, "Tên công việc không được để trống"],
      trim: true,
      maxlength: [200, "Tên công việc không được vượt quá 200 ký tự"],
    },

    // Mô tả chi tiết công việc
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: [2000, "Mô tả không được vượt quá 2000 ký tự"],
    },

    // Thời hạn hoàn thành
    dueDate: {
      type: Date,
      required: [true, "Thời hạn hoàn thành không được để trống"],
    },

    // Mức độ ưu tiên
    priority: {
      type: String,
      enum: {
        values: ["low", "medium", "high", "urgent"],
        message: "Mức độ ưu tiên không hợp lệ",
      },
      default: "medium",
    },

    // Trạng thái công việc
    status: {
      type: String,
      enum: {
        values: ["todo", "in_progress", "completed", "cancelled"],
        message: "Trạng thái công việc không hợp lệ",
      },
      default: "todo",
    },
// Nguồn tạo công việc
source: {
    type: String,
    enum: [
        "manual",
        "ai",
        "analytics",
        "instructor"
    ],
    default: "manual"
},
instructor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
courseClass: { type: mongoose.Schema.Types.ObjectId, ref: "CourseClass", default: null },
assignmentGroup: { type: String, default: null, maxlength: 100 },
assignmentAttachments: [{ _id: false, fileId: String, originalName: String, path: String, size: Number }],
allowLate: { type: Boolean, default: false },
allowResubmit: { type: Boolean, default: true },
submission: {
  files: [{ _id: false, fileId: String, originalName: String, path: String, size: Number }],
  submittedAt: { type: Date, default: null },
  note: { type: String, default: "", maxlength: 1000 },
  late: { type: Boolean, default: false },
  score: { type: Number, default: null, min: 0, max: 10 },
  feedback: { type: String, default: "", maxlength: 2000 },
  returnedAt: { type: Date, default: null }
},

// Mã đề xuất để hạn chế lưu trùng
suggestionId: {
    type: String,
    default: null,
    maxlength: 100
},

// Lý do hệ thống đề xuất công việc
suggestionReason: {
    type: String,
    trim: true,
    maxlength: 1000,
    default: ""
},
    // Thời điểm hoàn thành công việc
    completedAt: {
      type: Date,
      default: null,
    },

    // Thời hạn đã được gửi thông báo nhắc nhở
    remindedDueDate: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    versionKey: false,
  }
);

// Tự động ghi nhận thời điểm hoàn thành công việc
taskSchema.pre("validate", function () {
  if (this.status === "completed" && !this.completedAt) {
    this.completedAt = new Date();
  }
});

// Tìm công việc của sinh viên theo hạn hoàn thành
taskSchema.index({ student: 1, dueDate: 1 });

// Tìm công việc theo kế hoạch và trạng thái
taskSchema.index({ studyPlan: 1, status: 1 });

// Tìm công việc liên quan đến môn học
taskSchema.index({ plannedCourse: 1 });

// Hỗ trợ truy vấn tự động nhắc nhở deadline học tập
taskSchema.index({ status: 1, dueDate: 1 });
taskSchema.index(
    {
        student: 1,
        studyPlan: 1,
        suggestionId: 1
    },
    {
        unique: true,

        partialFilterExpression: {
            suggestionId: {
                $type: "string"
            }
        }
    }
);
// Tạo Model
const Task = mongoose.model("Task", taskSchema);

module.exports = Task;
