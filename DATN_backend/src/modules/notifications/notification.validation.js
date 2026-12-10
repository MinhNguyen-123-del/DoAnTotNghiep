
const Joi = require("joi");

const objectId = Joi.string().hex().length(24);

const createNotificationSchema = Joi.object({
  recipient: objectId.required(),
  title: Joi.string().trim().max(200).required(),
  message: Joi.string().trim().max(2000).required(),
  type: Joi.string()
    .valid(
      "exam_schedule",
      "deadline_reminder",
      "credit_warning",
      "regulation_update",
      "system"
    )
    .default("system"),
  source: Joi.string()
    .valid("academic", "study_plan", "knowledge", "system")
    .default("system"),
  referenceId: objectId.allow(null).optional(),
  actionUrl: Joi.string().trim().max(500).allow("").default(""),
});

const updatePreferenceSchema = Joi.object({
  examSchedule: Joi.boolean(),
  deadlineReminder: Joi.boolean(),
  creditWarning: Joi.boolean(),
  regulationUpdate: Joi.boolean(),
  systemNotification: Joi.boolean(),
}).min(1);

const createFeedbackSchema = Joi.object({
  conversationId: objectId.allow(null),
  messageId: objectId.allow(null),
  feedbackType: Joi.string()
    .valid("helpful", "not_helpful")
    .required(),
  rating: Joi.number().integer().min(1).max(5).allow(null),
  comment: Joi.string().trim().max(2000).allow(""),
});

const updateFeedbackStatusSchema = Joi.object({
  status: Joi.string()
    .valid("pending", "reviewed", "resolved")
    .required(),
});

const notificationIdParamsSchema = Joi.object({
  notificationId: objectId.required(),
});

const feedbackIdParamsSchema = Joi.object({
  feedbackId: objectId.required(),
});

const notificationQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).default(1),
  limit: Joi.number().integer().min(1).max(100).default(20),
  isRead: Joi.boolean(),
  type: Joi.string().valid("exam_schedule", "deadline_reminder", "credit_warning", "regulation_update", "system"),
});

module.exports = {
  createNotificationSchema,
  updatePreferenceSchema,
  createFeedbackSchema,
  updateFeedbackStatusSchema,
  notificationIdParamsSchema,
  feedbackIdParamsSchema,
  notificationQuerySchema,
};
