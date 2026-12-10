
const mongoose = require("mongoose");

const plannedCourseSchema = new mongoose.Schema(
    {
        studyPlan: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "StudyPlan",
            required: true
        },

        subject: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Subject",
            required: true
        },

        creditsSnapshot: {
            type: Number,
            required: true,
            min: 0
        },

        // Hình thức đăng ký
        registrationType: {
            type: String,
            enum: [
                "retake",
                "improvement",
                "elective"
            ],
            default: null
        },

        // Kết quả học tập trước đó
        previousAcademicRecord: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "AcademicRecord",
            default: null
        },

        // Điểm trước khi học lại hoặc cải thiện
        previousGradePoint4: {
            type: Number,
            min: 0,
            max: 4,
            default: null
        },

        // Điểm sinh viên mong muốn đạt được
        targetGradePoint4: {
            type: Number,
            min: 0,
            max: 4,
            default: null
        },

        // Lý do đăng ký
        registrationReason: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: ""
        },

        // Trạng thái yêu cầu
        status: {
            type: String,
            enum: [
                "planned",
                "pending",
                "approved",
                "rejected",
                "cancelled"
            ],
            default: "planned"
        },

        // Thời điểm gửi xét duyệt
        submittedAt: {
            type: Date,
            default: null
        },

        // Người xét duyệt
        reviewedBy: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            default: null
        },

        // Thời điểm xét duyệt
        reviewedAt: {
            type: Date,
            default: null
        },

        // Nhận xét của cố vấn
        reviewerComment: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: ""
        },

        // Lý do từ chối
        rejectionReason: {
            type: String,
            trim: true,
            maxlength: 500,
            default: ""
        },

        // Ghi chú của sinh viên
        note: {
            type: String,
            trim: true,
            maxlength: 1000,
            default: ""
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

// =====================================================
// VALIDATION
// =====================================================

plannedCourseSchema.pre("validate", function () {

    if (
        this.status === "rejected" &&
        !this.rejectionReason?.trim()
    ) {
        this.invalidate(
            "rejectionReason",
            "Vui lòng cung cấp lý do từ chối"
        );
    }

    if (this.status !== "rejected") {
        this.rejectionReason = "";
    }

    // Kiểm tra dữ liệu học lại và cải thiện
    if (
        ["retake", "improvement"]
            .includes(this.registrationType)
    ) {

        if (!this.previousAcademicRecord) {
            this.invalidate(
                "previousAcademicRecord",
                "Thiếu kết quả học tập trước đó"
            );
        }

        if (this.targetGradePoint4 == null) {
            this.invalidate(
                "targetGradePoint4",
                "Vui lòng nhập điểm mục tiêu"
            );
        }

        if (!this.registrationReason?.trim()) {
            this.invalidate(
                "registrationReason",
                "Vui lòng nhập lý do đăng ký"
            );
        }

    }

});

// =====================================================
// INDEX
// =====================================================

// Mỗi học phần chỉ xuất hiện một lần trong kế hoạch
plannedCourseSchema.index(
    {
        studyPlan: 1,
        subject: 1
    },
    {
        unique: true
    }
);

plannedCourseSchema.index({
    studyPlan: 1,
    status: 1
});

plannedCourseSchema.index({
    subject: 1
});

plannedCourseSchema.index({
    status: 1,
    submittedAt: -1
});

plannedCourseSchema.index({
    registrationType: 1,
    status: 1
});

module.exports = mongoose.model(
    "PlannedCourse",
    plannedCourseSchema
);
