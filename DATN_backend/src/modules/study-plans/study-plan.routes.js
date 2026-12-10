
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

const Semester = require("../academic/models/semester.model");
const StudentProfile = require("../students/student-profile.model");
const CurriculumSubject = require("../curriculums/curriculum-subject.model");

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

// Tất cả API phải đăng nhập
router.use(authenticate);

// ======================================================
// 3. ROLE + OWNERSHIP
// ======================================================

// Giới hạn vai trò
const allowRoles = (...roles) => {
    return (req, res, next) => {

        if (!roles.includes(req.user?.role)) {
            return res.status(403).json({
                success: false,
                message: "Bạn không có quyền truy cập chức năng này"
            });
        }

        next();
    };
};

// Chỉ Admin hoặc chính sinh viên được chỉnh sửa
const requirePlanOwnerOrAdmin = (req, res, next) => {

    if (req.user.role === "admin") {
        return next();
    }

    if (
        req.user.role === "student" &&
        req.targetStudent?.user &&
        String(req.targetStudent.user) ===
        String(req.user.userId)
    ) {
        return next();
    }

    return res.status(403).json({
        success: false,
        message: "Bạn không có quyền chỉnh sửa kế hoạch học tập này"
    });
};

// Quyền xem kế hoạch
const studyPlanReadAccess = [
    allowRoles("admin", "advisor", "student"),
    requirePermission("academic:read"),
    checkStudentAccess()
];

// Quyền chỉnh sửa kế hoạch
const studyPlanWriteAccess = [
    allowRoles("admin", "student"),
    checkStudentAccess(),
    requirePlanOwnerOrAdmin
];

// Quyền đăng ký học phần của sinh viên
const registrationStudentAccess = [
    allowRoles("student"),
    checkStudentAccess(),
    requirePlanOwnerOrAdmin
];

// Quyền xét duyệt của cố vấn và Admin
const registrationReviewAccess = [
    allowRoles("admin", "advisor"),
    requirePermission("academic:read"),
    checkStudentAccess()
];

// Quyền sử dụng AI lập kế hoạch
const studyAIStudentAccess = [
    allowRoles("student"),
    requirePermission("academic:read"),
    checkStudentAccess(),
    requirePlanOwnerOrAdmin
];

// ======================================================
// 4. DU LIEU HO TRO LAP KE HOACH HOC TAP
// ======================================================

// Lấy danh sách học kỳ và học phần theo CTĐT
router.get(
    "/students/:studentId/options",

    validate(validation.studentIdParamsSchema, "params"),

    ...studyPlanReadAccess,

    async (req, res) => {
        try {

            const student = await StudentProfile
                .findById(req.params.studentId)
                .select("curriculum curriculumVersion")
                .lean();

            if (!student) {
                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy sinh viên"
                });
            }

            const [semesters, curriculumSubjects] =
                await Promise.all([

                    Semester.find({ isDeleted: { $ne: true } })
                        .select(
                            "semesterCode semesterName academicYear startDate endDate status"
                        )
                        .sort({
                            startDate: -1
                        })
                        .lean(),

                    student.curriculum

                        ? CurriculumSubject.find({
                            curriculum: student.curriculum,

                            curriculumVersion:
                                student.curriculumVersion || null
                        })
                            .populate(
                                "subject",
                                "subjectCode subjectName credits"
                            )
                            .lean()

                        : Promise.resolve([])

                ]);

            const subjects = curriculumSubjects

                .filter(item => item.subject)

                .map(item => ({
                    _id: item.subject._id,

                    subjectCode:
                        item.subject.subjectCode,

                    subjectName:
                        item.subject.subjectName,

                    credits: item.credits,

                    isRequired: item.isRequired,

                    group: item.group,

                    recommendedSemester:
                        item.recommendedSemester,

                    requirementType:
                        item.requirementType
                }))

                .sort((a, b) => {

                    const semesterDifference =
                        (a.recommendedSemester ?? 999) -
                        (b.recommendedSemester ?? 999);

                    if (semesterDifference !== 0) {
                        return semesterDifference;
                    }

                    return String(a.subjectCode || "")
                        .localeCompare(
                            String(b.subjectCode || "")
                        );
                });

            return res.status(200).json({
                success: true,

                message: "Lấy dữ liệu lập kế hoạch thành công",

                data: {
                    semesters,

                    subjects,

                    hasCurriculum:
                        Boolean(student.curriculum),

                    curriculum:
                        student.curriculum || null,

                    curriculumVersion:
                        student.curriculumVersion || null
                }
            });

        } catch (error) {

            return res.status(500).json({
                success: false,
                message:
                    error.message ||
                    "Không thể lấy dữ liệu lập kế hoạch"
            });

        }
    }
);

