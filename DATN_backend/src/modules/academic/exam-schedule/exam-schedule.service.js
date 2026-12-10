
const mongoose = require("mongoose");

const ExamSchedule = require("./exam-schedule.model");
const CourseClass = require("../../attendance/models/course-class.model");
const CourseEnrollment = require("../../attendance/models/course-enrollment.model");


const notificationService = require("../../notifications/notification.service");

// Hàm tạo lỗi
const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

// Kiểm tra ObjectId
const validateObjectId = (id) => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError("ID không hợp lệ", 400);
    }
};

// Lấy danh sách User ID của sinh viên đang đăng ký
const getEnrolledUserIds = async (courseClassId) => {
    const enrollments = await CourseEnrollment.find({
        courseClass: courseClassId,
        status: "enrolled"
    })
        .populate("student", "user")
        .lean();

    const userIds = new Set();

    for (const enrollment of enrollments) {
        const userId = enrollment.student?.user;

        if (userId) {
            userIds.add(userId.toString());
        }
    }

    return [...userIds];
};

// Gửi thông báo lịch thi cho sinh viên
const notifyExamSchedule = async (
    examSchedule,
    action = "created"
) => {
    const userIds = await getEnrolledUserIds(
        examSchedule.courseClass
    );

    const courseClass = await CourseClass.findById(
        examSchedule.courseClass
    ).populate("subject", "subjectCode subjectName");

    if (!courseClass) {
        throw createError("Không tìm thấy lớp học phần", 404);
    }

    const subjectName =
        courseClass.subject?.subjectName || courseClass.name;

    const startTime = new Date(
        examSchedule.startAt
    ).toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh"
    });

    let title;
    let message;

    if (action === "created") {
        title = "Thông báo lịch thi mới";
        message = `Môn ${subjectName} có lịch thi vào ${startTime}, phòng ${examSchedule.room}.`;
    } else if (action === "cancelled") {
        title = "Thông báo hủy lịch thi";
        message = `Lịch thi môn ${subjectName} vào ${startTime} đã bị hủy.`;
    } else {
        title = "Thông báo thay đổi lịch thi";
        message = `Lịch thi môn ${subjectName} đã được cập nhật. Thời gian: ${startTime}, phòng ${examSchedule.room}.`;
    }

    const results = await Promise.allSettled(
        userIds.map((recipient) =>
            notificationService.createNotification({
                recipient,
                title,
                message,
                type: "exam_schedule",
                source: "academic",
                referenceId: examSchedule._id,
                actionUrl: "#Học kỳ & lịch học",
                deduplicationKey: `exam:${examSchedule._id}:${action}:${new Date(examSchedule.updatedAt || examSchedule.createdAt).getTime()}:${recipient}`
            })
        )
    );

    return {
        totalRecipients: userIds.length,
        sent: results.filter(
            (result) =>
                result.status === "fulfilled" &&
                result.value?.skipped === false
        ).length,
        skipped: results.filter(
            (result) =>
                result.status === "fulfilled" &&
                result.value?.skipped === true
        ).length,
        failed: results.filter(
            (result) => result.status === "rejected"
        ).length
    };
};

// 1. Tạo lịch thi
const createExamSchedule = async (data) => {
    validateObjectId(data.courseClass);

    const courseClass = await CourseClass.findById(
        data.courseClass
    );

    if (!courseClass) {
        throw createError("Không tìm thấy lớp học phần", 404);
    }

    if (courseClass.status === "cancelled") {
        throw createError(
            "Không thể tạo lịch thi cho lớp học phần đã hủy",
            400
        );
    }

    const examSchedule = await ExamSchedule.create(data);

    const notification = await notifyExamSchedule(
        examSchedule,
        "created"
    );

    return {
        examSchedule,
        notification
    };
};

// 2. Lấy danh sách lịch thi
const getExamSchedules = async (query = {}) => {
    const page = Number(query.page) || 1;
    const limit = Number(query.limit) || 20;

    const filter = {};

    if (query.courseClass) {
        filter.courseClass = query.courseClass;
    }

    if (query.status) {
        filter.status = query.status;
    }

    if (query.examType) {
        filter.examType = query.examType;
    }

    const [data, total] = await Promise.all([
        ExamSchedule.find(filter)
            .populate({
                path: "courseClass",
                populate: [
                    {
                        path: "subject",
                        select: "subjectCode subjectName"
                    },
                    {
                        path: "semester",
                        select: "semesterCode semesterName"
                    }
                ]
            })
            .sort({ startAt: 1 })
            .skip((page - 1) * limit)
            .limit(limit)
            .lean(),

        ExamSchedule.countDocuments(filter)
    ]);

    return {
        data,
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit)
    };
};

// 3. Lấy chi tiết lịch thi
const getExamScheduleById = async (examScheduleId) => {
    validateObjectId(examScheduleId);

    const examSchedule = await ExamSchedule.findById(
        examScheduleId
    ).populate({
        path: "courseClass",
        populate: ["subject", "semester"]
    });

    if (!examSchedule) {
        throw createError("Không tìm thấy lịch thi", 404);
    }

    return examSchedule;
};

// 4. Cập nhật lịch thi
const updateExamSchedule = async (
    examScheduleId,
    data
) => {
    validateObjectId(examScheduleId);

    const examSchedule = await ExamSchedule.findById(
        examScheduleId
    );

    if (!examSchedule) {
        throw createError("Không tìm thấy lịch thi", 404);
    }

    const startAt = data.startAt
        ? new Date(data.startAt)
        : examSchedule.startAt;

    const endAt = data.endAt
        ? new Date(data.endAt)
        : examSchedule.endAt;

    if (endAt <= startAt) {
        throw createError(
            "Thời gian kết thúc phải sau thời gian bắt đầu",
            400
        );
    }

    Object.assign(examSchedule, data);

    await examSchedule.save();

    const notification = await notifyExamSchedule(
        examSchedule,
        examSchedule.status === "cancelled"
            ? "cancelled"
            : "updated"
    );

    return {
        examSchedule,
        notification
    };
};

module.exports = {
    createExamSchedule,
    getExamSchedules,
    getExamScheduleById,
    updateExamSchedule
};
