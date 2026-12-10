
const Joi = require("joi");

// ======================================================
// CẤU HÌNH OBJECT ID
// ======================================================

const objectIdSchema = Joi.string()
  .hex()
  .length(24)
  .required()
  .messages({
    "string.hex": "ID phải là ObjectId hợp lệ",
    "string.length": "ID phải có đúng 24 ký tự",
    "any.required": "ID không được để trống",
  });

// ======================================================
// 1. VALIDATION CHO KẾ HOẠCH HỌC TẬP
// ======================================================

// Kiểm tra ID sinh viên
const studentIdParamsSchema = Joi.object({
  studentId: objectIdSchema,
});

// Kiểm tra ID kế hoạch học tập
const studyPlanParamsSchema = Joi.object({
  studentId: objectIdSchema,
  studyPlanId: objectIdSchema,
});

// Kiểm tra dữ liệu tạo kế hoạch
const createStudyPlanSchema = Joi.object({
  semesterId: objectIdSchema,

  planName: Joi.string()
    .trim()
    .min(2)
    .max(150)
    .required()
    .messages({
      "string.empty": "Tên kế hoạch không được để trống",
      "string.min": "Tên kế hoạch phải có ít nhất 2 ký tự",
      "string.max": "Tên kế hoạch không được vượt quá 150 ký tự",
      "any.required": "Vui lòng nhập tên kế hoạch",
    }),

  description: Joi.string()
    .trim()
    .allow("")
    .max(1000)
    .optional(),
});

// Kiểm tra dữ liệu cập nhật kế hoạch
const updateStudyPlanSchema = Joi.object({
  planName: Joi.string()
    .trim()
    .min(2)
    .max(150),

  description: Joi.string()
    .trim()
    .allow("")
    .max(1000),

  status: Joi.string()
    .valid("draft", "active", "completed", "cancelled"),
})
  .min(1)
  .messages({
    "object.min": "Vui lòng cung cấp ít nhất một trường cần cập nhật",
  });

// ======================================================
// 2. VALIDATION CHO MÔN HỌC DỰ KIẾN
// ======================================================

const plannedCourseParamsSchema = Joi.object({
  studentId: objectIdSchema,
  studyPlanId: objectIdSchema,
  plannedCourseId: objectIdSchema,
});

// Kiểm tra dữ liệu thêm môn học
const addPlannedCourseSchema = Joi.object({
  subject: objectIdSchema,

  // Tín chỉ được lấy từ Subject trong Service
  // Không nhận creditsSnapshot từ phía Client

  note: Joi.string()
    .trim()
    .allow("")
    .max(1000)
    .optional(),
});
// ======================================================
// 3. VALIDATION CHO CÔNG VIỆC
// ======================================================

const taskParamsSchema = Joi.object({
  studentId: objectIdSchema,
  studyPlanId: objectIdSchema,
  taskId: objectIdSchema,
});

// Kiểm tra dữ liệu tạo công việc
const createTaskSchema = Joi.object({
  plannedCourse: Joi.string()
    .hex()
    .length(24)
    .allow(null)
    .optional(),

  title: Joi.string()
    .trim()
    .min(2)
    .max(200)
    .required(),

  description: Joi.string()
    .trim()
    .allow("")
    .max(2000)
    .optional(),

  dueDate: Joi.date()
    .iso()
    .required(),

  priority: Joi.string()
    .valid("low", "medium", "high", "urgent")
    .default("medium"),
});

// Kiểm tra dữ liệu cập nhật công việc
const updateTaskSchema = Joi.object({
  title: Joi.string()
    .trim()
    .min(2)
    .max(200),

  description: Joi.string()
    .trim()
    .allow("")
    .max(2000),

  dueDate: Joi.date().iso(),

  priority: Joi.string()
    .valid("low", "medium", "high", "urgent"),

  status: Joi.string()
    .valid("todo", "in_progress", "completed", "cancelled"),
}).min(1);

