
const mongoose = require("mongoose");

// =====================================================
// 1. CAU HINH DAU DIEM THANH PHAN
// =====================================================

const gradingComponentSchema = new mongoose.Schema(
    {
        // Ma dau diem
        code: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
            match: /^[a-z][a-z0-9_]*$/
        },

        // Ten dau diem
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        // Trong so tinh theo phan tram
        weight: {
            type: Number,
            required: true,
            min: 1,
            max: 100,
            validate: {
                validator: Number.isInteger,
                message: "Trong so phai la so nguyen"
            }
        },

        // Thu tu hien thi tren giao dien
        displayOrder: {
            type: Number,
            min: 1,
            default: 1,
            validate: {
                validator: Number.isInteger,
                message: "Thu tu hien thi phai la so nguyen"
            }
        }
    },
    {
        _id: false
    }
);

// =====================================================
// 2. CAU HINH DIEM MAC DINH
// =====================================================

const getDefaultGradingComponents = () => [
    {
        code: "attendance",
        name: "Chuyên cần",
        weight: 10,
        displayOrder: 1
    },
    {
        code: "midterm",
        name: "Giữa kỳ",
        weight: 30,
        displayOrder: 2
    },
    {
        code: "final",
        name: "Cuối kỳ",
        weight: 60,
        displayOrder: 3
    }
];

// =====================================================
// 3. MODEL LOP HOC PHAN
// =====================================================

const courseClassSchema = new mongoose.Schema(
    {
        // Ma lop hoc phan
        classCode: {
            type: String,
            required: true,
            unique: true,
            trim: true,
            uppercase: true
        },

        // Ten lop hoc phan
        name: {
            type: String,
            required: true,
            trim: true
        },

        // Mon hoc
        subject: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            required: true
        },

        // Hoc ky
        semester: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Semester",
            required: true
        },
        cohortSemester: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CohortSemester",
            default: null
        },

        // Lop hanh chinh
        administrativeClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AdministrativeClass",
            default: null
        },

        // Giang vien phu trach
        instructor: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Co yeu cau diem danh khong
        attendanceRequired: {
            type: Boolean,
            default: true
        },

        // Tong so buoi hoc
        totalSessions: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message:
                    "Tong so buoi hoc phai la so nguyen"
            }
        },

        // So buoi nghi toi da
        maxAllowedAbsences: {
            type: Number,
            required: true,
            min: 0,
            validate: {
                validator: Number.isInteger,
                message:
                    "So buoi nghi toi da phai la so nguyen"
            }
        },

        // =============================================
        // CAU HINH DIEM THANH PHAN
        // =============================================

        gradingComponents: {
            type: [gradingComponentSchema],
            default: []
        },

        // Trang thai lop hoc phan
        status: {
            type: String,
            enum: [
                "planned",
                "ongoing",
                "completed",
                "cancelled"
            ],
            default: "planned"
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

// =====================================================
// 4. KIEM TRA CAU HINH DIEM
// =====================================================

courseClassSchema.pre("validate", function () {

    const components = this.gradingComponents || [];

    // Cho phep lop cu chua co cau hinh diem.
    // Service nhap diem se yeu cau cau hinh truoc.
    if (components.length === 0) {
        return;
    }

    // Kiem tra trung ma dau diem
    const codes = components.map(
        item => item.code
    );

    if (new Set(codes).size !== codes.length) {

        this.invalidate(
            "gradingComponents",
            "Ma dau diem thanh phan khong duoc trung"
        );
    }

    // Tong trong so phai bang 100%
    const totalWeight = components.reduce(
        (total, item) =>
            total + Number(item.weight || 0),
        0
    );

    if (totalWeight !== 100) {

        this.invalidate(
            "gradingComponents",
            "Tong trong so cac dau diem phai bang 100%"
        );
    }

    // Kiem tra trung thu tu hien thi
    const orders = components.map(
        item => item.displayOrder
    );

    if (new Set(orders).size !== orders.length) {

        this.invalidate(
            "gradingComponents",
            "Thu tu hien thi dau diem khong duoc trung"
        );
    }
});

// =====================================================
// 5. KIEM TRA CAU HINH CHUYEN CAN
// =====================================================

courseClassSchema.pre("validate", function () {

    if (
        this.attendanceRequired &&
        this.totalSessions < 1
    ) {

        this.invalidate(
            "totalSessions",
            "Lop yeu cau diem danh phai co it nhat mot buoi hoc"
        );
    }

    if (
        this.maxAllowedAbsences >
        this.totalSessions
    ) {

        this.invalidate(
            "maxAllowedAbsences",
            "So buoi nghi toi da khong duoc vuot qua tong so buoi"
        );
    }
});

// =====================================================
// 6. HAM LAY CAU HINH DIEM MAC DINH
// =====================================================

courseClassSchema.statics.getDefaultGradingComponents =
    getDefaultGradingComponents;

// =====================================================
// 7. INDEX
// =====================================================

courseClassSchema.index({
    semester: 1,
    instructor: 1
});

courseClassSchema.index({
    subject: 1,
    semester: 1
});

courseClassSchema.index({
    administrativeClass: 1,
    semester: 1
});

courseClassSchema.index({
    instructor: 1,
    status: 1
});

// =====================================================
// 8. EXPORT MODEL
// =====================================================

module.exports = mongoose.model(
    "CourseClass",
    courseClassSchema
);
