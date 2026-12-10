const mongoose = require("mongoose");
const User = require("./user.model");
const Faculty = require("../curriculums/faculty.model");
const CourseClass = require("../attendance/models/course-class.model");
const AuditLog = require("../system/models/audit-log.model");
const StudentProfile = require("../students/student-profile.model");
const AdministrativeClass = require("../administrative-class/administrative-class.model");

const PUBLIC_FIELDS = "_id email role faculty status isVerified staffVerified lastLogin createdAt updatedAt";
const ROLES = ["admin", "advisor", "instructor", "student"];
const STATUSES = ["active", "inactive", "locked"];
const error = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validateId = (id, label) => { if (typeof id !== "string" || !/^[a-f\d]{24}$/i.test(id)) throw error(`${label} không hợp lệ`); };
const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function audit(req, action, targetId, execute) {
    // Ghi trước sự kiện không thành công; không thực hiện thay đổi nếu không ghi được audit.
    const log = await AuditLog.create({ actor: req.user.userId, actorRole: "admin", action, resource: "user", resourceId: targetId || null, outcome: "failure", ipAddress: req.ip || "" });
    const { result, metadata = {}, resourceId } = await execute();
    await AuditLog.updateOne({ _id: log._id }, { $set: { outcome: "success", metadata, ...(resourceId ? { resourceId } : {}) } });
    return result;
}

async function listUsers(query, forcedRole) {
    const page = query.page === undefined ? 1 : Number(query.page);
    const limit = query.limit === undefined ? 20 : Number(query.limit);
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 || page > 100000) throw error("Phân trang không hợp lệ");
    const filter = {};
    if (forcedRole) filter.role = forcedRole;
    else if (query.role !== undefined) { if (typeof query.role !== "string" || !ROLES.includes(query.role)) throw error("Vai trò không hợp lệ"); filter.role = query.role; }
    if (query.status !== undefined) { if (typeof query.status !== "string" || !STATUSES.includes(query.status)) throw error("Trạng thái không hợp lệ"); filter.status = query.status; }
    if (query.faculty !== undefined) { validateId(query.faculty, "Mã khoa"); filter.faculty = query.faculty; }
    if (query.isVerified !== undefined) { if (!["true", "false"].includes(query.isVerified)) throw error("isVerified phải là true hoặc false"); filter.isVerified = query.isVerified === "true"; }
    if (query.email !== undefined) { if (typeof query.email !== "string" || query.email.length > 254) throw error("Email tìm kiếm không hợp lệ"); const email = query.email.trim(); if (email) filter.email = { $regex: escapeRegex(email), $options: "i" }; }
    const [items, total] = await Promise.all([User.find(filter).select(PUBLIC_FIELDS).populate("faculty", "facultyCode name status").sort({ email: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(), User.countDocuments(filter)]);
    const ids = items.map(item => item._id);
    const [profiles, courseCounts, advisorClasses] = await Promise.all([
        StudentProfile.find({ user: { $in: ids } }).select("user studentCode fullName administrativeClass").populate("administrativeClass", "classCode className").lean(),
        CourseClass.aggregate([{ $match: { instructor: { $in: ids } } }, { $group: { _id: "$instructor", count: { $sum: 1 } } }]),
        AdministrativeClass.find({ homeroomTeacher: { $in: ids } }).select("homeroomTeacher classCode className").lean()
    ]);
    const enriched = items.map(item => ({ ...item, ...(item.role === "student" ? { studentProfile: profiles.find(p => String(p.user) === String(item._id)) || null } : {}), ...(item.role === "instructor" ? { courseClassCount: courseCounts.find(c => String(c._id) === String(item._id))?.count || 0 } : {}), ...(item.role === "advisor" ? { administrativeClasses: advisorClasses.filter(c => String(c.homeroomTeacher) === String(item._id)).map(c => ({ _id: c._id, classCode: c.classCode, className: c.className })) } : {}) }));
    return { items: enriched, total, page, limit, totalPages: Math.ceil(total / limit) };
}

async function getUser(id) {
    validateId(id, "Mã tài khoản");
    const user = await User.findById(id).select(PUBLIC_FIELDS).populate("faculty", "facultyCode name status").lean();
    if (!user) throw error("Không tìm thấy tài khoản", 404);
    return user;
}

async function activeFaculty(id) {
    validateId(id, "Mã khoa");
    const faculty = await Faculty.findOne({ _id: id, status: "active" }).select("_id facultyCode name status").lean();
    if (!faculty) throw error("Khoa không tồn tại hoặc đã ngừng hoạt động", 404);
    return faculty;
}

async function createStaff(req) {
    const { email, password, role, facultyId } = req.body || {};
    if (typeof email !== "string" || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) throw error("Email không hợp lệ");
    if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password, "utf8") > 72) throw error("Mật khẩu phải có ít nhất 8 ký tự và không quá 72 byte");
    if (!["instructor", "advisor"].includes(role)) throw error("Chỉ được tạo tài khoản instructor hoặc advisor");
    const faculty = await activeFaculty(facultyId);
    const normalized = email.trim().toLowerCase();
    if (await User.exists({ email: normalized })) throw error("Email đã được sử dụng", 409);
    return audit(req, "user:create", null, async () => {
        try {
            const user = await User.create({ email: normalized, password, role, faculty: faculty._id, status: "active", isVerified: false });
            return { result: await getUser(String(user._id)), resourceId: user._id, metadata: { role, facultyId: String(faculty._id) } };
        } catch (err) { if (err.code === 11000) throw error("Email đã được sử dụng", 409); throw err; }
    });
}

