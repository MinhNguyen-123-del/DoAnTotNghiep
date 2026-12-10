
const mongoose = require("mongoose");

const StudyPlan = require("./models/study-plan.model");

const StudyPlanFeedback = require(
    "./models/study-plan-feedback.model"
);

// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const getPlan = async (studentId, studyPlanId) => {
    if (
        !mongoose.isValidObjectId(studentId) ||
        !mongoose.isValidObjectId(studyPlanId)
    ) {
        throw createError("ID không hợp lệ");
    }

    const plan = await StudyPlan.findOne({
        _id: studyPlanId,
        student: studentId
    });

    if (!plan) {
        throw createError(
            "Không tìm thấy kế hoạch học tập",
            404
        );
    }

    return plan;
};

// =====================================================
// 2. LAY DANH SACH NHAN XET
// =====================================================

const getFeedbacks = async (
    studentId,
    studyPlanId
) => {
    await getPlan(studentId, studyPlanId);

    return StudyPlanFeedback.find({
        student: studentId,
        studyPlan: studyPlanId,
        status: "active"
    })
        .populate("author", "email role")
        .sort({ createdAt: 1 })
        .lean();
};

// =====================================================
// 3. TAO NHAN XET VA YEU CAU TU VAN
// =====================================================

const createFeedback = async (
    studentId,
    studyPlanId,
    user,
    data
) => {
    await getPlan(studentId, studyPlanId);

    if (
        !user ||
        !mongoose.isValidObjectId(user.userId)
    ) {
        throw createError(
            "Người dùng không hợp lệ",
            401
        );
    }

    const permissions = {
        student: ["request", "reply"],
        advisor: [
            "feedback",
            "recommendation",
            "reply"
        ],
        admin: [
            "feedback",
            "recommendation",
            "reply"
        ]
    };

    const allowedTypes =
        permissions[user.role] || [];

    if (!allowedTypes.includes(data.feedbackType)) {
        throw createError(
            "Bạn không có quyền thực hiện thao tác này",
            403
        );
    }

    if (
        data.feedbackType === "reply" &&
        !data.parentFeedback
    ) {
        throw createError(
            "Vui lòng chọn nội dung cần phản hồi"
        );
    }

    if (data.parentFeedback) {
        if (data.feedbackType !== "reply") {
            throw createError(
                "Chỉ nội dung phản hồi được liên kết nhận xét trước"
            );
        }

        const parent = await StudyPlanFeedback.findOne({
            _id: data.parentFeedback,
            student: studentId,
            studyPlan: studyPlanId,
            status: "active"
        });

        if (!parent) {
            throw createError(
                "Không tìm thấy nội dung cần phản hồi",
                404
            );
        }
    }

    const feedback = await StudyPlanFeedback.create({
        student: studentId,
        studyPlan: studyPlanId,
        author: user.userId,
        authorRole: user.role,
        content: data.content,
        feedbackType: data.feedbackType,
        parentFeedback: data.parentFeedback || null,
        status: "active"
    });

    return feedback.populate(
        "author",
        "email role"
    );
};

// =====================================================
// 4. THONG KE NHAN XET
// =====================================================

const getFeedbackSummary = async (
    studentId,
    studyPlanId
) => {
    const feedbacks = await getFeedbacks(
        studentId,
        studyPlanId
    );

    return {
        total: feedbacks.length,

        requests: feedbacks.filter(
            item => item.feedbackType === "request"
        ).length,

        feedbacks: feedbacks.filter(
            item => item.feedbackType === "feedback"
        ).length,

        recommendations: feedbacks.filter(
            item =>
                item.feedbackType === "recommendation"
        ).length,

        replies: feedbacks.filter(
            item => item.feedbackType === "reply"
        ).length,

        lastFeedback:
            feedbacks[feedbacks.length - 1] || null
    };
};

module.exports = {
    getFeedbacks,
    createFeedback,
    getFeedbackSummary
};
