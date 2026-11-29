const scheduleService = require("./course-schedule.service");

// =====================================================
// 1. TAO LICH HOC
// POST /api/course-schedules/classes/:courseClassId
// =====================================================

const createSchedule = async (req, res, next) => {
    try {
        const result = await scheduleService.createSchedule(
            req.params.courseClassId,
            req.body,
            {
                userId: req.user._id || req.user.id,
                role: req.user.role
            }
        );

        return res.status(201).json({
            success: true,
            message: "Tao lich hoc thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 2. LAY DANH SACH LICH HOC CUA LOP
// GET /api/course-schedules/classes/:courseClassId
// =====================================================

const getSchedules = async (req, res, next) => {
    try {
        const result = await scheduleService.getSchedules(
            req.params.courseClassId,
            {
                userId: req.user._id || req.user.id,
                role: req.user.role
            }
        );

        return res.status(200).json({
            success: true,
            total: result.length,
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 3. CAP NHAT LICH HOC
// PATCH /api/course-schedules/sessions/:courseSessionId
// =====================================================

const updateSchedule = async (req, res, next) => {
    try {
        const result = await scheduleService.updateSchedule(
            req.params.courseSessionId,
            req.body,
            {
                userId: req.user._id || req.user.id,
                role: req.user.role
            }
        );

        return res.status(200).json({
            success: true,
            message: "Cap nhat lich hoc thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 4. HUY BUOI HOC
// PATCH /api/course-schedules/sessions/:courseSessionId/cancel
// =====================================================

const cancelSchedule = async (req, res, next) => {
    try {
        const result = await scheduleService.cancelSchedule(
            req.params.courseSessionId,
            {
                userId: req.user._id || req.user.id,
                role: req.user.role
            }
        );

        return res.status(200).json({
            success: true,
            message: "Huy buoi hoc thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createSchedule,
    getSchedules,
    updateSchedule,
    cancelSchedule
};