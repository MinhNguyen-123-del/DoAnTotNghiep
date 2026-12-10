const studyAIService = require("./study-ai.service");
const studyElectiveService = require(
    "./study-elective.service"
);
const studyFeedbackService = require("./study-feedback.service");
const studyRegistrationService = require(
    "./study-registration.service"
);
const studyPlanService = require("./study-plan.service");
const studyScheduleService = require("./study-schedule.service");
// Hàm xử lý phản hồi thành công
const successResponse = (res, message, data, statusCode = 200) => {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
  });
};

// Hàm xử lý lỗi
const errorResponse = (res, error) => {
  const statusCode = error.statusCode || 500;

  return res.status(statusCode).json({
    success: false,
    message: error.message || "Đã xảy ra lỗi máy chủ",
  });
};

// Lấy ID sinh viên từ params hoặc body
const getStudentId = (req) => {
  return req.params.studentId || req.body.studentId;
};

// ======================================================
// 1. QUẢN LÝ KẾ HOẠCH HỌC TẬP
// ======================================================

// Tạo kế hoạch học tập
const createStudyPlan = async (req, res) => {
  try {
    const result = await studyPlanService.createStudyPlan({
      studentId: getStudentId(req),
      semesterId: req.body.semesterId,
      planName: req.body.planName,
      description: req.body.description,
    });

    return successResponse(
      res,
      "Tạo kế hoạch học tập thành công",
      result,
      201
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Lấy danh sách kế hoạch học tập
const getStudyPlans = async (req, res) => {
  try {
    const result = await studyPlanService.getStudyPlans(
      getStudentId(req)
    );

    return successResponse(
      res,
      "Lấy danh sách kế hoạch học tập thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Lấy chi tiết kế hoạch học tập
const getStudyPlanDetail = async (req, res) => {
  try {
    const result = await studyPlanService.getStudyPlanDetail(
      getStudentId(req),
      req.params.studyPlanId
    );

    return successResponse(
      res,
      "Lấy chi tiết kế hoạch học tập thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Cập nhật kế hoạch học tập
const updateStudyPlan = async (req, res) => {
  try {
    const result = await studyPlanService.updateStudyPlan(
      getStudentId(req),
      req.params.studyPlanId,
      req.body
    );

    return successResponse(
      res,
      "Cập nhật kế hoạch học tập thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Xóa kế hoạch học tập
const deleteStudyPlan = async (req, res) => {
  try {
    const result = await studyPlanService.deleteStudyPlan(
      getStudentId(req),
      req.params.studyPlanId
    );

    return successResponse(
      res,
      result.message,
      null
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// ======================================================
// 2. QUẢN LÝ MÔN HỌC DỰ KIẾN
// ======================================================

// Thêm môn học vào kế hoạch
const addPlannedCourse = async (req, res) => {
  try {
    const result = await studyPlanService.addPlannedCourse(
      getStudentId(req),
      req.params.studyPlanId,
      req.body
    );

    return successResponse(
      res,
      "Thêm môn học vào kế hoạch thành công",
      result,
      201
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Lấy danh sách môn học dự kiến
const getPlannedCourses = async (req, res) => {
  try {
    const result = await studyPlanService.getPlannedCourses(
      getStudentId(req),
      req.params.studyPlanId
    );

    return successResponse(
      res,
      "Lấy danh sách môn học dự kiến thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Cập nhật trạng thái môn học dự kiến
const updatePlannedCourse = async (req, res) => {
  try {
    const result = await studyPlanService.updatePlannedCourse(
      getStudentId(req),
      req.params.studyPlanId,
      req.params.plannedCourseId,
      req.body
    );

    return successResponse(
      res,
      "Cập nhật môn học dự kiến thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Hủy môn học dự kiến
const removePlannedCourse = async (req, res) => {
  try {
    const result = await studyPlanService.removePlannedCourse(
      getStudentId(req),
      req.params.studyPlanId,
      req.params.plannedCourseId
    );

    return successResponse(
      res,
      result.message,
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// ======================================================
// 3. QUẢN LÝ CÔNG VIỆC
// ======================================================

// Tạo công việc
const createTask = async (req, res) => {
  try {
    const result = await studyPlanService.createTask(
      getStudentId(req),
      req.params.studyPlanId,
      req.body
    );

    return successResponse(
      res,
      "Tạo công việc thành công",
      result,
      201
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Lấy danh sách công việc
const getTasks = async (req, res) => {
  try {
    const result = await studyPlanService.getTasks(
      getStudentId(req),
      req.params.studyPlanId
    );

    return successResponse(
      res,
      "Lấy danh sách công việc thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Cập nhật công việc
const updateTask = async (req, res) => {
  try {
    const result = await studyPlanService.updateTask(
      getStudentId(req),
      req.params.studyPlanId,
      req.params.taskId,
      req.body
    );

    return successResponse(
      res,
      "Cập nhật công việc thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Xóa công việc
const deleteTask = async (req, res) => {
  try {
    const result = await studyPlanService.deleteTask(
      getStudentId(req),
      req.params.studyPlanId,
      req.params.taskId
    );

    return successResponse(
      res,
      result.message,
      null
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// ======================================================
// 4. QUẢN LÝ MỤC TIÊU HỌC TẬP
// ======================================================

// Tạo mục tiêu học tập
const createStudyGoal = async (req, res) => {
  try {
    const result = await studyPlanService.createStudyGoal(
      getStudentId(req),
      req.params.studyPlanId,
      req.body
    );

    return successResponse(
      res,
      "Tạo mục tiêu học tập thành công",
      result,
      201
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Lấy danh sách mục tiêu học tập
const getStudyGoals = async (req, res) => {
  try {
    const result = await studyPlanService.getStudyGoals(
      getStudentId(req),
      req.params.studyPlanId
    );

    return successResponse(
      res,
      "Lấy danh sách mục tiêu học tập thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Cập nhật mục tiêu học tập
const updateStudyGoal = async (req, res) => {
  try {
    const result = await studyPlanService.updateStudyGoal(
      getStudentId(req),
      req.params.studyPlanId,
      req.params.goalId,
      req.body
    );

    return successResponse(
      res,
      "Cập nhật mục tiêu học tập thành công",
      result
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// Xóa mục tiêu học tập
const deleteStudyGoal = async (req, res) => {
  try {
    const result = await studyPlanService.deleteStudyGoal(
      getStudentId(req),
      req.params.studyPlanId,
      req.params.goalId
    );

    return successResponse(
      res,
      result.message,
      null
    );
  } catch (error) {
    return errorResponse(res, error);
  }
};

// ======================================================
// QUẢN LÝ LỊCH TỰ HỌC
// ======================================================

// Lấy danh sách lịch tự học

const getStudySchedules = async (req, res) => {

    try {

        const result =
            await studyScheduleService.getSchedules(

                getStudentId(req),

                req.params.studyPlanId

            );

        return successResponse(

            res,

            "Lấy lịch tự học thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Tạo lịch tự học

const createStudySchedule = async (req, res) => {

    try {

        const result =
            await studyScheduleService.createSchedule(

                getStudentId(req),

                req.params.studyPlanId,

                req.body

            );

        return successResponse(

            res,

            "Tạo lịch tự học thành công",

            result,

            201

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Lấy chi tiết lịch tự học

const getStudyScheduleDetail = async (req, res) => {

    try {

        const result =
            await studyScheduleService.getScheduleDetail(

                getStudentId(req),

                req.params.studyPlanId,

                req.params.eventId

            );

        return successResponse(

            res,

            "Lấy chi tiết lịch tự học thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Cập nhật lịch tự học

const updateStudySchedule = async (req, res) => {

    try {

        const result =
            await studyScheduleService.updateSchedule(

                getStudentId(req),

                req.params.studyPlanId,

                req.params.eventId,

                req.body

            );

        return successResponse(

            res,

            "Cập nhật lịch tự học thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Xóa lịch tự học

const deleteStudySchedule = async (req, res) => {

    try {

        const result =
            await studyScheduleService.deleteSchedule(

                getStudentId(req),

                req.params.studyPlanId,

                req.params.eventId

            );

        return successResponse(

            res,

            result.message,

            null

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Thống kê lịch tự học

const getStudyScheduleSummary = async (req, res) => {

    try {

        const result =
            await studyScheduleService.getScheduleSummary(

                getStudentId(req),

                req.params.studyPlanId

            );

        return successResponse(

            res,

            "Lấy thống kê lịch tự học thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};
// =====================================================
// HỌC LẠI VÀ HỌC CẢI THIỆN
// =====================================================

// Lấy danh sách học phần đề xuất

const getRegistrationCandidates = async (req, res) => {

    try {

        const result = await studyRegistrationService
            .getRegistrationCandidates(

                getStudentId(req)

            );

        return successResponse(

            res,

            "Lấy danh sách học phần đề xuất thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Dự báo GPA sau khi học cải thiện

const forecastImprovementGPA = async (req, res) => {

    try {

        const result = await studyRegistrationService
            .forecastImprovementGPA(

                getStudentId(req),

                req.body

            );

        return successResponse(

            res,

            "Dự báo GPA cải thiện thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// =====================================================
// CONTROLLER ĐĂNG KÝ HỌC LẠI VÀ CẢI THIỆN
// =====================================================

// Tạo yêu cầu đăng ký

const createRegistration = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .createRegistration(

                    getStudentId(req),

                    req.params.studyPlanId,

                    req.body

                );

        return successResponse(
            res,
            "Tạo yêu cầu đăng ký thành công",
            result,
            201
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Lấy danh sách yêu cầu

const getRegistrations = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .getRegistrations(

                    getStudentId(req),

                    req.params.studyPlanId

                );

        return successResponse(
            res,
            "Lấy danh sách yêu cầu thành công",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Lấy chi tiết yêu cầu

const getRegistrationDetail = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .getRegistration(

                    getStudentId(req),

                    req.params.studyPlanId,

                    req.params.registrationId

                );

        await result.populate("subject");

        return successResponse(
            res,
            "Lấy chi tiết yêu cầu thành công",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Gửi yêu cầu xét duyệt

const submitRegistration = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .submitRegistration(

                    getStudentId(req),

                    req.params.studyPlanId,

                    req.params.registrationId

                );

        return successResponse(
            res,
            "Gửi yêu cầu xét duyệt thành công",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Cố vấn xét duyệt

const reviewRegistration = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .reviewRegistration(

                    getStudentId(req),

                    req.params.studyPlanId,

                    req.params.registrationId,

                    req.user.userId,

                    req.body

                );

        return successResponse(
            res,
            "Xét duyệt yêu cầu thành công",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Rút yêu cầu

const cancelRegistration = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .cancelRegistration(

                    getStudentId(req),

                    req.params.studyPlanId,

                    req.params.registrationId

                );

        return successResponse(
            res,
            "Đã hủy yêu cầu đăng ký",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// Chỉnh sửa yêu cầu

const editRegistration = async (req, res) => {

    try {

        const result =
            await studyRegistrationService
                .editRegistration(

                    getStudentId(req),

                    req.params.studyPlanId,

                    req.params.registrationId,

                    req.body

                );

        return successResponse(
            res,
            "Cập nhật yêu cầu thành công",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// =====================================================
// GEMINI AI LẬP KẾ HOẠCH HỌC TẬP
// =====================================================

const generateAIStudyPlan = async (req, res) => {

    try {

        const result =
            await studyAIService.generateStudyPlan(

                getStudentId(req),

                req.params.studyPlanId,

                req.body

            );

        return successResponse(

            res,

            "AI đề xuất kế hoạch học tập thành công",

            result

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// =====================================================
// LƯU ĐỀ XUẤT AI THÀNH CÔNG VIỆC
// =====================================================

const saveAIStudyTasks = async (req, res) => {

    try {

        const result =
            await studyAIService.saveSuggestedTasks(

                getStudentId(req),

                req.params.studyPlanId,

                req.body

            );

        return successResponse(

            res,

            "Đã xử lý các đề xuất học tập",

            result,

            result.totalSaved > 0 ? 201 : 200

        );

    } catch (error) {

        return errorResponse(res, error);

    }

};

// =====================================================
// NHAN XET VA TU VAN CO VAN HOC TAP
// =====================================================

const getStudyFeedbacks = async (req, res) => {
    try {
        const result =
            await studyFeedbackService.getFeedbacks(
                getStudentId(req),
                req.params.studyPlanId
            );

        return successResponse(
            res,
            "Lấy danh sách nhận xét thành công",
            result
        );

    } catch (error) {
        return errorResponse(res, error);
    }
};

const createStudyFeedback = async (req, res) => {
    try {
        const result =
            await studyFeedbackService.createFeedback(
                getStudentId(req),
                req.params.studyPlanId,
                req.user,
                req.body
            );

        return successResponse(
            res,
            "Gửi nội dung tư vấn thành công",
            result,
            201
        );

    } catch (error) {
        return errorResponse(res, error);
    }
};

const getStudyFeedbackSummary = async (req, res) => {
    try {
        const result =
            await studyFeedbackService.getFeedbackSummary(
                getStudentId(req),
                req.params.studyPlanId
            );

        return successResponse(
            res,
            "Lấy thống kê tư vấn thành công",
            result
        );

    } catch (error) {
        return errorResponse(res, error);
    }
};
const getStudyPlanSummary = async (req, res) => {
    try {
        const result =
            await studyPlanService.getStudyPlanSummary(
                getStudentId(req),
                req.params.studyPlanId
            );

        return successResponse(
            res,
            "Lấy thống kê kế hoạch thành công",
            result
        );

    } catch (error) {
        return errorResponse(res, error);
    }
};
const getElectiveCandidates = async (req, res) => {

    try {

        const result =
            await studyElectiveService
                .getElectiveCandidates(
                    getStudentId(req)
                );

        return successResponse(
            res,
            "Lấy danh sách học phần tự chọn thành công",
            result
        );

    } catch (error) {

        return errorResponse(res, error);

    }

};
// ======================================================
// EXPORT CONTROLLER
// ======================================================

module.exports = {
  createStudyPlan,
  getStudyPlans,
  getStudyPlanDetail,
  updateStudyPlan,
  deleteStudyPlan,

  addPlannedCourse,
  getPlannedCourses,
  updatePlannedCourse,
  removePlannedCourse,

  createTask,
  getTasks,
  updateTask,
  deleteTask,

  createStudyGoal,
  getStudyGoals,
  updateStudyGoal,
  deleteStudyGoal,

  getStudySchedules,
  createStudySchedule,
  getStudyScheduleDetail,
  updateStudySchedule,
  deleteStudySchedule,
  getStudyScheduleSummary,

  getRegistrationCandidates,
  forecastImprovementGPA,

  createRegistration,
  getRegistrations,
  getRegistrationDetail,
  submitRegistration,
  reviewRegistration,
  cancelRegistration,
  editRegistration,

  generateAIStudyPlan,
  saveAIStudyTasks,

  getStudyFeedbacks,
  createStudyFeedback,
  getStudyFeedbackSummary,
  getStudyPlanSummary,
  getElectiveCandidates,
};
