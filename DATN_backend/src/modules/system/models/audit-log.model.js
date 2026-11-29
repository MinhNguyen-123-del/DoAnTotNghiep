const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
    {
        // Nguoi thuc hien. Co the null voi tac vu he thong.
        actor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        actorRole: {
            type: String,
            enum: ["admin", "advisor", "instructor", "student", "system"],
            default: "system"
        },

        // Vi du: academic_record:create, attendance:update
        action: {
            type: String,
            required: true,
            trim: true
        },

        resource: {
            type: String,
            required: true,
            trim: true
        },

        resourceId: {
            type: mongoose.Schema.Types.ObjectId,
            default: null
        },

        targetStudent: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudentProfile",
            default: null
        },

        outcome: {
            type: String,
            enum: ["success", "failure"],
            default: "success"
        },

        metadata: {
            type: mongoose.Schema.Types.Mixed,
            default: {}
        },

        ipAddress: {
            type: String,
            trim: true,
            default: ""
        },

        userAgent: {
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

auditLogSchema.index({ actor: 1, createdAt: -1 });
auditLogSchema.index({ resource: 1, resourceId: 1, createdAt: -1 });
auditLogSchema.index({ targetStudent: 1, createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditLogSchema);
