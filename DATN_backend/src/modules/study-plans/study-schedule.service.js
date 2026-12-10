
const mongoose = require("mongoose");

const StudyPlan = require("./models/study-plan.model");

const ScheduleEvent = require("./models/schedule-event.model");
const Enrollment = require("../attendance/models/course-enrollment.model");
const Course = require("../attendance/models/course-class.model");
const Session = require("../attendance/models/course-session.model");
const Exam = require("../academic/exam-schedule/exam-schedule.model");

// =====================================================
// 1. HÀM HỖ TRỢ
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, name) => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${name} không hợp lệ`);
    }
};

// Kiểm tra kế hoạch thuộc sinh viên

const getPlan = async (
    studentId,
    studyPlanId
) => {

    validateId(studentId, "Student ID");
    validateId(studyPlanId, "Study Plan ID");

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

// Kiểm tra kế hoạch còn được phép chỉnh sửa

const ensureEditable = (plan) => {

    if (
        ["completed", "cancelled"]
            .includes(plan.status)
    ) {
        throw createError(
            "Không thể chỉnh sửa lịch của kế hoạch đã kết thúc"
        );
    }

};

// Kiểm tra thời gian

const validateTime = (startTime, endTime) => {

    const start = new Date(startTime);
    const end = new Date(endTime);

    if (
        Number.isNaN(start.getTime()) ||
        Number.isNaN(end.getTime())
    ) {
        throw createError(
            "Thời gian không hợp lệ"
        );
    }

    if (end <= start) {
        throw createError(
            "Thời gian kết thúc phải sau thời gian bắt đầu"
        );
    }

    return { start, end };
};

// =====================================================
// 2. KIỂM TRA TRÙNG LỊCH
// =====================================================

const checkConflict = async (
    studentId,
    startTime,
    endTime,
    excludeEventId = null
) => {

    const { start, end } = validateTime(
        startTime,
        endTime
    );

    const query = {

        student: studentId,

        status: "scheduled",

        startTime: {
            $lt: end
        },

        endTime: {
            $gt: start
        }

    };

    if (excludeEventId) {

        query._id = {
            $ne: excludeEventId
        };

    }

    const conflict = await ScheduleEvent
        .findOne(query)
        .lean();

    if (conflict) {

        throw createError(
            `Thời gian bị trùng với sự kiện "${conflict.title}"`,
            409
        );

    }

    const enrolled = await Enrollment.distinct("courseClass", { student: studentId, status: "enrolled" });
    const classes = await Course.distinct("_id", { _id: { $in: enrolled }, status: { $ne: "cancelled" } });
    if (await Exam.exists({ courseClass: { $in: classes }, status: { $in: ["scheduled", "postponed"] }, startAt: { $lt: end }, endAt: { $gt: start } })) throw createError("Thời gian trùng lịch thi chính thức", 409);
    const day = d => new Date(new Date(d.getTime() + 7 * 3600000).toISOString().slice(0, 10) + "T00:00:00.000Z");
    const sessions = await Session.find({ courseClass: { $in: classes }, status: { $in: ["scheduled", "completed"] }, sessionDate: { $gte: day(start), $lte: day(end) } }).select("sessionDate startTime endTime").lean();
    for (const session of sessions) {
        if (!session.startTime || !session.endTime) throw createError("Có lịch học cùng ngày chưa xác định giờ; cần kiểm tra trước khi tạo lịch tự học", 409);
        const date = session.sessionDate.toISOString().slice(0, 10);
        const classStart = new Date(`${date}T${session.startTime}:00+07:00`), classEnd = new Date(`${date}T${session.endTime}:00+07:00`);
        if (classStart < end && classEnd > start) throw createError("Thời gian trùng lịch học chính thức", 409);
    }

};

// =====================================================
// 3. LẤY DANH SÁCH LỊCH TỰ HỌC
// =====================================================

const getSchedules = async (
    studentId,
    studyPlanId
) => {

    const plan = await getPlan(
        studentId,
        studyPlanId
    );

    return ScheduleEvent.find({

        student: studentId,

        studyPlan: plan._id,

        eventType: "self_study"

    })
        .sort({
            startTime: 1
        })
        .lean();

};

// =====================================================
// 4. TẠO LỊCH TỰ HỌC
// =====================================================

const createSchedule = async (
    studentId,
    studyPlanId,
    data
) => {

    const plan = await getPlan(
        studentId,
        studyPlanId
    );

    ensureEditable(plan);

    const { start, end } = validateTime(
        data.startTime,
        data.endTime
    );

    await checkConflict(
        studentId,
        start,
        end
    );

    return ScheduleEvent.create({

        student: studentId,

        studyPlan: plan._id,

        plannedCourse: null,

        title: data.title,

        eventType: "self_study",

        startTime: start,

        endTime: end,

        location: data.location || "",

        note: data.note || "",

        status: "scheduled"

    });

};

// =====================================================
// 5. LẤY CHI TIẾT LỊCH TỰ HỌC
// =====================================================

const getScheduleDetail = async (
    studentId,
    studyPlanId,
    eventId
) => {

    validateId(eventId, "Event ID");

    const event = await ScheduleEvent.findOne({

        _id: eventId,

        student: studentId,

        studyPlan: studyPlanId,

        eventType: "self_study"

    });

    if (!event) {

        throw createError(
            "Không tìm thấy lịch tự học",
            404
        );

    }

    return event;

};

// =====================================================
// 6. CẬP NHẬT LỊCH TỰ HỌC
// =====================================================

const updateSchedule = async (
    studentId,
    studyPlanId,
    eventId,
    data
) => {

    const plan = await getPlan(
        studentId,
        studyPlanId
    );

    ensureEditable(plan);

    const event = await getScheduleDetail(
        studentId,
        studyPlanId,
        eventId
    );

    const startTime =
        data.startTime ?? event.startTime;

    const endTime =
        data.endTime ?? event.endTime;

    const status =
        data.status ?? event.status;

    const { start, end } = validateTime(
        startTime,
        endTime
    );

    if (status === "scheduled") {

        await checkConflict(
            studentId,
            start,
            end,
            eventId
        );

    }

    const allowedFields = [

        "title",

        "location",

        "note",

        "status"

    ];

    for (const field of allowedFields) {

        if (data[field] !== undefined) {

            event[field] = data[field];

        }

    }

    event.startTime = start;

    event.endTime = end;

    await event.save();

    return event;

};

// =====================================================
// 7. XÓA LỊCH TỰ HỌC
// =====================================================

const deleteSchedule = async (
    studentId,
    studyPlanId,
    eventId
) => {

    const plan = await getPlan(
        studentId,
        studyPlanId
    );

    ensureEditable(plan);

    const event = await getScheduleDetail(
        studentId,
        studyPlanId,
        eventId
    );

    await event.deleteOne();

    return {

        message: "Xóa lịch tự học thành công"

    };

};

// =====================================================
// 8. THỐNG KÊ LỊCH TỰ HỌC
// =====================================================

const getScheduleSummary = async (
    studentId,
    studyPlanId
) => {

    const schedules = await getSchedules(
        studentId,
        studyPlanId
    );

    const scheduled = schedules.filter(
        item => item.status === "scheduled"
    );

    const completed = schedules.filter(
        item => item.status === "completed"
    );

    const cancelled = schedules.filter(
        item => item.status === "cancelled"
    );

    const activeSchedules = schedules.filter(
        item => item.status !== "cancelled"
    );

    const upcoming = scheduled.filter(
        item => new Date(item.startTime) >= new Date()
    );

    const totalMinutes = activeSchedules.reduce(
        (sum, item) => {

            const duration =
                new Date(item.endTime).getTime() -
                new Date(item.startTime).getTime();

            return sum + Math.max(
                0,
                duration / 60000
            );

        },
        0
    );

    const completedMinutes = completed.reduce(
        (sum, item) => {

            const duration =
                new Date(item.endTime).getTime() -
                new Date(item.startTime).getTime();

            return sum + Math.max(
                0,
                duration / 60000
            );

        },
        0
    );

    const completionRate =
        activeSchedules.length > 0

            ? Math.round(
                completed.length /
                activeSchedules.length * 100
            )

            : 0;

    return {

        total: schedules.length,

        scheduled: scheduled.length,

        completed: completed.length,

        cancelled: cancelled.length,

        upcoming: upcoming.length,

        totalMinutes,

        completedMinutes,

        totalHours: Number(
            (totalMinutes / 60).toFixed(2)
        ),

        completedHours: Number(
            (completedMinutes / 60).toFixed(2)
        ),

        completionRate

    };

};

// =====================================================
// EXPORT
// =====================================================

module.exports = {

    getSchedules,

    getScheduleDetail,

    createSchedule,

    updateSchedule,

    deleteSchedule,

    getScheduleSummary

};
