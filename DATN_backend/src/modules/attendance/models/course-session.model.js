const mongoose = require("mongoose");

const courseSessionSchema = new mongoose.Schema(
    {
        courseClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CourseClass",
            required: true
        },
classroom: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Classroom",
    default: null
},
shift: {
    type: Number,
    enum: [1, 2, 3, 4],
    default: null
},
       sessionNumber: {
        type: Number,
        required: true,
        min: 1,
        validate: {
        validator: Number.isInteger,
        message: "So thu tu buoi hoc phai la so nguyen"
    }
},

        sessionDate: {
            type: Date,
            required: true
        },

        // Gio hoc theo dinh dang 24 gio HH:mm; null cho du lieu cu.
        startTime: {
            type: String,
            default: null,
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },

        endTime: {
            type: String,
            default: null,
            match: /^([01]\d|2[0-3]):[0-5]\d$/
        },

        status: {
            type: String,
            enum: ["scheduled", "completed", "cancelled"],
            default: "scheduled"
        },

        // Trang thai dong bo canh bao sau khi luu diem danh
      
        attendanceSyncStatus: {
            type: String,
            enum: [
                "pending",
                "processing",
                "synced",
                "failed",
                "not_required"
            ],
            default: "not_required"
        },

        attendanceSyncStartedAt: {
            type: Date,
            default: null
        },


        attendanceSyncedAt: {
            type: Date,
            default: null
        },

        attendanceSyncError: {
            type: String,
            trim: true,
            default: ""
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

courseSessionSchema.index(
    { courseClass: 1, sessionNumber: 1 },
    { unique: true }
);
courseSessionSchema.index({
    attendanceSyncStatus: 1,
    updatedAt: 1
});
module.exports = mongoose.model("CourseSession", courseSessionSchema);
