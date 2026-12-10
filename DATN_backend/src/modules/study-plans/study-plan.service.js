
const mongoose = require("mongoose");

const StudyPlan = require("./models/study-plan.model");
const PlannedCourse = require("./models/planned-course.model");
const ScheduleEvent = require("./models/schedule-event.model");
const Task = require("./models/task.model");
const StudyGoal = require("./models/study-goal.model");

const StudentProfile = require("../students/student-profile.model");
const Semester = require("../academic/models/semester.model");
const { withSemesterLock } = require("../academic/semester-lifecycle.service");
const Subject = require("../academic/models/subject.model");
const AcademicRecord = require("../academic/models/academic-record.model");
const CurriculumSubject = require("../curriculums/curriculum-subject.model");

// ======================================================
// HÀM HỖ TRỢ
// ======================================================

// Tạo lỗi nghiệp vụ có mã HTTP
const createError = (message, statusCode = 400) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
};

// Kiểm tra ObjectId hợp lệ
const validateObjectId = (id, fieldName = "ID") => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw createError(`${fieldName} không hợp lệ`);
  }
};

// Lấy hồ sơ sinh viên
const getStudent = async (studentId) => {
  validateObjectId(studentId, "Student ID");

  const student = await StudentProfile.findById(studentId);

  if (!student) {
    throw createError("Không tìm thấy hồ sơ sinh viên", 404);
  }

  return student;
};

// Lấy kế hoạch học tập và kiểm tra quan hệ với sinh viên
const getStudentPlan = async (studentId, studyPlanId) => {
  validateObjectId(studyPlanId, "Study Plan ID");

  const plan = await StudyPlan.findOne({
    _id: studyPlanId,
    student: studentId,
  });

  if (!plan) {
    throw createError("Không tìm thấy kế hoạch học tập", 404);
  }

  return plan;
};

// ======================================================
// 1. QUẢN LÝ KẾ HOẠCH HỌC TẬP
// ======================================================

// Tạo kế hoạch học tập
const createStudyPlanUnlocked = async (data) => {
  const {
    studentId,
    semesterId,
    planName,
    description = "",
  } = data;

  const student = await getStudent(studentId);

  validateObjectId(semesterId, "Semester ID");

  const semester = await Semester.findById(semesterId);

  if (!semester) {
    throw createError("Không tìm thấy học kỳ", 404);
  }

  if (!student.curriculum) {
    throw createError("Sinh viên chưa được gán chương trình đào tạo");
  }

  const CohortSemester = require("../academic/cohort-semester.model");
  if (!student.curriculumVersion || !await CohortSemester.exists({ curriculumVersion: student.curriculumVersion, semester: semesterId, isDeleted: { $ne: true } })) {
    throw createError("Học kỳ không thuộc phiên bản chương trình đào tạo của sinh viên", 422);
  }
  if (semester.isDeleted || semester.status === "cancelled") throw createError("Học kỳ không còn hiệu lực", 422);

  // Mỗi sinh viên chỉ có một kế hoạch cho một học kỳ
  const existingPlan = await StudyPlan.findOne({
    student: studentId,
    semester: semesterId,
  });

  if (existingPlan) {
    throw createError(
      "Sinh viên đã có kế hoạch học tập trong học kỳ này",
      409
    );
  }

  const plan = await StudyPlan.create({
    student: studentId,
    semester: semesterId,
    planName,
    description,
    status: "draft",
    totalPlannedCredits: 0,
  });

  return plan;
};

// Lấy danh sách kế hoạch của sinh viên
const createStudyPlan = async data => withSemesterLock(data.semesterId, () => createStudyPlanUnlocked(data));

const getStudyPlans = async (studentId) => {
  await getStudent(studentId);

  return StudyPlan.find({ student: studentId })
    .populate("semester")
    .sort({ createdAt: -1 });
};

