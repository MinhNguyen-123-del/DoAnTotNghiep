const mongoose = require("mongoose");

const courseEnrollmentSchema = new mongoose.Schema(
    {
        courseClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CourseClass",
            required: true
        },

        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudentProfile",
            required: true
        },

        status: {
            type: String,
            enum: ["enrolled", "dropped"],
            default: "enrolled"
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

courseEnrollmentSchema.index(
    { courseClass: 1, student: 1 },
    { unique: true }
);

courseEnrollmentSchema.index({ student: 1, status: 1 });

module.exports = mongoose.model(
    "CourseEnrollment",
    courseEnrollmentSchema
);
