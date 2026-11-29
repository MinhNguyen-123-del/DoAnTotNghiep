const mongoose = require("mongoose");

const classroomSchema = new mongoose.Schema(
    {
        roomCode: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },

        building: {
            type: String,
            required: true,
            trim: true
        },

        capacity: {
            type: Number,
            required: true,
            min: 1,
            validate: {
                validator: Number.isInteger,
                message: "Suc chua phai la so nguyen"
            }
        },

        status: {
            type: String,
            enum: [
                "available",
                "maintenance",
                "inactive"
            ],
            default: "available"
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

module.exports = mongoose.model(
    "Classroom",
    classroomSchema
);