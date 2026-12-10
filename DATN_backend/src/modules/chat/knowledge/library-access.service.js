const Student = require("../../students/student-profile.model");
const Enrollment = require("../../attendance/models/course-enrollment.model");

async function studentDocumentQuery(userId) {
    const student = await Student.findOne({ user: userId }).select("_id").lean();
    if (!student) { const error = new Error("Không tìm thấy hồ sơ sinh viên"); error.statusCode = 404; throw error; }
    const enrollments = await Enrollment.find({ student: student._id, status: "enrolled" }).select("courseClass").lean();
    const ids = enrollments.map(row => row.courseClass);
    return { scope: "public", status: "active", processingStatus: "completed", $or: [{ courseClass: null }, { courseClass: { $in: ids } }] };
}
module.exports = { studentDocumentQuery };