// ======================================================
// 4. VALIDATION CHO MỤC TIÊU HỌC TẬP
// ======================================================

const studyGoalParamsSchema = Joi.object({
  studentId: objectIdSchema,
  studyPlanId: objectIdSchema,
  goalId: objectIdSchema,
});

// Kiểm tra dữ liệu tạo mục tiêu
const createStudyGoalSchema = Joi.object({
  goalName: Joi.string()
    .trim()
    .min(2)
    .max(200)
    .required(),

  description: Joi.string()
    .trim()
    .allow("")
    .max(2000)
    .optional(),

  goalType: Joi.string()
    .valid("gpa", "credits", "study_hours", "personal")
    .required(),

  targetValue: Joi.number()
    .min(0)
    .when("goalType", {
      is: "gpa",
      then: Joi.number().max(4),
    })
    .required(),

  currentValue: Joi.number()
    .min(0)
    .when("goalType", {
      is: "gpa",
      then: Joi.number().max(4),
    })
    .default(0),

  startDate: Joi.date()
    .iso()
    .required(),

  endDate: Joi.date()
    .iso()
    .greater(Joi.ref("startDate"))
    .required(),
});

const updateStudyGoalSchema = Joi.object({

    goalName: Joi.string()
        .trim()
        .min(2)
        .max(200),

    description: Joi.string()
        .trim()
        .allow("")
        .max(2000),

    targetValue: Joi.number()
        .min(0),

    currentValue: Joi.number()
        .min(0),

    startDate: Joi.date().iso(),

    endDate: Joi.date().iso(),

    status: Joi.string()
        .valid(
            "active",
            "completed",
            "failed",
            "cancelled"
        )

}).min(1);
// ======================================================
// EXPORT VALIDATION
// ======================================================

// ======================================================
// VALIDATION LỊCH TỰ HỌC
// ======================================================

const scheduleParamsSchema = Joi.object({

    studentId: objectIdSchema,

    studyPlanId: objectIdSchema,

    eventId: objectIdSchema

});

const createScheduleSchema = Joi.object({

    title: Joi.string()
        .trim()
        .min(2)
        .max(200)
        .required(),

    startTime: Joi.date()
        .iso()
        .required(),

    endTime: Joi.date()
        .iso()
        .greater(Joi.ref("startTime"))
        .required(),

    location: Joi.string()
        .trim()
        .allow("")
        .max(255),

    note: Joi.string()
        .trim()
        .allow("")
        .max(1000)

});

const updateScheduleSchema = Joi.object({

    title: Joi.string()
        .trim()
        .min(2)
        .max(200),

    startTime: Joi.date()
        .iso(),

    endTime: Joi.date()
        .iso(),

    location: Joi.string()
        .trim()
        .allow("")
        .max(255),

    note: Joi.string()
        .trim()
        .allow("")
        .max(1000),

    status: Joi.string()
        .valid(
            "scheduled",
            "completed",
            "cancelled"
        )

}).min(1);
// =====================================================
// VALIDATION DỰ BÁO GPA CẢI THIỆN
// =====================================================

const improvementForecastSchema = Joi.object({

    subjectId: objectIdSchema,

    targetGradePoint4: Joi.number()

        .min(0)

        .max(4)

        .required()

});

// =====================================================
// VALIDATION ĐĂNG KÝ HỌC LẠI VÀ CẢI THIỆN
// =====================================================

const registrationParamsSchema = Joi.object({

    studentId: objectIdSchema,

    studyPlanId: objectIdSchema,

    registrationId: objectIdSchema

});

// Tạo yêu cầu


const createRegistrationSchema = Joi.object({

    subjectId: objectIdSchema,

    registrationType: Joi.string()
        .valid(
            "retake",
            "improvement",
            "elective"
        )
        .required(),

    targetGradePoint4: Joi.number()
        .min(0)
        .max(4)
        .when("registrationType", {

            is: "elective",

            then: Joi.optional().allow(null),

            otherwise: Joi.required()

        }),

    registrationReason: Joi.string()
        .trim()
        .min(2)
        .max(1000)
        .required(),

    note: Joi.string()
        .trim()
        .allow("")
        .max(1000)

});


