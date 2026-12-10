const express = require("express");

const router = express.Router();

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const StudentProfile = require(
    "./student-profile.model"
);

const CourseEnrollment = require(
    "../attendance/models/course-enrollment.model"
);

const CourseClass = require(
    "../attendance/models/course-class.model"
);

const CourseSession = require(
    "../attendance/models/course-session.model"
);

const ExamSchedule = require(
    "../academic/exam-schedule/exam-schedule.model"
);
const CohortSemester = require("../academic/cohort-semester.model");
const mongoose = require("mongoose");

// =====================================================
// 1. KIỂM TRA QUYỀN SINH VIÊN
// =====================================================

router.use(authenticate);

router.use((req, res, next) => {
    if (req.user.role !== "student") {
        return res.status(403).json({
            success: false,
            message: "Chỉ sinh viên có thể xem lịch cá nhân"
        });
    }

    next();
});

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

const getStudentProfile = async (userId) => {
    const student = await StudentProfile.findOne({
        user: userId
    })
        .select("_id studentCode curriculumVersion")
        .lean();

    if (!student) {
        const error = new Error(
            "Không tìm thấy hồ sơ sinh viên"
        );

        error.statusCode = 404;

        throw error;
    }

    return student;
};

// Lấy lớp học phần sinh viên đang đăng ký

const getEnrolledCourseClassIds = async (
    studentId
) => {
    const enrolledIds =
        await CourseEnrollment.distinct(
            "courseClass",
            {
                student: studentId,
                status: "enrolled"
            }
        );

    // Loại bỏ các lớp học phần đã bị hủy

    return CourseClass.distinct("_id", {
        _id: {
            $in: enrolledIds
        },

        status: {
            $ne: "cancelled"
        }
    });
};

// Lấy ngày và giờ hiện tại theo giờ Việt Nam

const getVietnamDateTime = () => {
    const parts = new Intl.DateTimeFormat(
        "en-GB",
        {
            timeZone: "Asia/Ho_Chi_Minh",
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit",
            hourCycle: "h23"
        }
    ).formatToParts(new Date());

    const values = Object.fromEntries(
        parts.map(item => [
            item.type,
            item.value
        ])
    );

    return {
        date:
            `${values.year}-${values.month}-${values.day}`,

        time:
            `${values.hour}:${values.minute}`
    };
};

// Giới hạn số lượng dữ liệu

const getLimit = (value) => {
    return Math.min(
        100,
        Math.max(
            1,
            Number.parseInt(value, 10) || 5
        )
    );
};

// Chỉ dùng lớp đã ghi danh và có liên kết CTĐT/học kỳ rõ ràng. Lớp cũ thiếu
// cohortSemester không được suy đoán là thuộc phiên bản nào.
const getStudentCourses = async (student) => {
    const enrollments = await CourseEnrollment.find({ student: student._id, status: "enrolled" })
        .populate({ path: "courseClass", match: { status: { $ne: "cancelled" } }, populate: [
            { path: "subject", select: "subjectCode subjectName credits" },
            { path: "semester", select: "semesterCode semesterName academicYear startDate endDate status" },
            { path: "instructor", select: "fullName email" },
            { path: "cohortSemester", populate: { path: "curriculumVersion", select: "versionCode name cohort" } }
        ] })
        .lean();
    return enrollments.map(item => item.courseClass).filter(course =>
        course && course.cohortSemester &&
        String(course.cohortSemester.curriculumVersion?._id || course.cohortSemester.curriculumVersion) === String(student.curriculumVersion)
    );
};

router.get("/semesters", async (req, res, next) => {
    try {
        const student = await StudentProfile.findOne({ user: req.user.userId }).select("_id curriculumVersion").lean();
        if (!student) { const error = new Error("Không tìm thấy hồ sơ sinh viên"); error.statusCode = 404; throw error; }
        if (!student.curriculumVersion) return res.json({ success: true, data: [] });
        const courses = await getStudentCourses(student);
        const links = await CohortSemester.find({ curriculumVersion: student.curriculumVersion, isDeleted: { $ne: true } }).populate("semester", "semesterCode semesterName academicYear startDate endDate status").lean();
        const ids = courses.map(course => course._id);
        const [sessions, exams] = await Promise.all([
            CourseSession.find({ courseClass: { $in: ids }, status: { $ne: "cancelled" } }).select("courseClass").lean(),
            ExamSchedule.find({ courseClass: { $in: ids }, status: { $ne: "cancelled" } }).select("courseClass").lean()
        ]);
        const sessionsByClass = new Map(); sessions.forEach(item => sessionsByClass.set(String(item.courseClass), (sessionsByClass.get(String(item.courseClass)) || 0) + 1));
        const examsByClass = new Map(); exams.forEach(item => examsByClass.set(String(item.courseClass), (examsByClass.get(String(item.courseClass)) || 0) + 1));
        const grouped = new Map();
        for (const link of links) {
            if (link.semester) grouped.set(String(link.semester._id), { semester: { ...link.semester, semesterNumber: link.semesterNumber }, courses: [], stats: { courses: 0, credits: 0, sessions: 0, exams: 0 } });
        }
        for (const course of courses) {
            const semester = course.semester;
            if (!semester) continue;
            const key = String(semester._id);
            if (!grouped.has(key)) grouped.set(key, { semester: { ...semester, semesterNumber: course.cohortSemester.semesterNumber }, courses: [], stats: { courses: 0, credits: 0, sessions: 0, exams: 0 } });
            const group = grouped.get(key);
            const sessionCount = sessionsByClass.get(String(course._id)) || 0;
            const examCount = examsByClass.get(String(course._id)) || 0;
            group.courses.push({ ...course, scheduledSessions: sessionCount, scheduledExams: examCount });
            group.stats.courses += 1; group.stats.credits += Number(course.subject?.credits || 0); group.stats.sessions += sessionCount; group.stats.exams += examCount;
        }
        return res.json({ success: true, data: [...grouped.values()].sort((a, b) => new Date(b.semester.startDate) - new Date(a.semester.startDate)) });
    } catch (error) { next(error); }
});