// Lấy chi tiết kế hoạch
const getStudyPlanDetail = async (studentId, studyPlanId) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  const [courses, events, tasks, goals] = await Promise.all([
    PlannedCourse.find({ studyPlan: plan._id })
      .populate("subject"),

    ScheduleEvent.find({ studyPlan: plan._id })
      .sort({ startTime: 1 }),

    Task.find({ studyPlan: plan._id })
      .sort({ dueDate: 1 }),

    StudyGoal.find({ studyPlan: plan._id })
      .sort({ createdAt: -1 }),
  ]);

  return {
    plan,
    courses,
    events,
    tasks,
    goals,
  };
};

// Cập nhật thông tin kế hoạch
const updateStudyPlan = async (studentId, studyPlanId, data) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  if (plan.status === "completed" || plan.status === "cancelled") {
    throw createError(
      "Không thể sửa kế hoạch đã hoàn thành hoặc đã hủy"
    );
  }

  const allowedFields = ["planName", "description", "status"];

  allowedFields.forEach((field) => {
    if (data[field] !== undefined) {
      plan[field] = data[field];
    }
  });

  await plan.save();

  return plan;
};

// Xóa kế hoạch học tập
const deleteStudyPlan = async (studentId, studyPlanId) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  // Chỉ xóa kế hoạch nháp và chưa có dữ liệu liên quan
  if (plan.status !== "draft") {
    throw createError(
      "Chỉ được xóa kế hoạch ở trạng thái nháp"
    );
  }

  const [courseCount, eventCount, taskCount, goalCount] =
    await Promise.all([
      PlannedCourse.countDocuments({ studyPlan: plan._id }),
      ScheduleEvent.countDocuments({ studyPlan: plan._id }),
      Task.countDocuments({ studyPlan: plan._id }),
      StudyGoal.countDocuments({ studyPlan: plan._id }),
    ]);

  if (courseCount || eventCount || taskCount || goalCount) {
    throw createError(
      "Kế hoạch đã có dữ liệu liên quan. Hãy xóa dữ liệu liên quan trước."
    );
  }

  await plan.deleteOne();

  return { message: "Xóa kế hoạch học tập thành công" };
};

// ======================================================
// 2. QUẢN LÝ MÔN HỌC DỰ KIẾN
// ======================================================

// Tính lại tổng tín chỉ dự kiến
const recalculatePlannedCredits = async (studyPlanId) => {
  const result = await PlannedCourse.aggregate([
    {
      $match: {
        studyPlan: new mongoose.Types.ObjectId(studyPlanId),
        status: {
    $in: [
        "planned",
        "pending",
        "approved"
    ]
},
      },
    },
    {
      $group: {
        _id: null,
        totalCredits: { $sum: "$creditsSnapshot" },
      },
    },
  ]);

  const totalCredits =
    result.length > 0 ? result[0].totalCredits : 0;

  await StudyPlan.findByIdAndUpdate(studyPlanId, {
    $set: { totalPlannedCredits: totalCredits },
    $inc: { __v: 1 },
  });

  return totalCredits;
};

// ======================================================
// KIỂM TRA MÔN TIÊN QUYẾT
// ======================================================

 
const checkPrerequisites = async (
  studentId,
  subjectId,
  curriculumId
) => {
  validateObjectId(studentId, "Student ID");
  validateObjectId(subjectId, "Subject ID");
  validateObjectId(curriculumId, "Curriculum ID");

  // Lấy môn học trong chương trình đào tạo
  const curriculumSubject = await CurriculumSubject.findOne({
    curriculum: curriculumId,
    subject: subjectId,
  }).populate("prerequisites", "subjectCode subjectName");

  if (!curriculumSubject) {
    throw createError(
      "Môn học không thuộc chương trình đào tạo của sinh viên"
    );
  }

  // Danh sách môn tiên quyết
  const prerequisites = curriculumSubject.prerequisites || [];

  // Không có môn tiên quyết
  if (prerequisites.length === 0) {
    return {
      valid: true,
      missingPrerequisites: [],
    };
  }

  // Lấy kết quả học tập đã xác nhận
  const records = await AcademicRecord.find({
    student: studentId,
    subject: {
      $in: prerequisites.map((item) => item._id),
    },
    status: "confirmed",
  }).sort({
    attemptNumber: -1,
    confirmedAt: -1,
    createdAt: -1,
  });

  // Lấy kết quả mới nhất của mỗi môn
  const latestRecords = new Map();

  for (const record of records) {
    const key = record.subject.toString();

    if (!latestRecords.has(key)) {
      latestRecords.set(key, record);
    }
  }

  // Kiểm tra môn chưa đạt
  const missingPrerequisites = prerequisites.filter((item) => {
    const latestRecord = latestRecords.get(
      item._id.toString()
    );

    return (
      !latestRecord ||
      latestRecord.isPassed !== true
    );
  });

  return {
    valid: missingPrerequisites.length === 0,

    missingPrerequisites: missingPrerequisites.map((item) => ({
      _id: item._id,
      subjectCode: item.subjectCode,
      subjectName: item.subjectName,
    })),
  };
};

