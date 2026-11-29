const mongoose = require("mongoose");

const permissionSchema = new mongoose.Schema(
    {
        // Ma quyen duy nhat, vi du: academic:write
        code: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true
        },

        name: {
            type: String,
            required: true,
            trim: true
        },

        description: {
            type: String,
            trim: true,
            default: ""
        },

        module: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },

        action: {
            type: String,
            required: true,
            trim: true,
            lowercase: true
        },

        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active"
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

permissionSchema.index({ module: 1, action: 1 }, { unique: true });

module.exports = mongoose.model("Permission", permissionSchema);