// =====================================================
// 3. LẤY LỊCH HỌC SẮP TỚI
// =====================================================

router.get(
    "/classes",

    async (req, res, next) => {
        try {

            const student =
                await getStudentProfile(
                    req.user.userId
                );

            const courseClassIds =
                await getEnrolledCourseClassIds(
                    student._id
                );

            const semesterId = req.query.semester;
            if (semesterId !== undefined && !mongoose.isValidObjectId(semesterId)) { const error = new Error("Học kỳ không hợp lệ"); error.statusCode = 400; throw error; }
            const courseFilter = semesterId ? (await getStudentCourses(student)).filter(course => String(course.semester?._id) === String(semesterId)).map(course => course._id) : courseClassIds;

            const now = getVietnamDateTime();

            const today = new Date(
                `${now.date}T00:00:00.000Z`
            );

            const limit =
                getLimit(req.query.limit);

            const filter = {

                courseClass: { $in: courseFilter },

                status: semesterId ? { $in: ["scheduled", "completed"] } : "scheduled",

                // Chỉ lấy các buổi học chưa bắt đầu

                ...(semesterId ? {} : { $or: [
                    {
                        sessionDate: {
                            $gt: today
                        }
                    },
                    {
                        sessionDate: today,

                        startTime: {
                            $gte: now.time
                        }
                    }
                ] })
            };

            const [schedules, total] =
                await Promise.all([

                    CourseSession.find(filter)

                        .populate({
                            path: "courseClass",

                            select:
                                "classCode name subject semester",

                            populate: [
                                {
                                    path: "subject",

                                    select:
                                        "subjectCode subjectName"
                                },
                                {
                                    path: "semester",

                                    select:
                                        "semesterCode semesterName"
                                }
                            ]
                        })

                        .populate(
                            "classroom",
                            "roomCode building"
                        )

                        .sort({
                            sessionDate: 1,
                            startTime: 1,
                            _id: 1
                        })

                        .skip(semesterId ? (Math.max(1, Number.parseInt(req.query.page, 10) || 1) - 1) * limit : 0)

                        .limit(limit)

                        .lean(),

                    CourseSession.countDocuments(
                        filter
                    )

                ]);

            return res.status(200).json({
                success: true,

                studentId: student._id,

                total,

                data: schedules
            });

        } catch (error) {
            next(error);
        }
    }
);

// =====================================================
// 4. LẤY LỊCH THI SẮP TỚI
// =====================================================

router.get(
    "/exams",

    async (req, res, next) => {
        try {

            const student =
                await getStudentProfile(
                    req.user.userId
                );

            const courseClassIds =
                await getEnrolledCourseClassIds(
                    student._id
                );

            const semesterId = req.query.semester;
            if (semesterId !== undefined && !mongoose.isValidObjectId(semesterId)) { const error = new Error("Học kỳ không hợp lệ"); error.statusCode = 400; throw error; }
            const courseFilter = semesterId ? await CourseClass.distinct("_id", { _id: { $in: courseClassIds }, semester: semesterId }) : courseClassIds;

            const limit =
                getLimit(req.query.limit);

            const filter = {

                courseClass: { $in: courseFilter },

                // Không lấy lịch thi đã bị hủy

                status: {
                    $ne: "cancelled"
                },

                // Chỉ lấy lịch thi chưa bắt đầu

                ...(semesterId ? {} : { startAt: { $gte: new Date() } })
            };

            const [schedules, total] =
                await Promise.all([

                    ExamSchedule.find(filter)

                        .populate({
                            path: "courseClass",

                            select:
                                "classCode name subject semester",

                            populate: [
                                {
                                    path: "subject",

                                    select:
                                        "subjectCode subjectName"
                                },
                                {
                                    path: "semester",

                                    select:
                                        "semesterCode semesterName"
                                }
                            ]
                        })

                        .sort({
                            startAt: 1,
                            _id: 1
                        })

                        .limit(limit)

                        .lean(),

                    ExamSchedule.countDocuments(
                        filter
                    )

                ]);

            return res.status(200).json({
                success: true,

                studentId: student._id,

                total,

                data: schedules
            });

        } catch (error) {
            next(error);
        }
    }
);

// =====================================================
// 5. EXPORT ROUTER
// =====================================================

module.exports = router;
