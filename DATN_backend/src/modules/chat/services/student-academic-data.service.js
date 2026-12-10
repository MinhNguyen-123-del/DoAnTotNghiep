const Enrollment = require("../../attendance/models/course-enrollment.model");
const CourseClass = require("../../attendance/models/course-class.model");
const Session = require("../../attendance/models/course-session.model");
const Exam = require("../../academic/exam-schedule/exam-schedule.model");
const Attendance = require("../../attendance/models/attendance-record.model");
const Schedule = require("../../study-plans/models/schedule-event.model");
const plans = require("../../study-plans/study-plan.service");
const registration = require("../../study-plans/study-registration.service");
const elective = require("../../study-plans/study-elective.service");
const academic = require("../../academic/academic.service");

// Các truy vấn lớp chính thức luôn bắt đầu từ ghi danh hợp lệ của sinh viên.
async function getStudentAcademicData(studentId, question) {
    const ids = await Enrollment.distinct("courseClass", { student: studentId, status: "enrolled" });
    const classes = await CourseClass.find({ _id: { $in: ids }, status: { $ne: "cancelled" } }).select("name subject semester status").populate("subject", "subjectCode subjectName credits").populate("semester", "semesterName academicYear startDate endDate status").lean();
    const classIds = classes.map(item => item._id);
    const result = { classes, evaluatedAt: new Date().toISOString(), timezone: "Asia/Ho_Chi_Minh", interpretation: "Lớp lấy từ ghi danh hợp lệ; sessionDate là ngày học, startTime/endTime là giờ Việt Nam; startAt/endAt là thời điểm ISO. Mục unavailable là lỗi tải, mảng rỗng là chưa có dữ liệu. truncated=true nghĩa là danh sách chưa đầy đủ." };
    if (/gpa|diem trung binh|tin chi tich luy/.test(question)) {
        try { result.academicSummary = (await academic.getAcademicSummary(studentId)).academic; }
        catch { result.academicSummary = { unavailable: true, reason: "Không tải được kết quả học tập." }; }
    }
    const selection = /lich hoc|thoi khoa bieu|hom nay hoc|ngay mai hoc|hoc mon gi/.test(question);
    if (selection) {
        const filter = { courseClass: { $in: classIds }, status: { $in: ["scheduled", "completed"] } };
        const [rows, total] = await Promise.all([Session.find(filter).select("courseClass sessionDate startTime endTime shift classroom status").populate("classroom", "roomCode building").sort({ sessionDate: -1 }).limit(500).lean(), Session.countDocuments(filter)]);
        result.classesSchedule = { total, returned: rows.length, truncated: total > rows.length, sessions: rows };
    }
    if (/lich thi|lich kiem tra/.test(question)) {
        const filter = { courseClass: { $in: classIds }, status: { $ne: "cancelled" } };
        const [rows, total] = await Promise.all([Exam.find(filter).select("courseClass startAt endAt room location examType status").sort({ startAt: -1 }).limit(500).lean(), Exam.countDocuments(filter)]);
        result.exams = { total, returned: rows.length, truncated: total > rows.length, schedules: rows };
    }
    if (/chuyen can|diem danh/.test(question)) {
        const sessionIds = await Session.distinct("_id", { courseClass: { $in: classIds }, status: { $ne: "cancelled" } });
        const filter = { student: studentId, courseSession: { $in: sessionIds } };
        const [rows, total] = await Promise.all([Attendance.find(filter).select("courseSession status").populate({ path: "courseSession", select: "courseClass sessionDate" }).limit(1000).lean(), Attendance.countDocuments(filter)]);
        result.attendance = { total, returned: rows.length, truncated: total > rows.length, records: rows };
    }
    if (/lich tu hoc|tu hoc/.test(question)) {
        const filter = { student: studentId, eventType: "self_study", status: { $ne: "cancelled" } };
        const [rows, total] = await Promise.all([Schedule.find(filter).select("title startTime endTime location status").sort({ startTime: -1 }).limit(500).lean(), Schedule.countDocuments(filter)]);
        result.selfStudy = { total, returned: rows.length, truncated: total > rows.length, events: rows };
    }
    if (/tu chon|dang ky mon|dang ky hoc phan/.test(question)) {
        try { result.electiveCandidates = await elective.getElectiveCandidates(studentId); }
        catch { result.electiveCandidates = { unavailable: true, reason: "Không tải được danh sách tự chọn theo CTĐT." }; }
        try { const allPlans = await plans.getStudyPlans(studentId); result.registrations = (await Promise.all(allPlans.map(plan => registration.getRegistrations(studentId, plan._id)))).flat(); }
        catch { result.registrations = { unavailable: true, reason: "Không tải được đăng ký học phần." }; }
    }
    return result;
}
module.exports = { getStudentAcademicData };
