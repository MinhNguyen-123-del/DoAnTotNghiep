
const mongoose = require("mongoose");

const studyPlanFeedbackSchema = new mongoose.Schema(
    {
        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudentProfile",
            required: true
        },

        studyPlan: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudyPlan",
            required: function () { return this.context !== "general"; },
            default: null
        },

        author: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true
        },

        authorRole: {
            type: String,
            enum: ["student", "advisor", "admin"],
            required: true
        },

        content: {
            type: String,
            trim: true,
            minlength: 2,
            maxlength: 3000,
            required: true
        },

        feedbackType: {
            type: String,
            enum: [
                "request",
                "feedback",
                "recommendation",
                "reply"
            ],
            required: true
        },

        parentFeedback: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudyPlanFeedback",
            default: null
        },

        context: { type: String, enum: ["plan", "general"], default: "plan", required: true },
        topic: { type: String, enum: ["general", "academic", "attendance", "registration", "other"], default: "general" },

        status: {
            type: String,
            enum: ["active", "archived"],
            default: "active"
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

studyPlanFeedbackSchema.index({
    student: 1,
    studyPlan: 1,
    createdAt: -1
});

studyPlanFeedbackSchema.index({
    parentFeedback: 1,
    createdAt: 1
});

studyPlanFeedbackSchema.index({
    author: 1,
    createdAt: -1
});
studyPlanFeedbackSchema.index({ student: 1, context: 1, createdAt: 1 });

module.exports = mongoose.model(
    "StudyPlanFeedback",
    studyPlanFeedbackSchema
);
