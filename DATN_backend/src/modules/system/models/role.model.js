const mongoose = require("mongoose");

const roleSchema = new mongoose.Schema(
    {
        // Giu trung voi User.role de khong can migrate tai khoan hien tai.
        code: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            lowercase: true,
            enum: ["admin", "advisor", "instructor", "student"]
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

        permissions: [
            {
                type: mongoose.Schema.Types.ObjectId,
                ref: "Permission"
            }
        ],

        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active"
        },

        isSystemRole: {
            type: Boolean,
            default: true
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

module.exports = mongoose.model("Role", roleSchema);