// ======================================================
// THÊM MÔN HỌC VÀO KẾ HOẠCH
// ======================================================

const addPlannedCourse = async (studentId, studyPlanId, data) => {
  const { subject: subjectId, note = "" } = data;

  const student = await getStudent(studentId);
  const plan = await getStudentPlan(studentId, studyPlanId);

  if (plan.status === "completed" || plan.status === "cancelled") {
    throw createError(
      "Không thể thêm môn vào kế hoạch đã kết thúc"
    );
  }

  validateObjectId(subjectId, "Subject ID");

  const subject = await Subject.findById(subjectId);

  if (!subject) {
    throw createError("Không tìm thấy môn học", 404);
  }
  if (subject.status !== "active") throw createError("Không thể thêm môn đã ngừng hoạt động vào kế hoạch", 409);

  if (!student.curriculum) {
    throw createError(
      "Sinh viên chưa được gán chương trình đào tạo"
    );
  }

  // Kiểm tra môn học thuộc chương trình đào tạo
  const curriculumSubject = await CurriculumSubject.findOne({
    curriculum: student.curriculum,
    subject: subject._id,
  });

  if (!curriculumSubject) {
    throw createError(
      "Môn học không thuộc chương trình đào tạo của sinh viên"
    );
  }

  // Kiểm tra môn học đã có trong kế hoạch chưa
  const existingCourse = await PlannedCourse.findOne({
    studyPlan: plan._id,
    subject: subject._id,
  });

  if (existingCourse) {
    throw createError(
      "Môn học đã tồn tại trong kế hoạch này",
      409
    );
  }

  // Kiểm tra môn tiên quyết
  const prerequisiteResult = await checkPrerequisites(
    studentId,
    subject._id,
    student.curriculum
  );

  if (!prerequisiteResult.valid) {
    const names = prerequisiteResult.missingPrerequisites
      .map((item) => item.subjectName)
      .join(", ");

    throw createError(
      `Chưa hoàn thành môn tiên quyết: ${names}`
    );
  }

  // Giới hạn tín chỉ chưa được áp dụng
  const plannedCourse = await PlannedCourse.create({
    studyPlan: plan._id,
    subject: subject._id,
    creditsSnapshot: subject.credits,
    status: "planned",
    rejectionReason: "",
    note,
  });

  const totalPlannedCredits = await recalculatePlannedCredits(
    plan._id
  );

  return {
    plannedCourse,
    totalPlannedCredits,
  };
};

// Lấy danh sách môn học dự kiến
const getPlannedCourses = async (studentId, studyPlanId) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  return PlannedCourse.find({ studyPlan: plan._id })
    .populate("subject")
    .sort({ createdAt: 1 });
};

