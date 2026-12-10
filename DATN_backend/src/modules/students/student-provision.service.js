const { randomUUID } = require("node:crypto");
const mongoose = require("mongoose");
const User = require("../users/user.model");
const Student = require("./student-profile.model");
const Faculty = require("../curriculums/faculty.model");
const Major = require("../curriculums/major.model");
const Curriculum = require("../curriculums/curriculum.model");
const Version = require("../curriculums/curriculum-version.model");
const AdministrativeClass = require("../administrative-class/administrative-class.model");
const Audit = require("../system/models/audit-log.model");
const studentAdmin = require("./student-admin.service");
const fail = (message, statusCode = 400) => Object.assign(new Error(message), { statusCode });
const validId = (id) => typeof id === "string" && /^[a-f\d]{24}$/i.test(id);

async function prepareProfile(data, userId) {
    const { facultyId, majorId, curriculumVersion, administrativeClass } = data;
    if (![facultyId, majorId, curriculumVersion].every(validId) || (administrativeClass && !validId(administrativeClass))) throw fail("Mã khoa, ngành, phiên bản hoặc lớp không hợp lệ");
    if (typeof data.studentCode !== "string" || !data.studentCode.trim() || data.studentCode.trim().length > 100 || typeof data.fullName !== "string" || !data.fullName.trim() || data.fullName.trim().length > 200) throw fail("Mã sinh viên hoặc họ tên không hợp lệ");
    if (typeof data.cohort !== "string" || !data.cohort.trim() || data.cohort.trim().length > 100 || !Number.isInteger(data.admissionYear) || data.admissionYear < 1900 || data.admissionYear > 2100) throw fail("Khóa hoặc năm nhập học không hợp lệ");
    const [faculty, major, version] = await Promise.all([Faculty.findOne({ _id: facultyId, status: "active" }).lean(), Major.findOne({ _id: majorId, status: "active", faculty: facultyId }).lean(), Version.findOne({ _id: curriculumVersion, status: "active" }).lean()]);
    if (!faculty || !major || !version) throw fail("Khoa, ngành hoặc phiên bản chương trình không hợp lệ hoặc không hoạt động", 422);
    const curriculum = await Curriculum.findOne({ _id: version.curriculum, major: major._id, status: "active" }).lean();
    if (!curriculum || version.cohort.trim().toUpperCase() !== data.cohort.trim().toUpperCase()) throw fail("Chương trình hoặc khóa không phù hợp ngành và phiên bản", 422);
    if (data.curriculum !== undefined && (!validId(data.curriculum) || String(curriculum._id) !== data.curriculum)) throw fail("Chương trình không khớp phiên bản đã chọn", 422);
    const escapedCohort = data.cohort.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const matches = await Version.find({ curriculum: curriculum._id, status: "active", cohort: { $regex: `^${escapedCohort}$`, $options: "i" } }).select("_id").limit(2).lean();
    if (matches.length !== 1 || String(matches[0]._id) !== String(version._id)) throw fail("Không xác định duy nhất phiên bản đang áp dụng cho chương trình và khóa", 422);
    const student = new Student({ user: userId, studentCode: data.studentCode.trim().toUpperCase(), fullName: data.fullName.trim(), cohort: version.cohort, admissionYear: data.admissionYear, faculty: { code: faculty.facultyCode, name: faculty.name }, major: { code: major.majorCode, name: major.name }, curriculum: curriculum._id, curriculumVersion: version._id });
    await student.validate();
    if (administrativeClass) {
        const target = await studentAdmin.validateClassTransfer(student, administrativeClass);
        // Tái sử dụng cùng kiểm tra trạng thái, ngành, khóa như luồng phân lớp hiện có.
        const { validateStudentForClass } = require("../administrative-class/administrative-class-student.service");
        validateStudentForClass(student, target, major);
        student.administrativeClass = target._id;
    }
    return student;
}

async function createAccountAndStudent(req) {
    const data = req.body || {};
    if (typeof data.email !== "string" || data.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email.trim())) throw fail("Email không hợp lệ");
    if (typeof data.password !== "string" || data.password.length < 8 || Buffer.byteLength(data.password, "utf8") > 72) throw fail("Mật khẩu phải có ít nhất 8 ký tự và không quá 72 byte");
    const email = data.email.trim().toLowerCase(), token = randomUUID(), userId = new mongoose.Types.ObjectId();
    const student = await prepareProfile(data, userId);
    if (await User.exists({ email })) throw fail("Email đã được sử dụng", 409);
    if (await Student.exists({ studentCode: student.studentCode })) throw fail("Mã sinh viên đã tồn tại", 409);
    const log = await Audit.create({ actor: req.user.userId, actorRole: "admin", action: "student:account_create", resource: "StudentProfile", resourceId: student._id, targetStudent: student._id, outcome: "failure", metadata: {} });
    let created = false;
    try {
        const user = new User({ _id: userId, email, password: data.password, role: "student", status: "inactive", isVerified: false, provisioningToken: token });
        await user.save(); created = true;
        await student.save();
        const activated = await User.updateOne({ _id: userId, status: "inactive", provisioningToken: token }, { $set: { status: "active", provisioningToken: null } });
        if (activated.modifiedCount !== 1) throw fail("Không thể hoàn tất kích hoạt; cần quản trị viên kiểm tra", 409);
        await Audit.updateOne({ _id: log._id }, { $set: { outcome: "success" } });
        return { _id: student._id, user: { _id: userId, email, role: "student", status: "active", isVerified: false }, studentCode: student.studentCode, fullName: student.fullName, cohort: student.cohort, admissionYear: student.admissionYear, curriculum: student.curriculum, curriculumVersion: student.curriculumVersion, administrativeClass: student.administrativeClass };
    } catch (err) {
        if (created && !await Student.exists({ user: userId })) await User.deleteOne({ _id: userId, status: "inactive", provisioningToken: token });
        if (err.code === 11000) throw fail("Email hoặc mã sinh viên đã tồn tại", 409);
        throw err;
    }
}
module.exports = { prepareProfile, createAccountAndStudent };
