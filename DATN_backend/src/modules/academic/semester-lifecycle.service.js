const mongoose = require('mongoose');
const { randomUUID } = require('node:crypto');
const Semester = require('./models/semester.model');
const CourseClass = require('../attendance/models/course-class.model');
const AcademicRecord = require('./models/academic-record.model');
const StudentProgress = require('./models/student-semester-progress.model');
const StudyPlan = require('../study-plans/models/study-plan.model');
const AcademicAlert = require('../analytics/academic-alert.model');
const Audit = require('../system/models/audit-log.model');
const CohortSemester = require('./cohort-semester.model');
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });

async function withSemesterLock(id, operation, { deleted = false } = {}) {
    if (!mongoose.isValidObjectId(id)) throw fail('Mã học kỳ không hợp lệ');
    const token = randomUUID();
    const locked = await Semester.findOneAndUpdate({ _id: id, isDeleted: deleted ? true : { $ne: true }, operationLock: null }, { $set: { operationLock: token } }, { returnDocument: 'after', timestamps: false }).select('+operationLock');
    if (!locked) {
        const exists = await Semester.exists({ _id: id, isDeleted: deleted ? true : { $ne: true } });
        throw exists ? fail('Học kỳ đang được xử lý, vui lòng thử lại', 409) : fail(deleted ? 'Không tìm thấy học kỳ trong thùng rác' : 'Học kỳ không tồn tại hoặc đã bị xóa', 404);
    }
    try { return await operation(locked); }
    finally { await Semester.updateOne({ _id: id, operationLock: token }, { $set: { operationLock: null } }, { timestamps: false }); }
}
async function audit(req, action, semester, operation) {
    const entry = await Audit.create({ actor: req.user.userId, actorRole: 'admin', action, resource: 'Semester', resourceId: semester._id, outcome: 'failure', metadata: { semesterCode: semester.semesterCode } });
    const result = await operation();
    await Audit.updateOne({ _id: entry._id }, { $set: { outcome: 'success' } });
    return result;
}
async function remove(id, req) {
    return withSemesterLock(id, async semester => audit(req, 'semester:soft_delete', semester, async () => {
        const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
        const start = semester.startDate?.toISOString().slice(0, 10);
        const end = semester.endDate?.toISOString().slice(0, 10);
        if (semester.status === 'ongoing' || (semester.status !== 'cancelled' && start && end && start <= today && today <= end)) throw fail('Không thể xóa học kỳ đang diễn ra', 409);
        if (await CohortSemester.exists({ semester: id })) throw fail('Không thể xóa học kỳ thực tế vì đang được liên kết với học kỳ của khóa', 409);
        const linked = await Promise.all([CourseClass.exists({ semester: id }), AcademicRecord.exists({ semester: id }), StudentProgress.exists({ semester: id }), StudyPlan.exists({ semester: id }), AcademicAlert.exists({ semester: id })]);
        const kinds = ['lớp học phần (bao gồm lịch thi)', 'kết quả học tập', 'tiến độ học kỳ', 'kế hoạch học tập', 'cảnh báo học vụ'];
        const usedBy = kinds.filter((_, index) => linked[index]);
        if (usedBy.length) throw fail(`Không thể xóa học kỳ vì đã có dữ liệu liên quan: ${usedBy.join(', ')}`, 409);
        const result = await Semester.findOneAndUpdate({ _id: id, operationLock: semester.operationLock, isDeleted: { $ne: true }, status: { $ne: 'ongoing' } }, { $set: { isDeleted: true, deletedAt: new Date(), deletedBy: req.user.userId } }, { returnDocument: 'after' }).select('-operationLock').lean();
        if (!result) throw fail('Học kỳ đã thay đổi, vui lòng thử lại', 409);
        return result;
    }));
}
async function restore(id, req) {
    return withSemesterLock(id, async semester => audit(req, 'semester:restore', semester, async () => {
        try { await semester.validate(); }
        catch (error) {
            if (error.name === 'ValidationError') throw fail(`Không thể khôi phục học kỳ không hợp lệ: ${error.message}`, 409);
            throw error;
        }
        if (await Semester.exists({ _id: { $ne: id }, semesterCode: semester.semesterCode })) throw fail('Mã học kỳ đã được sử dụng', 409);
        try {
            const result = await Semester.findOneAndUpdate({ _id: id, operationLock: semester.operationLock, isDeleted: true }, { $set: { isDeleted: false, deletedAt: null, deletedBy: null } }, { returnDocument: 'after', runValidators: true }).select('-operationLock').lean();
            if (!result) throw fail('Học kỳ đã thay đổi, vui lòng thử lại', 409);
            return result;
        } catch (error) { if (error.code === 11000) throw fail('Mã học kỳ đã được sử dụng', 409); throw error; }
    }), { deleted: true });
}
module.exports = { withSemesterLock, remove, restore };
