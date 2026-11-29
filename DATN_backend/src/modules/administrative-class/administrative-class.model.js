const mongoose = require("mongoose");

const administrativeClassSchema = new mongoose.Schema(
    {
        // Ma lop duy nhat: CNTT-K18-01, KT-K18-01...
        classCode: {
            type: String,
            required: true,
            unique: true,
            uppercase: true,
            trim: true
        },

        // Ten lop: CNTT1, CNTT2, KT1...
        className: {
            type: String,
            required: true,
            trim: true
        },

        // Nganh dao tao
        major: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Major",
            required: true
        },

        // Khoa tuyen sinh: K18, K19...
        cohort: {
            type: String,
            required: true,
            trim: true
        },

        // Giang vien chu nhiem
        homeroomTeacher: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Trang thai lop
        status: {
            type: String,
            enum: ["active", "inactive"],
            default: "active"
        },

        // Ghi chu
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

// Tim lop theo nganh va khoa
administrativeClassSchema.index({
    major: 1,
    cohort: 1
});

// Tim lop theo trang thai
administrativeClassSchema.index({
    status: 1
});

module.exports = mongoose.model(
    "AdministrativeClass",
    administrativeClassSchema
);