// ======================================================
// 5. HOC LAI, HOC CAI THIEN VA TU CHON
// ======================================================

// Danh sách học phần học lại và cải thiện
router.get(
    "/students/:studentId/registration-candidates",

    validate(validation.studentIdParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getRegistrationCandidates
);

// Danh sách học phần tự chọn
router.get(
    "/students/:studentId/elective-candidates",

    validate(validation.studentIdParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getElectiveCandidates
);

// Dự báo GPA cải thiện
router.post(
    "/students/:studentId/improvement-forecast",

    validate(validation.studentIdParamsSchema, "params"),

    ...studyPlanReadAccess,

    validate(validation.improvementForecastSchema),

    studyPlanController.forecastImprovementGPA
);

// ======================================================
// 6. QUAN LY KE HOACH HOC TAP
// ======================================================

// Tạo kế hoạch học tập
router.post(
    "/students/:studentId",

    validate(validation.studentIdParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.createStudyPlanSchema),

    studyPlanController.createStudyPlan
);

// Lấy danh sách kế hoạch
router.get(
    "/students/:studentId",

    validate(validation.studentIdParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyPlans
);

// Lấy chi tiết kế hoạch
router.get(
    "/students/:studentId/:studyPlanId",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyPlanDetail
);

// Cập nhật kế hoạch
router.patch(
    "/students/:studentId/:studyPlanId",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.updateStudyPlanSchema),

    studyPlanController.updateStudyPlan
);

// Xóa kế hoạch
router.delete(
    "/students/:studentId/:studyPlanId",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanWriteAccess,

    studyPlanController.deleteStudyPlan
);

// ======================================================
// 7. HOC PHAN DU KIEN
// ======================================================

// Giữ API đọc học phần dự kiến cũ
router.get(
    "/students/:studentId/:studyPlanId/courses",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getPlannedCourses
);

// Vô hiệu hóa nghiệp vụ ghi học phần cũ
const legacyCourseMutationDisabled = (req, res) => {

    return res.status(410).json({
        success: false,

        message:
            "Vui lòng sử dụng chức năng đăng ký học lại, " +
            "học cải thiện và học phần tự chọn mới."
    });

};

router.post(
    "/students/:studentId/:studyPlanId/courses",

    legacyCourseMutationDisabled
);

router.patch(
    "/students/:studentId/:studyPlanId/courses/:plannedCourseId",

    legacyCourseMutationDisabled
);

router.delete(
    "/students/:studentId/:studyPlanId/courses/:plannedCourseId",

    legacyCourseMutationDisabled
);

// ======================================================
// 8. QUAN LY CONG VIEC VA DEADLINE
// ======================================================

// Tạo công việc
router.post(
    "/students/:studentId/:studyPlanId/tasks",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.createTaskSchema),

    studyPlanController.createTask
);

// Lấy danh sách công việc
router.get(
    "/students/:studentId/:studyPlanId/tasks",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getTasks
);

// Cập nhật công việc
router.patch(
    "/students/:studentId/:studyPlanId/tasks/:taskId",

    validate(validation.taskParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.updateTaskSchema),

    studyPlanController.updateTask
);

// Xóa công việc
router.delete(
    "/students/:studentId/:studyPlanId/tasks/:taskId",

    validate(validation.taskParamsSchema, "params"),

    ...studyPlanWriteAccess,

    studyPlanController.deleteTask
);

// ======================================================
// 9. MUC TIEU HOC TAP
// ======================================================

// Tạo mục tiêu
router.post(
    "/students/:studentId/:studyPlanId/goals",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.createStudyGoalSchema),

    studyPlanController.createStudyGoal
);

// Lấy danh sách mục tiêu
router.get(
    "/students/:studentId/:studyPlanId/goals",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyGoals
);

// Cập nhật mục tiêu
router.patch(
    "/students/:studentId/:studyPlanId/goals/:goalId",

    validate(validation.studyGoalParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.updateStudyGoalSchema),

    studyPlanController.updateStudyGoal
);

// Xóa mục tiêu
router.delete(
    "/students/:studentId/:studyPlanId/goals/:goalId",

    validate(validation.studyGoalParamsSchema, "params"),

    ...studyPlanWriteAccess,

    studyPlanController.deleteStudyGoal
);

// ======================================================
// 10. QUAN LY LICH TU HOC CA NHAN
// ======================================================

// Lấy danh sách lịch tự học
router.get(
    "/students/:studentId/:studyPlanId/schedules",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudySchedules
);