// Cập nhật trạng thái môn học dự kiến
const updatePlannedCourse = async (
  studentId,
  studyPlanId,
  plannedCourseId,
  data
) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  validateObjectId(plannedCourseId, "Planned Course ID");

  const course = await PlannedCourse.findOne({
    _id: plannedCourseId,
    studyPlan: plan._id,
  });

  if (!course) {
    throw createError(
      "Không tìm thấy môn học dự kiến",
      404
    );
  }

  const allowedStatuses = [
    "planned",
    "approved",
    "rejected",
    "cancelled",
  ];

  if (!allowedStatuses.includes(data.status)) {
    throw createError(
      "Trạng thái môn học không hợp lệ"
    );
  }

  if (
    data.status === "rejected" &&
    !data.rejectionReason?.trim()
  ) {
    throw createError(
      "Vui lòng nhập lý do từ chối môn học"
    );
  }

  course.status = data.status;

  course.rejectionReason =
    data.status === "rejected"
      ? data.rejectionReason.trim()
      : "";

  if (data.note !== undefined) {
    course.note = data.note;
  }

  await course.save();

  const totalPlannedCredits = await recalculatePlannedCredits(
    plan._id
  );

  return {
    plannedCourse: course,
    totalPlannedCredits,
  };
};

// Hủy môn học dự kiến
const removePlannedCourse = async (
  studentId,
  studyPlanId,
  plannedCourseId
) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  validateObjectId(plannedCourseId, "Planned Course ID");

  const course = await PlannedCourse.findOne({
    _id: plannedCourseId,
    studyPlan: plan._id,
  });

  if (!course) {
    throw createError(
      "Không tìm thấy môn học dự kiến",
      404
    );
  }

  // Không xóa cứng, chuyển sang trạng thái cancelled
  course.status = "cancelled";
  await course.save();

  const totalPlannedCredits = await recalculatePlannedCredits(
    plan._id
  );

  return {
    message: "Đã hủy môn học khỏi kế hoạch",
    totalPlannedCredits,
  };
};

// ======================================================
// 3. KIỂM TRA TRÙNG LỊCH
// ======================================================

const checkScheduleConflict = async (
  studentId,
  startTime,
  endTime,
  excludeEventId = null
) => {
  const start = new Date(startTime);
  const end = new Date(endTime);

  if (
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    throw createError(
      "Thời gian sự kiện không hợp lệ"
    );
  }

  const query = {
    student: studentId,
    status: "scheduled",
    startTime: { $lt: end },
    endTime: { $gt: start },
  };

  if (excludeEventId) {
    query._id = { $ne: excludeEventId };
  }

  const conflict = await ScheduleEvent.findOne(query);

  return {
    hasConflict: Boolean(conflict),
    conflictingEvent: conflict,
  };
};

// ======================================================
// 4. QUẢN LÝ CÔNG VIỆC
// ======================================================

// Tạo công việc
const createTask = async (studentId, studyPlanId, data) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  if (data.plannedCourse) {
    const course = await PlannedCourse.findOne({
      _id: data.plannedCourse,
      studyPlan: plan._id,
    });

    if (!course) {
      throw createError(
        "Môn học dự kiến không thuộc kế hoạch này"
      );
    }
  }

  return Task.create({
    student: studentId,
    studyPlan: plan._id,
    plannedCourse: data.plannedCourse || null,
    title: data.title,
    description: data.description || "",
    dueDate: data.dueDate,
    priority: data.priority || "medium",
    status: "todo",
  });
};

// Lấy danh sách công việc
const getTasks = async (studentId, studyPlanId) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  const tasks = await Task.find({
    student: studentId,
    studyPlan: plan._id,
  })
    .populate("plannedCourse")
    .sort({ dueDate: 1 });

  const now = new Date();

  return tasks.map((task) => {
    const taskObject = task.toObject();

    taskObject.isOverdue =
      task.status !== "completed" &&
      task.status !== "cancelled" &&
      task.dueDate < now;

    return taskObject;
  });
};

