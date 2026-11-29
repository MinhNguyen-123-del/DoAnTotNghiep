
const mongoose = require("mongoose");

const examScheduleSchema = new mongoose.Schema(
    {
        // Lớp học phần tổ chức thi
        courseClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CourseClass",
            required: true
        },

        // Thời gian bắt đầu thi
        startAt: {
            type: Date,
            required: true
        },

        // Thời gian kết thúc thi
        endAt: {
            type: Date,
            required: true
        },

        // Phòng thi
        room: {
            type: String,
            required: true,
            trim: true
        },

        // Địa điểm thi
        location: {
            type: String,
            trim: true,
            default: ""
        },

        // Hình thức thi
        examType: {
            type: String,
            enum: ["midterm", "final", "retake"],
            required: true
        },

        // Trạng thái lịch thi
        status: {
            type: String,
            enum: [
                "scheduled",
                "postponed",
                "cancelled",
                "completed"
            ],
            default: "scheduled"
        },

        // Ghi chú
        note: {
            type: String,
            trim: true,
            default: ""
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

// Thời gian kết thúc phải sau thời gian bắt đầu
examScheduleSchema.pre("validate", function () {
    if (
        this.startAt &&
        this.endAt &&
        this.endAt <= this.startAt
    ) {
        this.invalidate(
            "endAt",
            "Thời gian kết thúc phải sau thời gian bắt đầu"
        );
    }
});

// Tối ưu truy vấn lịch thi theo lớp học phần
examScheduleSchema.index({
    courseClass: 1,
    startAt: 1
});

// Tối ưu truy vấn lịch thi theo thời gian
examScheduleSchema.index({
    startAt: 1,
    status: 1
});

module.exports = mongoose.model(
    "ExamSchedule",
    examScheduleSchema
);
