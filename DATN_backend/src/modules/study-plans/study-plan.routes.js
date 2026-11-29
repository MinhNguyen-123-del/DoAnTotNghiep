
const express = require("express");
const router = express.Router();

const authenticate = require("../../middlewares/auth.middleware");

const {
  requirePermission
} = require("../../middlewares/permission.middleware");

const {
  checkStudentAccess
} = require("../../middlewares/student-access.middleware");

const studyPlanController = require("./study-plan.controller");
const validation = require("./study-plan.validation");

// ======================================================
// 1. VALIDATION
// ======================================================

const validate = (schema, source = "body") => {
  return (req, res, next) => {
    const { error, value } = schema.validate(req[source], {
      abortEarly: false,
      stripUnknown: true,
      convert: true
    });

    if (error) {
      return res.status(400).json({
        success: false,
        message: "Dữ liệu không hợp lệ",
        errors: error.details.map(item => item.message)
      });
    }

    req[source] = value;
    next();
  };
};

// ======================================================
// 2. AUTHENTICATION
// ======================================================

// Tat ca API phai dang nhap
router.use(authenticate);

// ======================================================
// 3. ROLE + OWNERSHIP
// ======================================================

// Gioi han vai tro
const allowRoles = (...roles) => {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return res.status(403).json({
        success: false,
        message: "Ban khong co quyen truy cap chuc nang nay"
      });
    }

    next();
  };
};

// Chi Admin hoac chinh sinh vien duoc chinh sua
const requirePlanOwnerOrAdmin = (req, res, next) => {
  if (req.user.role === "admin") {
    return next();
  }

  if (
    req.user.role === "student" &&
    req.targetStudent?.user &&
    String(req.targetStudent.user) === String(req.user.userId)
  ) {
    return next();
  }

  return res.status(403).json({
    success: false,
    message: "Ban khong co quyen chinh sua ke hoach hoc tap nay"
  });
};

// Quyen xem
// Admin: xem tat ca
// Advisor: xem sinh vien lop chu nhiem
// Student: xem chinh minh
const studyPlanReadAccess = [
  allowRoles("admin", "advisor", "student"),
  requirePermission("academic:read"),
  checkStudentAccess()
];

// Quyen ghi tam thoi
// Se thay bang study-plan:write sau khi cap nhat seed RBAC
const studyPlanWriteAccess = [
  allowRoles("admin", "student"),
  checkStudentAccess(),
  requirePlanOwnerOrAdmin
];
// Kiểm tra quyền cập nhật trạng thái môn học dự kiến
const checkPlannedCourseUpdatePermission = (req, res, next) => {
  const role = req.user?.role;
  const status = req.body?.status;

  // Admin được cập nhật mọi trạng thái hợp lệ
  if (role === "admin") {
    return next();
  }

  // Advisor chỉ được phê duyệt hoặc từ chối
  // Quyền quản lý sinh viên được checkStudentAccess kiểm tra
  if (role === "advisor") {
    if (["approved", "rejected"].includes(status)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: "Cố vấn chỉ được phê duyệt hoặc từ chối môn học"
    });
  }

  // Student chỉ được chuyển về planned hoặc hủy
  if (role === "student") {
    if (["planned", "cancelled"].includes(status)) {
      return next();
    }

    return res.status(403).json({
      success: false,
      message: "Sinh viên không được tự phê duyệt hoặc từ chối môn học"
    });
  }

  return res.status(403).json({
    success: false,
    message: "Bạn không có quyền cập nhật môn học"
  });
};
// ======================================================
// 4. QUAN LY KE HOACH HOC TAP
// ======================================================

// Tao ke hoach
router.post(
  "/students/:studentId",
  validate(validation.studentIdParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.createStudyPlanSchema),
  studyPlanController.createStudyPlan
);

// Lay danh sach ke hoach
router.get(
  "/students/:studentId",
  validate(validation.studentIdParamsSchema, "params"),
  ...studyPlanReadAccess,
  studyPlanController.getStudyPlans
);