// Cập nhật công việc
const updateTask = async (
  studentId,
  studyPlanId,
  taskId,
  data
) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  validateObjectId(taskId, "Task ID");

  const task = await Task.findOne({
    _id: taskId,
    student: studentId,
    studyPlan: plan._id,
  });

  if (!task) {
    throw createError(
      "Không tìm thấy công việc",
      404
    );
  }

  if (task.source === "instructor") throw createError("Bài tập giảng viên chỉ được cập nhật tiến độ qua chức năng bài tập", 403);

  const allowedFields = [
    "title",
    "description",
    "dueDate",
    "priority",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (data[field] !== undefined) {
      task[field] = data[field];
    }
  });

  await task.save();

  return task;
};

// Xóa công việc
const deleteTask = async (studentId, studyPlanId, taskId) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  validateObjectId(taskId, "Task ID");

  const task = await Task.findOneAndDelete({
    _id: taskId,
    student: studentId,
    studyPlan: plan._id,
    source: { $ne: "instructor" },
  });

  if (!task) {
    throw createError(
      "Không tìm thấy công việc",
      404
    );
  }

  return {
    message: "Xóa công việc thành công",
  };
};

// ======================================================
// 5. QUẢN LÝ MỤC TIÊU HỌC TẬP
// ======================================================

// Tạo mục tiêu học tập
const createStudyGoal = async (studentId, studyPlanId, data) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  return StudyGoal.create({
    student: studentId,
    studyPlan: plan._id,
    goalName: data.goalName,
    description: data.description || "",
    goalType: data.goalType,
    targetValue: data.targetValue,
    currentValue: data.currentValue ?? 0,
    startDate: data.startDate,
    endDate: data.endDate,
    status: "active",
  });
};

// Lấy danh sách mục tiêu học tập
const getStudyGoals = async (studentId, studyPlanId) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  return StudyGoal.find({
    student: studentId,
    studyPlan: plan._id,
  }).sort({ createdAt: -1 });
};

// Cập nhật mục tiêu học tập
const updateStudyGoal = async (
  studentId,
  studyPlanId,
  goalId,
  data
) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  validateObjectId(goalId, "Goal ID");

  const goal = await StudyGoal.findOne({
    _id: goalId,
    student: studentId,
    studyPlan: plan._id,
  });

  if (!goal) {
    throw createError(
      "Không tìm thấy mục tiêu học tập",
      404
    );
  }

  const allowedFields = [
    "goalName",
    "description",
    "targetValue",
    "currentValue",
    "startDate",
    "endDate",
    "status",
  ];

  allowedFields.forEach((field) => {
    if (data[field] !== undefined) {
      goal[field] = data[field];
    }
  });

  await goal.save();

  return goal;
};

// Xóa mục tiêu học tập
const deleteStudyGoal = async (
  studentId,
  studyPlanId,
  goalId
) => {
  const plan = await getStudentPlan(studentId, studyPlanId);

  validateObjectId(goalId, "Goal ID");

  const goal = await StudyGoal.findOneAndDelete({
    _id: goalId,
    student: studentId,
    studyPlan: plan._id,
  });

  if (!goal) {
    throw createError(
      "Không tìm thấy mục tiêu học tập",
      404
    );
  }

  return {
    message: "Xóa mục tiêu học tập thành công",
  };
};

// =====================================================
// THONG KE TIEN DO KE HOACH HOC TAP
// =====================================================