// Tạo lịch tự học
router.post(
    "/students/:studentId/:studyPlanId/schedules",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.createScheduleSchema),

    studyPlanController.createStudySchedule
);

// Thống kê lịch tự học
router.get(
    "/students/:studentId/:studyPlanId/schedules/summary",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyScheduleSummary
);

// Lấy chi tiết lịch tự học
router.get(
    "/students/:studentId/:studyPlanId/schedules/:eventId",

    validate(validation.scheduleParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyScheduleDetail
);

// Cập nhật lịch tự học
router.patch(
    "/students/:studentId/:studyPlanId/schedules/:eventId",

    validate(validation.scheduleParamsSchema, "params"),

    ...studyPlanWriteAccess,

    validate(validation.updateScheduleSchema),

    studyPlanController.updateStudySchedule
);

// Xóa lịch tự học
router.delete(
    "/students/:studentId/:studyPlanId/schedules/:eventId",

    validate(validation.scheduleParamsSchema, "params"),

    ...studyPlanWriteAccess,

    studyPlanController.deleteStudySchedule
);

// ======================================================
// 11. DANG KY HOC LAI, CAI THIEN VA TU CHON
// ======================================================

const registrationPath =
    "/students/:studentId/:studyPlanId/registrations";

// Lấy danh sách yêu cầu đăng ký
router.get(
    registrationPath,

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getRegistrations
);

// Tạo yêu cầu đăng ký
router.post(
    registrationPath,

    validate(validation.studyPlanParamsSchema, "params"),

    ...registrationStudentAccess,

    validate(validation.createRegistrationSchema),

    studyPlanController.createRegistration
);

// Lấy chi tiết yêu cầu đăng ký
router.get(
    `${registrationPath}/:registrationId`,

    validate(validation.registrationParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getRegistrationDetail
);

// Chỉnh sửa yêu cầu đăng ký
router.patch(
    `${registrationPath}/:registrationId`,

    validate(validation.registrationParamsSchema, "params"),

    ...registrationStudentAccess,

    validate(validation.editRegistrationSchema),

    studyPlanController.editRegistration
);

// Sinh viên gửi yêu cầu xét duyệt
router.patch(
    `${registrationPath}/:registrationId/submit`,

    validate(validation.registrationParamsSchema, "params"),

    ...registrationStudentAccess,

    studyPlanController.submitRegistration
);

// Cố vấn hoặc Admin xét duyệt
router.patch(
    `${registrationPath}/:registrationId/review`,

    validate(validation.registrationParamsSchema, "params"),

    ...registrationReviewAccess,

    validate(validation.reviewRegistrationSchema),

    studyPlanController.reviewRegistration
);

// Sinh viên rút yêu cầu
router.patch(
    `${registrationPath}/:registrationId/cancel`,

    validate(validation.registrationParamsSchema, "params"),

    ...registrationStudentAccess,

    studyPlanController.cancelRegistration
);

// ======================================================
// 12. GEMINI AI LAP KE HOACH HOC TAP
// ======================================================

// Tạo đề xuất bằng Gemini AI
router.post(
    "/students/:studentId/:studyPlanId/ai/generate",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyAIStudentAccess,

    validate(validation.generateAIPlanSchema),

    studyPlanController.generateAIStudyPlan
);

// Lưu đề xuất thành công việc thực tế
router.post(
    "/students/:studentId/:studyPlanId/ai/save-tasks",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyAIStudentAccess,

    validate(validation.saveAITasksSchema),

    studyPlanController.saveAIStudyTasks
);

// ======================================================
// 13. NHAN XET VA TU VAN CO VAN HOC TAP
// ======================================================

const studyFeedbackPath =
    "/students/:studentId/:studyPlanId/feedbacks";

// Lấy danh sách nhận xét
router.get(
    studyFeedbackPath,

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyFeedbacks
);

// Gửi yêu cầu tư vấn, nhận xét hoặc phản hồi
router.post(
    studyFeedbackPath,

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    validate(validation.createStudyFeedbackSchema),

    studyPlanController.createStudyFeedback
);

// Thống kê nhận xét và tư vấn
router.get(
    `${studyFeedbackPath}/summary`,

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyFeedbackSummary
);

// ======================================================
// 14. THONG KE TIEN DO KE HOACH HOC TAP
// ======================================================

router.get(
    "/students/:studentId/:studyPlanId/summary",

    validate(validation.studyPlanParamsSchema, "params"),

    ...studyPlanReadAccess,

    studyPlanController.getStudyPlanSummary
);

// ======================================================
// EXPORT
// ======================================================

module.exports = router;
