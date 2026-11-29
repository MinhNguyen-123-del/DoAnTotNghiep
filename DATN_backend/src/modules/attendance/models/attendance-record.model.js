const mongoose = require("mongoose");

const attendanceRecordSchema = new mongoose.Schema(
    {
        courseSession: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CourseSession",
            required: true
        },

        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudentProfile",
            required: true
        },

        status: {
            type: String,
            enum: ["present", "absent", "late", "excused"],
            required: true
        },

        note: {
            type: String,
            trim: true,
            default: ""
        },

        recordedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

attendanceRecordSchema.index(
    { courseSession: 1, student: 1 },
    { unique: true }
);

attendanceRecordSchema.index({ student: 1, status: 1 });

module.exports = mongoose.model(
    "AttendanceRecord",
    attendanceRecordSchema
);
