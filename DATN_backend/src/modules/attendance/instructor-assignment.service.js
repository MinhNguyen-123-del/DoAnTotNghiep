const mongoose = require("mongoose");
const CourseClass = require("./models/course-class.model");
const { validateInstructorAssignment } = require("./course-access.service");
const { audit } = require("../users/user.service");

const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
async function assignInstructor(req) {
    const classId = req.params.courseClassId, instructorId = req.body?.instructorId;
    if (![classId, instructorId].every(id => typeof id === "string" && /^[a-f\d]{24}$/i.test(id))) throw fail("Mã lớp hoặc giảng viên không hợp lệ");
    const course = await CourseClass.findById(classId).lean();
    if (!course) throw fail("Không tìm thấy lớp học phần", 404);
    if (!["planned", "ongoing"].includes(course.status)) throw fail("Không thể phân công lớp đã kết thúc hoặc bị hủy", 409);
    if (course.instructor) throw fail("Lớp đã có giảng viên phụ trách", 409);
    await validateInstructorAssignment({ ...course, instructor: new mongoose.Types.ObjectId(instructorId) });
    return audit(req, "course_class:instructor_assign", instructorId, async () => {
        const updated = await CourseClass.findOneAndUpdate({ _id: classId, instructor: null, status: course.status, administrativeClass: course.administrativeClass }, { $set: { instructor: instructorId } }, { returnDocument: "after", runValidators: true }).select("_id classCode name instructor status").lean();
        if (!updated) throw fail("Lớp đã thay đổi hoặc đã được phân công; vui lòng tải lại", 409);
        return { result: updated, metadata: { courseClassId: classId } };
    });
}
module.exports = { assignInstructor };
