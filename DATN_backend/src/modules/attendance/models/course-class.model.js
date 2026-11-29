const mongoose = require("mongoose");

const courseClassSchema = new mongoose.Schema(
    {
        classCode: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            uppercase: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        subject: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            required: true
        },

        semester: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Semester",
            required: true
        },
// Lớp hành chính học học phần này
        administrativeClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AdministrativeClass",
            default: null
},
        instructor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        attendanceRequired: {
            type: Boolean,
            default: true
        },

        totalSessions: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "Tong so buoi hoc phai la so nguyen"
            }
        },

        maxAllowedAbsences: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message: "So buoi nghi toi da phai la so nguyen"
            }
        },

        status: {
            type: String,
            enum: ["planned", "ongoing", "completed", "cancelled"],
            default: "planned"
        },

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

courseClassSchema.index({ semester: 1, instructor: 1 });
courseClassSchema.index({ subject: 1, semester: 1 });
courseClassSchema.index({
    administrativeClass: 1,
    semester: 1
});
module.exports = mongoose.model("CourseClass", courseClassSchema);