async function changeStatus(req, id) {
    validateId(id, "Mã tài khoản");
    const status = req.body?.status;
    if (!STATUSES.includes(status)) throw error("Trạng thái không hợp lệ");
    if (id.toLowerCase() === String(req.user.userId).toLowerCase() && status !== "active") throw error("Không thể khóa hoặc vô hiệu hóa tài khoản đang đăng nhập", 409);
    const target = await User.findById(id).select("_id role status +provisioningToken").lean();
    if (!target) throw error("Không tìm thấy tài khoản", 404);
    if (target.provisioningToken) throw error("Tài khoản đang được khởi tạo", 409);
    if (target.status === status) return getUser(id);
    if (target.role === "admin" && target.status === "active" && status !== "active") {
        if (await User.countDocuments({ role: "admin", status: "active" }) <= 1) throw error("Không thể vô hiệu hóa quản trị viên hoạt động cuối cùng", 409);
        // Trên MongoDB standalone không có transaction để bảo vệ bất biến khi nhiều admin thao tác đồng thời.
        const hello = await mongoose.connection.db.admin().command({ hello: 1 });
        if (!hello.setName && hello.msg !== "isdbgrid") throw error("Thay đổi trạng thái admin cần MongoDB replica set hoặc sharded cluster để bảo đảm an toàn", 503);
        const session = await mongoose.startSession();
        try {
            await session.withTransaction(async () => {
                // Khóa logic cùng một tập admin để tránh write skew giữa hai transaction.
                const admins = await User.find({ role: "admin", status: "active" }).sort({ _id: 1 }).select("_id").session(session).lean();
                if (admins.length <= 1) throw error("Không thể vô hiệu hóa quản trị viên hoạt động cuối cùng", 409);
                const anchor = admins[0]._id;
                await User.updateOne({ _id: anchor, role: "admin", status: "active" }, { $inc: { adminGuardVersion: 1 } }, { session });
                const result = await User.updateOne({ _id: id, role: "admin", status: "active" }, { $set: { status }, $inc: { authVersion: 1 } }, { session });
                if (result.modifiedCount !== 1) throw error("Tài khoản đã thay đổi, vui lòng thử lại", 409);
                await AuditLog.create([{ actor: req.user.userId, actorRole: "admin", action: "user:status_change", resource: "user", resourceId: id, outcome: "success", metadata: { oldStatus: "active", newStatus: status }, ipAddress: req.ip || "" }], { session });
            });
        } finally { await session.endSession(); }
        return getUser(id);
    }
    return audit(req, "user:status_change", id, async () => {
        const updated = await User.findOneAndUpdate({ _id: id, role: target.role, status: target.status }, { $set: { status }, $inc: { authVersion: 1 } }, { new: true, runValidators: true });
        if (!updated) throw error("Tài khoản đã thay đổi, vui lòng thử lại", 409);
        return { result: await getUser(id), metadata: { oldStatus: target.status, newStatus: status } };
    });
}

async function assignInstructorFaculty(req, id) {
    validateId(id, "Mã giảng viên");
    const faculty = await activeFaculty(req.body?.facultyId);
    const instructor = await User.findOne({ _id: id, role: "instructor" }).select("_id role status faculty").lean();
    if (!instructor) throw error("Không tìm thấy giảng viên", 404);
    if (instructor.status !== "active") throw error("Tài khoản giảng viên không hoạt động", 409);
    const classes = await CourseClass.find({ instructor: id }).select("classCode administrativeClass").populate({ path: "administrativeClass", select: "major", populate: { path: "major", select: "faculty" } }).lean();
    if (classes.some((item) => !item.administrativeClass?.major?.faculty || String(item.administrativeClass.major.faculty) !== String(faculty._id))) throw error("Giảng viên còn được phân công lớp thuộc khoa khác hoặc chưa xác định khoa", 409);
    return audit(req, "user:faculty_assign", id, async () => {
        const updated = await User.findOneAndUpdate({ _id: id, role: "instructor", status: "active", faculty: instructor.faculty ?? null }, { $set: { faculty: faculty._id } }, { new: true, runValidators: true });
        if (!updated) throw error("Tài khoản đã thay đổi, vui lòng thử lại", 409);
        return { result: await getUser(id), metadata: { previousFacultyId: instructor.faculty ? String(instructor.faculty) : null, facultyId: String(faculty._id) } };
    });
}

async function verifyStaff(req, id) {
    validateId(id, "Mã nhân sự");
    if (req.body?.confirm !== true) throw error("Cần xác nhận đã kiểm tra hồ sơ nhân sự");
    const target = await User.findOne({ _id: id, role: { $in: ["instructor", "advisor"] } }).lean();
    if (!target) throw error("Không tìm thấy nhân sự", 404);
    if (target.status !== "active") throw error("Nhân sự không hoạt động", 409);
    await activeFaculty(String(target.faculty || ""));
    if (target.staffVerified) return getUser(id);
    return audit(req, "user:staff_verify", id, async () => {
        const updated = await User.findOneAndUpdate({ _id: id, role: target.role, status: "active", faculty: target.faculty, staffVerified: { $ne: true } }, { $set: { staffVerified: true } }, { returnDocument: "after" });
        if (!updated) throw error("Tài khoản đã thay đổi, vui lòng thử lại", 409);
        return { result: await getUser(id), metadata: { role: target.role, verification: "staff" } };
    });
}

module.exports = { listUsers, getUser, createStaff, changeStatus, assignInstructorFaculty, verifyStaff, audit };