// Lay chi tiet ke hoach
router.get(
  "/students/:studentId/:studyPlanId",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanReadAccess,
  studyPlanController.getStudyPlanDetail
);

// Cap nhat ke hoach
router.patch(
  "/students/:studentId/:studyPlanId",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.updateStudyPlanSchema),
  studyPlanController.updateStudyPlan
);

// Xoa ke hoach
router.delete(
  "/students/:studentId/:studyPlanId",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanWriteAccess,
  studyPlanController.deleteStudyPlan
);

// ======================================================
// 5. MON HOC DU KIEN
// ======================================================

// Them mon hoc
router.post(
  "/students/:studentId/:studyPlanId/courses",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.addPlannedCourseSchema),
  studyPlanController.addPlannedCourse
);

// Lay danh sach mon hoc
router.get(
  "/students/:studentId/:studyPlanId/courses",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanReadAccess,
  studyPlanController.getPlannedCourses
);

// Cap nhat mon hoc
router.patch(
  "/students/:studentId/:studyPlanId/courses/:plannedCourseId",

  validate(validation.plannedCourseParamsSchema, "params"),

  // Chỉ Admin, Advisor và Student được truy cập
  allowRoles("admin", "advisor", "student"),

  // Kiểm tra sinh viên có thuộc phạm vi được phép hay không
  checkStudentAccess(),

  // Kiểm tra dữ liệu đầu vào
  validate(validation.updatePlannedCourseSchema),

  // Kiểm tra quyền thay đổi trạng thái
  checkPlannedCourseUpdatePermission,

  studyPlanController.updatePlannedCourse
);

// Huy mon hoc
router.delete(
  "/students/:studentId/:studyPlanId/courses/:plannedCourseId",
  validate(validation.plannedCourseParamsSchema, "params"),
  ...studyPlanWriteAccess,
  studyPlanController.removePlannedCourse
);

// ======================================================
// 6. CONG VIEC
// ======================================================

// Tao cong viec
router.post(
  "/students/:studentId/:studyPlanId/tasks",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.createTaskSchema),
  studyPlanController.createTask
);

// Lay danh sach cong viec
router.get(
  "/students/:studentId/:studyPlanId/tasks",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanReadAccess,
  studyPlanController.getTasks
);

// Cap nhat cong viec
router.patch(
  "/students/:studentId/:studyPlanId/tasks/:taskId",
  validate(validation.taskParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.updateTaskSchema),
  studyPlanController.updateTask
);

// Xoa cong viec
router.delete(
  "/students/:studentId/:studyPlanId/tasks/:taskId",
  validate(validation.taskParamsSchema, "params"),
  ...studyPlanWriteAccess,
  studyPlanController.deleteTask
);

// ======================================================
// 7. MUC TIEU HOC TAP
// ======================================================

// Tao muc tieu
router.post(
  "/students/:studentId/:studyPlanId/goals",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.createStudyGoalSchema),
  studyPlanController.createStudyGoal
);

// Lay danh sach muc tieu
router.get(
  "/students/:studentId/:studyPlanId/goals",
  validate(validation.studyPlanParamsSchema, "params"),
  ...studyPlanReadAccess,
  studyPlanController.getStudyGoals
);

// Cap nhat muc tieu
router.patch(
  "/students/:studentId/:studyPlanId/goals/:goalId",
  validate(validation.studyGoalParamsSchema, "params"),
  ...studyPlanWriteAccess,
  validate(validation.updateStudyGoalSchema),
  studyPlanController.updateStudyGoal
);

// Xoa muc tieu
router.delete(
  "/students/:studentId/:studyPlanId/goals/:goalId",
  validate(validation.studyGoalParamsSchema, "params"),
  ...studyPlanWriteAccess,
  studyPlanController.deleteStudyGoal
);

// ======================================================
// EXPORT
// ======================================================

module.exports = router;
