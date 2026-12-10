
const mongoose = require("mongoose");

// =====================================================
// 1. SCHEMA DIEM THANH PHAN
// =====================================================

const componentScoreSchema = new mongoose.Schema(
    {
        // Ma dau diem
        code: {
            type: String,
            required: true,
            trim: true,
            lowercase: true,
            match: /^[a-z][a-z0-9_]*$/
        },

        // Ten dau diem tai thoi diem nhap
        name: {
            type: String,
            required: true,
            trim: true,
            maxlength: 100
        },

        // Diem thanh phan he 10
        // null nghia la chua nhap diem
        score: {
            type: Number,
            min: 0,
            max: 10,
            default: null
        },

        // Trong so tai thoi diem ghi nhan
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

        // Thu tu hien thi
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
// 2. SCHEMA KET QUA HOC TAP
// =====================================================

const academicRecordSchema = new mongoose.Schema(
    {
        // Sinh vien
        student: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudentProfile",
            required: true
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

        // Lop hoc phan
        // null de tuong thich du lieu diem cu
        courseClass: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "CourseClass",
            default: null
        },

        // So lan hoc
        attemptNumber: {
            type: Number,
            required: true,
            min: 1,
            default: 1,
            validate: {
                validator: Number.isInteger,
                message: "So lan hoc phai la so nguyen"
            }
        },

        // =============================================
        // DIEM THANH PHAN
        // =============================================

        componentScores: {
            type: [componentScoreSchema],
            default: []
        },

        // Diem tong ket he 10
        finalScore10: {
            type: Number,
            min: 0,
            max: 10,
            default: null
        },

        // Diem quy doi he 4
        gradePoint4: {
            type: Number,
            min: 0,
            max: 4,
            default: null
        },

        // Diem chu
        gradeLetter: {
            type: String,
            enum: [
                "A",
                "B+",
                "B",
                "C+",
                "C",
                "D+",
                "D",
                "F"
            ],
            default: null
        },

        // So tin chi tai thoi diem ghi nhan
        creditsSnapshot: {
            type: Number,
            required: true,
            min: 0
        },

        // Co tinh vao GPA khong
        includedInGPA: {
            type: Boolean,
            default: true
        },

        // Trang thai ket qua
        status: {
            type: String,
            enum: [
                "pending",
                "confirmed",
                "rejected",
                "cancelled"
            ],
            default: "pending"
        },

        // Nguoi nhap diem
        recordedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Thoi diem nhap diem gan nhat
        recordedAt: {
            type: Date,
            default: null
        },

        // Nguoi xac nhan diem
        confirmedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Thoi diem xac nhan
        confirmedAt: {
            type: Date,
            default: null
        },

        // Ly do tu choi xac nhan diem
        rejectionReason: {
            type: String,
            trim: true,
            default: "",
            maxlength: 1000
        },

        // Trang thai dat hoac truot
        isPassed: {
            type: Boolean,
            default: null
        },

        // Ghi chu
        note: {
            type: String,
            trim: true,
            default: "",
            maxlength: 1000
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

// =====================================================
// 3. INDEX
// =====================================================

// Khong trung lan hoc cua sinh vien va mon hoc
academicRecordSchema.index(
    {
        student: 1,
        subject: 1,
        attemptNumber: 1
    },
    {
        unique: true
    }
);

// Tim ket qua theo sinh vien va hoc ky
academicRecordSchema.index({
    student: 1,
    semester: 1
});

// Tim lich su hoc lai
academicRecordSchema.index({
    student: 1,
    subject: 1,
    status: 1
});

// Moi sinh vien chi co mot ket qua trong mot lop hoc phan
// Khong ap dung cho du lieu cu courseClass = null
academicRecordSchema.index(
    {
        courseClass: 1,
        student: 1
    },
    {
        unique: true,
        partialFilterExpression: {
            courseClass: {
                $type: "objectId"
            }
        }
    }
);

// Tim ket qua cho xac nhan theo lop
academicRecordSchema.index({
    courseClass: 1,
    status: 1
});

// =====================================================
// 4. KIEM TRA DIEM THANH PHAN
// =====================================================

academicRecordSchema.pre("validate", function () {

    const components = this.componentScores || [];

    // Giu tuong thich ket qua hoc tap cu
    if (components.length === 0) {

        // Ban ghi gan lop hoc phan phai co dau diem
        if (this.courseClass) {

            this.invalidate(
                "componentScores",
                "Ket qua lop hoc phan phai co diem thanh phan"
            );
        }

        return;
    }

    // Diem thanh phan phai thuoc mot lop hoc phan
    if (!this.courseClass) {

        this.invalidate(
            "courseClass",
            "Phai xac dinh lop hoc phan khi nhap diem thanh phan"
        );
    }

    // Khong duoc trung ma dau diem
    const codes = components.map(
        item => item.code
    );

    if (new Set(codes).size !== codes.length) {

        this.invalidate(
            "componentScores",
            "Ma diem thanh phan khong duoc trung"
        );
    }

    // Tong trong so bang 100%
    const totalWeight = components.reduce(
        (total, item) =>
            total + Number(item.weight || 0),
        0
    );

    if (totalWeight !== 100) {

        this.invalidate(
            "componentScores",
            "Tong trong so diem thanh phan phai bang 100%"
        );
    }

    // Kiem tra thu tu hien thi
    const orders = components.map(
        item => item.displayOrder
    );

    if (new Set(orders).size !== orders.length) {

        this.invalidate(
            "componentScores",
            "Thu tu hien thi dau diem khong duoc trung"
        );
    }

    // Kiem tra da nhap du diem chua
    const allScoresEntered = components.every(
        item =>
            typeof item.score === "number" &&
            Number.isFinite(item.score) &&
            item.score >= 0 &&
            item.score <= 10
    );

    // Chua nhap du diem thi chua tinh diem tong ket
    if (!allScoresEntered) {

        if (
            this.finalScore10 !== null ||
            this.gradePoint4 !== null ||
            this.gradeLetter !== null ||
            this.isPassed !== null
        ) {

            this.invalidate(
                "componentScores",
                "Chua nhap du diem thanh phan"
            );
        }

        if (this.status === "confirmed") {

            this.invalidate(
                "componentScores",
                "Khong the xac nhan khi chua nhap du diem"
            );
        }

        return;
    }

    // Kiem tra diem tong ket neu da duoc tinh
    if (this.finalScore10 !== null) {

        const expectedScore = Math.round(
            components.reduce(
                (total, item) =>
                    total + item.score * item.weight,
                0
            )
        ) / 100;

        if (
            Math.abs(
                this.finalScore10 - expectedScore
            ) > 0.000001
        ) {

            this.invalidate(
                "finalScore10",
                "Diem tong ket khong khop diem thanh phan"
            );
        }
    }
});

// =====================================================
// 5. KIEM TRA KET QUA DA XAC NHAN
// =====================================================

academicRecordSchema.pre("validate", function () {

    if (this.status !== "confirmed") {
        return;
    }

    if (
        this.finalScore10 === null ||
        this.finalScore10 === undefined
    ) {

        this.invalidate(
            "finalScore10",
            "Ket qua xac nhan phai co diem he 10"
        );
    }

    if (
        this.gradePoint4 === null ||
        this.gradePoint4 === undefined
    ) {

        this.invalidate(
            "gradePoint4",
            "Ket qua xac nhan phai co diem he 4"
        );
    }

    if (
        this.isPassed === null ||
        this.isPassed === undefined
    ) {

        this.invalidate(
            "isPassed",
            "Ket qua xac nhan phai xac dinh dat hoac truot"
        );
    }

    // Chi bat buoc doi voi du lieu theo lop hoc phan
    if (this.courseClass) {

        if (!this.recordedBy) {

            this.invalidate(
                "recordedBy",
                "Phai xac dinh nguoi nhap diem"
            );
        }

        if (!this.confirmedBy) {

            this.invalidate(
                "confirmedBy",
                "Phai xac dinh nguoi xac nhan diem"
            );
        }

        if (!this.gradeLetter) {

            this.invalidate(
                "gradeLetter",
                "Ket qua xac nhan phai co diem chu"
            );
        }
    }

    if (!this.confirmedAt) {
        this.confirmedAt = new Date();
    }
});

// =====================================================
// 6. EXPORT MODEL
// =====================================================

const AcademicRecord = mongoose.model(
    "AcademicRecord",
    academicRecordSchema
);

module.exports = AcademicRecord;