// Chỉnh sửa yêu cầu

const editRegistrationSchema = Joi.object({

    targetGradePoint4: Joi.number()
        .min(0)
        .max(4),

    registrationReason: Joi.string()
        .trim()
        .min(2)
        .max(1000),

    note: Joi.string()
        .trim()
        .allow("")
        .max(1000)

}).min(1);

// Xét duyệt yêu cầu

const reviewRegistrationSchema = Joi.object({

    status: Joi.string()
        .valid(
            "approved",
            "rejected"
        )
        .required(),

    reviewerComment: Joi.string()
        .trim()
        .allow("")
        .max(1000),

    rejectionReason: Joi.string()
        .trim()
        .max(500)
        .when("status", {

            is: "rejected",

            then: Joi.required(),

            otherwise: Joi.optional().allow("")

        }),

    policyChecked: Joi.boolean()
        .when("status", {

            is: "approved",

            then: Joi.valid(true).required(),

            otherwise: Joi.optional()

        })

});

// =====================================================
// VALIDATION KẾ HOẠCH AI
// =====================================================

const generateAIPlanSchema = Joi.object({

    focus: Joi.string()
        .trim()
        .allow("")
        .max(1000)
        .default("")

});

const saveAITasksSchema = Joi.object({

    suggestions: Joi.array()
        .items(

            Joi.object({

                suggestionId: Joi.string()
                    .guid({
                        version: "uuidv4"
                    })
                    .required(),

                title: Joi.string()
                    .trim()
                    .min(2)
                    .max(200)
                    .required(),

                description: Joi.string()
                    .trim()
                    .allow("")
                    .max(2000)
                    .default(""),

                reason: Joi.string()
                    .trim()
                    .allow("")
                    .max(1000)
                    .default(""),

                dueDate: Joi.date()
                    .iso()
                    .required(),

                priority: Joi.string()
                    .valid(
                        "low",
                        "medium",
                        "high",
                        "urgent"
                    )
                    .required()

            })

        )
        .min(1)
        .max(10)
        .unique("suggestionId")
        .required()

});


// =====================================================
// VALIDATION NHAN XET VA TU VAN
// =====================================================

const createStudyFeedbackSchema = Joi.object({
    content: Joi.string()
        .trim()
        .min(2)
        .max(3000)
        .required(),

    feedbackType: Joi.string()
        .valid(
            "request",
            "feedback",
            "recommendation",
            "reply"
        )
        .required(),

    parentFeedback: Joi.string()
        .hex()
        .length(24)
        .allow(null)
        .optional()
});

module.exports = {
    objectIdSchema,

    // Kế hoạch học tập
    studentIdParamsSchema,
    studyPlanParamsSchema,
    createStudyPlanSchema,
    updateStudyPlanSchema,

    // Học phần dự kiến
    plannedCourseParamsSchema,
    addPlannedCourseSchema,

    // Công việc học tập
    taskParamsSchema,
    createTaskSchema,
    updateTaskSchema,

    // Mục tiêu học tập
    studyGoalParamsSchema,
    createStudyGoalSchema,
    updateStudyGoalSchema,

    // Lịch tự học cá nhân
    scheduleParamsSchema,
    createScheduleSchema,
    updateScheduleSchema,

    // Mô phỏng GPA cải thiện
    improvementForecastSchema,

    // Đăng ký học lại và cải thiện
    registrationParamsSchema,
    createRegistrationSchema,
    editRegistrationSchema,
    reviewRegistrationSchema,

    // Gemini AI
    generateAIPlanSchema,
    saveAITasksSchema,

    createStudyFeedbackSchema,
};