const getStudyPlanSummary = async (
    studentId,
    studyPlanId
) => {
    const plan = await StudyPlan.findOne({
        _id: studyPlanId,
        student: studentId
    }).populate("semester");

    if (!plan) {
        const error = new Error(
            "Không tìm thấy kế hoạch học tập"
        );
        error.statusCode = 404;
        throw error;
    }

    const [goals, tasks, schedules, courses] =
        await Promise.all([
            StudyGoal.find({
                student: studentId,
                studyPlan: studyPlanId
            }).lean(),

            Task.find({
                student: studentId,
                studyPlan: studyPlanId
            }).lean(),

            ScheduleEvent.find({
                student: studentId,
                studyPlan: studyPlanId,
                eventType: "self_study"
            }).lean(),

            PlannedCourse.find({
                studyPlan: studyPlanId
            }).lean()
        ]);

    const now = new Date();

    const rate = (completed, total) =>
        total > 0
            ? Math.round(completed / total * 100)
            : 0;

    // Muc tieu

    const activeGoals = goals.filter(
        item => item.status !== "cancelled"
    );

    const completedGoals = activeGoals.filter(
        item => item.status === "completed"
    ).length;

    // Cong viec

    const activeTasks = tasks.filter(
        item => item.status !== "cancelled"
    );

    const completedTasks = activeTasks.filter(
        item => item.status === "completed"
    ).length;

    const overdueTasks = activeTasks.filter(
        item =>
            ["todo", "in_progress"].includes(item.status) &&
            new Date(item.dueDate) < now
    ).length;

    // Lich tu hoc

    const activeSchedules = schedules.filter(
        item => item.status !== "cancelled"
    );

    const completedSchedules = activeSchedules.filter(
        item => item.status === "completed"
    ).length;

    const upcomingSchedules = schedules.filter(
        item =>
            item.status === "scheduled" &&
            new Date(item.startTime) >= now
    ).length;

    // Dang ky hoc lai va cai thien

   const registrations = courses.filter(
    item =>
        [
            "retake",
            "improvement",
            "elective"
        ].includes(item.registrationType)
);

    const approvedRegistrations = registrations.filter(
        item => item.status === "approved"
    );

    const pendingRegistrations = registrations.filter(
        item => item.status === "pending"
    );

    const approvedCredits = courses
        .filter(item => item.status === "approved")
        .reduce(
            (sum, item) =>
                sum + Number(item.creditsSnapshot || 0),
            0
        );

    // Tien do tong the
    // Khong tinh yeu cau dang ky vao tien do hoan thanh

    const totalActivities =
        activeGoals.length +
        activeTasks.length +
        activeSchedules.length;

    const completedActivities =
        completedGoals +
        completedTasks +
        completedSchedules;

    return {
        plan: {
            _id: plan._id,
            planName: plan.planName,
            status: plan.status,
            semester: plan.semester,
            totalPlannedCredits: plan.totalPlannedCredits
        },

        goals: {
            total: goals.length,
            completed: completedGoals,

            active: goals.filter(
                item => item.status === "active"
            ).length,

            failed: goals.filter(
                item => item.status === "failed"
            ).length,

            completionRate: rate(
                completedGoals,
                activeGoals.length
            )
        },

        tasks: {
            total: tasks.length,
            completed: completedTasks,
            overdue: overdueTasks,

            todo: tasks.filter(
                item => item.status === "todo"
            ).length,

            inProgress: tasks.filter(
                item => item.status === "in_progress"
            ).length,

            aiTasks: tasks.filter(
                item => item.source === "ai"
            ).length,

            completionRate: rate(
                completedTasks,
                activeTasks.length
            )
        },

        schedules: {
            total: schedules.length,
            completed: completedSchedules,
            upcoming: upcomingSchedules,

            completionRate: rate(
                completedSchedules,
                activeSchedules.length
            )
        },

        registrations: {
            total: registrations.length,
            pending: pendingRegistrations.length,
            approved: approvedRegistrations.length,

            rejected: registrations.filter(
                item => item.status === "rejected"
            ).length,

            approvedCredits: approvedRegistrations.reduce(
                (sum, item) =>
                    sum + Number(item.creditsSnapshot || 0),
                0
            )
        },

        approvedCredits,

        progress: {
            totalActivities,
            completedActivities,

            remainingActivities:
                totalActivities - completedActivities,

            completionRate: rate(
                completedActivities,
                totalActivities
            )
        },

        calculatedAt: now.toISOString()
    };
};

// ======================================================
// EXPORT SERVICE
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
  recalculatePlannedCredits,
  checkPrerequisites,

  checkScheduleConflict,

  createTask,
  getTasks,
  updateTask,
  deleteTask,

  createStudyGoal,
  getStudyGoals,
  updateStudyGoal,
  deleteStudyGoal,

  getStudyPlanSummary,
};
