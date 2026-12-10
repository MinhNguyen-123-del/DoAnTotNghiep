const mongoose = require('mongoose');
const User = require('../users/user.model');
const Faculty = require('../curriculums/faculty.model');
const Major = require('../curriculums/major.model');
const AdministrativeClass = require('../administrative-class/administrative-class.model');
const Subject = require('../academic/models/subject.model');
const Curriculum = require('../curriculums/curriculum.model');
const Semester = require('../academic/models/semester.model');
const Student = require('../students/student-profile.model');
const CourseClass = require('../attendance/models/course-class.model');
const Enrollment = require('../attendance/models/course-enrollment.model');
const Record = require('../academic/models/academic-record.model');
const Alert = require('../analytics/academic-alert.model');
const Audit = require('../system/models/audit-log.model');
const Role = require('../system/models/role.model');
const Permission = require('../system/models/permission.model');
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const id = (value) => { if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw fail('ObjectId không hợp lệ'); return new mongoose.Types.ObjectId(value); };
const grouped = (model, match, field) => model.aggregate([{ $match: match }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }, { $sort: { _id: 1 } }]);
const enumCounts = (rows, keys) => Object.fromEntries(keys.map(key => [key, rows.find(row => row._id === key)?.count || 0]));

async function dashboard(query) {
    const semester = query.semester === undefined ? null : id(query.semester);
    if (semester && !await Semester.exists({ _id: semester, isDeleted: { $ne: true } })) throw fail('Không tìm thấy học kỳ', 404);
    const scoped = semester ? { semester } : {};
    const [users, roles, states, unverified, faculties, majors, classes, subjects, curriculums, semesters, students, courseStates, noInstructor, noGrading, emptyClasses, records, complete, alerts, severity, atRisk, byFaculty, byMajor, recent] = await Promise.all([
        User.countDocuments(), grouped(User, {}, 'role'), grouped(User, {}, 'status'), User.countDocuments({ isVerified: { $ne: true } }),
        Faculty.countDocuments(), Major.countDocuments(), AdministrativeClass.countDocuments(), Subject.countDocuments(), Curriculum.countDocuments(), Semester.countDocuments({ isDeleted: { $ne: true } }), Student.countDocuments(),
        grouped(CourseClass, scoped, 'status'), CourseClass.countDocuments({ ...scoped, instructor: null }), CourseClass.countDocuments({ ...scoped, $or: [{ gradingComponents: { $size: 0 } }, { gradingComponents: { $exists: false } }] }),
        CourseClass.aggregate([{ $match: scoped }, { $lookup: { from: Enrollment.collection.name, let: { classId: '$_id' }, pipeline: [{ $match: { status: 'enrolled', $expr: { $eq: ['$courseClass', '$$classId'] } } }, { $limit: 1 }], as: 'enrollments' } }, { $match: { 'enrollments.0': { $exists: false } } }, { $count: 'count' }]),
        grouped(Record, scoped, 'status'), Record.countDocuments({ ...scoped, status: 'pending', 'componentScores.0': { $exists: true }, componentScores: { $not: { $elemMatch: { $or: [{ score: null }, { score: { $not: { $type: 'number' } } }, { score: { $lt: 0 } }, { score: { $gt: 10 } }] } } } }),
        grouped(Alert, { ...scoped, status: 'active' }, 'type'), grouped(Alert, { ...scoped, status: 'active' }, 'severity'), Alert.aggregate([{ $match: { ...scoped, status: 'active', student: { $ne: null } } }, { $group: { _id: '$student' } }, { $count: 'count' }]),
        grouped(Student, {}, 'faculty.code'), grouped(Student, {}, 'major.code'), recentAudit(5)
    ]);
    const userRoles = enumCounts(roles, ['admin','student','advisor','instructor']);
    const classStatus = enumCounts(courseStates, ['planned','ongoing','completed','cancelled']);
    const recordStatus = enumCounts(records, ['pending','confirmed','rejected','cancelled']);
    return { semester: semester || null, users: { total: users, byRole: userRoles, byStatus: enumCounts(states, ['active','inactive','locked']), unverified }, education: { faculties, majors, administrativeClasses: classes, subjects, curriculums, semesters, students }, courseClasses: { total: courseStates.reduce((n,x) => n+x.count,0), byStatus: classStatus, noInstructor, noEnrollment: emptyClasses[0]?.count || 0, noGrading }, academicRecords: { byStatus: recordStatus, pendingCompleteComponents: complete }, alerts: { total: alerts.reduce((n,x) => n+x.count,0), byType: alerts, bySeverity: enumCounts(severity, ['low','medium','high']), studentsAtRisk: atRisk[0]?.count || 0 }, charts: { studentsByFaculty: byFaculty, studentsByMajor: byMajor, usersByRole: userRoles, courseClassesByStatus: classStatus, alertsByType: alerts, academicRecordsByStatus: recordStatus }, recentActivities: recent };
}

// Metadata cũ có thể chứa bí mật, do đó chỉ trả các trường có cấu trúc an toàn.
const auditFields = '_id actor actorRole action resource resourceId targetStudent outcome createdAt updatedAt';
async function recentAudit(limit) { return Audit.find().select(auditFields).sort({ createdAt: -1, _id: -1 }).limit(limit).lean(); }
async function listAudit(query) {
    const page = query.page === undefined ? 1 : Number(query.page), limit = query.limit === undefined ? 20 : Number(query.limit);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) throw fail('Phân trang không hợp lệ');
    const filter = {};
    if (query.actor !== undefined) filter.actor = id(query.actor);
    if (query.resourceId !== undefined) filter.resourceId = id(query.resourceId);
    for (const key of ['action', 'resource']) if (query[key] !== undefined) { if (typeof query[key] !== 'string' || !query[key].trim() || query[key].length > 100) throw fail('Bộ lọc không hợp lệ'); filter[key] = query[key].trim(); }
    if (query.from || query.to) { filter.createdAt = {}; for (const [key, op] of [['from','$gte'],['to','$lte']]) if (query[key]) { const date = new Date(query[key]); if (Number.isNaN(date.valueOf())) throw fail('Thời gian không hợp lệ'); filter.createdAt[op] = date; } if (filter.createdAt.$gte > filter.createdAt.$lte) throw fail('Khoảng thời gian không hợp lệ'); }
    const [items,total] = await Promise.all([Audit.find(filter).select(auditFields).sort({ createdAt: -1, _id: -1 }).skip((page-1)*limit).limit(limit).lean(), Audit.countDocuments(filter)]);
    return { items,total,page,limit,totalPages: Math.ceil(total/limit) };
}
async function auditDetail(value) { const item = await Audit.findById(id(value)).select(auditFields).lean(); if (!item) throw fail('Không tìm thấy nhật ký',404); return item; }
async function roles() { return Role.find().populate('permissions', 'code name description module action status').sort({ code: 1 }).lean(); }
async function permissions() { return Permission.find().sort({ code: 1 }).lean(); }
module.exports = { dashboard, listAudit, auditDetail, recentAudit, roles, permissions };
