
const examScheduleService = require("./exam-schedule.service");

// Hàm xử lý lỗi tập trung
const handleError = (error, res, next) => {
    if (error.statusCode) {
        return res.status(error.statusCode).json({
            success: false,
            message: error.message
        });
    }

    next(error);
};

// 1. Admin tạo lịch thi
const createExamSchedule = async (req, res, next) => {
    try {
        const result =
            await examScheduleService.createExamSchedule(
                req.body
            );

        return res.status(201).json({
            success: true,
            message: "Tạo lịch thi thành công",
            data: result
        });
    } catch (error) {
        handleError(error, res, next);
    }
};

// 2. Lấy danh sách lịch thi
const getExamSchedules = async (req, res, next) => {
    try {
        const result =
            await examScheduleService.getExamSchedules(
                req.query
            );

        return res.status(200).json({
            success: true,
            message: "Lấy danh sách lịch thi thành công",
            ...result
        });
    } catch (error) {
        handleError(error, res, next);
    }
};

// 3. Lấy chi tiết lịch thi
const getExamScheduleById = async (req, res, next) => {
    try {
        const result =
            await examScheduleService.getExamScheduleById(
                req.params.examScheduleId
            );

        return res.status(200).json({
            success: true,
            message: "Lấy chi tiết lịch thi thành công",
            data: result
        });
    } catch (error) {
        handleError(error, res, next);
    }
};

// 4. Admin cập nhật lịch thi
const updateExamSchedule = async (req, res, next) => {
    try {
        const result =
            await examScheduleService.updateExamSchedule(
                req.params.examScheduleId,
                req.body
            );

        return res.status(200).json({
            success: true,
            message: "Cập nhật lịch thi thành công",
            data: result
        });
    } catch (error) {
        handleError(error, res, next);
    }
};

module.exports = {
    createExamSchedule,
    getExamSchedules,
    getExamScheduleById,
    updateExamSchedule
};
