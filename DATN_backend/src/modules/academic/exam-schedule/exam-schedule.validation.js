
const Joi = require("joi");

// Kiểm tra MongoDB ObjectId
const objectId = Joi.string()
    .hex()
    .length(24);

// Kiểm tra thời gian bắt đầu và kết thúc
const validateExamTime = (value, helpers) => {
    if (
        new Date(value.endAt).getTime() <=
        new Date(value.startAt).getTime()
    ) {
        return helpers.error("any.custom", {
            message: "Thời gian kết thúc phải sau thời gian bắt đầu"
        });
    }

    return value;
};

// 1. Validation tạo lịch thi
const createExamScheduleSchema = Joi.object({
    courseClass: objectId.required(),

    startAt: Joi.date().iso().required(),

    endAt: Joi.date().iso().greater(
        Joi.ref("startAt")
    ).required(),

    room: Joi.string().trim().max(100).required(),

    location: Joi.string().trim().max(200).allow("")
        .default(""),

    examType: Joi.string().valid(
        "midterm",
        "final",
        "retake"
    ).required(),

    status: Joi.string().valid(
        "scheduled",
        "postponed",
        "cancelled",
        "completed"
    ).default("scheduled"),

    note: Joi.string().trim().max(1000).allow("")
        .default("")
});

// 2. Validation cập nhật lịch thi
const updateExamScheduleSchema = Joi.object({
    startAt: Joi.date().iso(),

    endAt: Joi.date().iso(),

    room: Joi.string().trim().max(100),

    location: Joi.string().trim().max(200).allow(""),

    examType: Joi.string().valid(
        "midterm",
        "final",
        "retake"
    ),

    status: Joi.string().valid(
        "scheduled",
        "postponed",
        "cancelled",
        "completed"
    ),

    note: Joi.string().trim().max(1000).allow("")
}).min(1);

// 3. Validation ID lịch thi
const examScheduleIdParamsSchema = Joi.object({
    examScheduleId: objectId.required()
});

// 4. Validation lọc danh sách lịch thi
const examScheduleQuerySchema = Joi.object({
    courseClass: objectId,

    status: Joi.string().valid(
        "scheduled",
        "postponed",
        "cancelled",
        "completed"
    ),

    examType: Joi.string().valid(
        "midterm",
        "final",
        "retake"
    ),

    page: Joi.number().integer().min(1).default(1),

    limit: Joi.number().integer().min(1).max(100)
        .default(20)
});

module.exports = {
    createExamScheduleSchema,
    updateExamScheduleSchema,
    examScheduleIdParamsSchema,
    examScheduleQuerySchema
};
