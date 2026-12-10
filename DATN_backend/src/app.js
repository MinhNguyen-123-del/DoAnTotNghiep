const express = require("express");
const cors = require("cors");

const ENV = require("./config/environment");

// =====================================================
// 1. IMPORT ROUTES
// =====================================================
const notificationRoutes = require(
    "./modules/notifications/notification.routes"
);
const examScheduleRoutes = require(
    "./modules/academic/exam-schedule/exam-schedule.routes"
);
const academicGradingRoutes = require(
    "./modules/academic/academic-grading.routes"
);
// Authentication
const authRoutes = require("./modules/auth/auth.routes");

// Users
const userRoutes = require("./modules/users/user.routes");
const advisorRoutes = require(
    "./modules/users/advisor.routes"
);
// Students
const studentRoutes = require("./modules/students/student.routes");

// Academic
const academicRoutes = require("./modules/academic/academic.routes");

const academicLeaveRoutes = require(
    "./modules/academic/leave/academic-leave.routes"
);

const studentSemesterProgressRoutes = require(
    "./modules/academic/student-semester-progress.routes"
);

// Curriculum
const curriculumRoutes = require(
    "./modules/curriculums/curriculum.routes"
);

const curriculumSemesterPlanRoutes = require(
    "./modules/curriculums/curriculum-semester-plan.routes"
);

// Study Plans
const studyPlanRoutes = require(
    "./modules/study-plans/study-plan.routes"
);

// Attendance
const attendanceRoutes = require(
    "./modules/attendance/attendance.routes"
);

// Classrooms
const classroomRoutes = require(
    "./modules/attendance/classroom.routes"
);

// Course Schedules
const courseScheduleRoutes = require(
    "./modules/attendance/schedule/course-schedule.routes"
);

// Administrative Classes
const administrativeClassRoutes = require(
    "./modules/administrative-class/administrative-class.routes"
);

// Administrative Class Students
const administrativeClassStudentRoutes = require(
    "./modules/administrative-class/administrative-class-student.routes"
);

// Analytics
const analyticsRoutes = require(
    "./modules/analytics/analytics.routes"
);

// Chat
const chatRoutes = require(
    "./modules/chat/chat.routes"
);

// Knowledge
const knowledgeRoutes = require(
    "./modules/chat/knowledge/knowledge.routes"
);

// =====================================================
// 2. INITIALIZE EXPRESS
// =====================================================

const app = express();

// =====================================================
// 3. GLOBAL MIDDLEWARES
// =====================================================

// CORS
app.use(
    cors({
        origin: ENV.CLIENT_URL,
        credentials: true
    })
);

// JSON Body
app.use(express.json());

// URL Encoded Body
app.use(express.urlencoded({ extended: true }));

// =====================================================
// 4. HEALTH CHECK
// =====================================================

app.get("/", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "DATN Backend API is running"
    });
});

// =====================================================
// 5. REGISTER API ROUTES
// =====================================================

// Authentication
app.use("/api/auth", authRoutes);
app.use("/api/admin", require("./modules/admin/admin.routes"));

// Users
app.use("/api/users", userRoutes);

// Students
app.use("/api/students", studentRoutes);
//advisor
app.use("/api/advisors", advisorRoutes);
// Academic
app.use("/api/academic", academicRoutes);

app.use(
    "/api/academic/leaves",
    academicLeaveRoutes
);

app.use(
    "/api/academic/student-semester-progresses",
    studentSemesterProgressRoutes
);
//
app.use("/api/notifications", notificationRoutes);
app.use("/api/exam-schedules", examScheduleRoutes);
// Curriculum
app.use("/api/curriculums", curriculumRoutes);

app.use(
    "/api/curriculum-semester-plans",
    curriculumSemesterPlanRoutes
);

// Study Plans
app.use("/api/study-plans", require("./modules/study-plans/assignment-files.routes"));
app.use("/api/study-plans", require("./modules/study-plans/instructor-task.routes"));
app.use("/api/study-plans", studyPlanRoutes);

// Attendance
app.use("/api/attendance", attendanceRoutes);

// Classrooms
app.use("/api/classrooms", classroomRoutes);

// Course Schedules
app.use("/api/course-schedules", courseScheduleRoutes);

// Administrative Classes
app.use(
    "/api/administrative-classes",
    administrativeClassRoutes
);

// Administrative Class Students
app.use(
    "/api/administrative-classes",
    administrativeClassStudentRoutes
);
app.use("/api/academic", academicGradingRoutes);

app.use("/api/academic", academicRoutes);
// Analytics
app.use("/api/analytics", analyticsRoutes);

// Chat
app.use("/api/chat", chatRoutes);

// Knowledge
app.use("/api/knowledge", knowledgeRoutes);
app.use("/api/library", require("./modules/chat/knowledge/library.routes"));
app.use("/api/instructor-library", require("./modules/chat/knowledge/instructor-library.routes"));
// =====================================================
// 6. HANDLE UNKNOWN API
// =====================================================

app.use((req, res) => {
    return res.status(404).json({
        success: false,
        message: "API không tồn tại"
    });
});

// =====================================================
// 7. GLOBAL ERROR HANDLER
// =====================================================

app.use((error, req, res, next) => {
    console.error("Server Error:", error);

    const response = {
        success: false,
        message: error.message || "Lỗi máy chủ"
    };

    if (error.details) {
        response.details = error.details;
    }

    return res.status(error.statusCode || 500).json(response);
}); 
// =====================================================
// 8. EXPORT APP
// =====================================================

module.exports = app;
