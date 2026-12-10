const mongoose = require("mongoose");
const StudentProfile = require("./student-profile.model");
const AdministrativeClass = require("../administrative-class/administrative-class.model");
const Major = require("../curriculums/major.model");
const Faculty = require("../curriculums/faculty.model");
const Curriculum = require("../curriculums/curriculum.model");
const CurriculumVersion = require("../curriculums/curriculum-version.model");
const AuditLog = require("../system/models/audit-log.model");

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, label) => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${label} không hợp lệ`);
    }
};

const normalizeCode = (value) => String(value || "").trim().toUpperCase();

// Chỉ cho sửa thông tin hành chính; trạng thái và lớp có luồng riêng.
const updateProfile = async (studentId, data, actor) => {
    validateId(studentId, "Student ID");

    if (!data || typeof data !== "object" || Array.isArray(data)) {
        throw createError("Dữ liệu cập nhật không hợp lệ");
    }

    const allowedFields = ["fullName", "dateOfBirth", "gender", "phone", "address"];
    const fields = Object.keys(data);

    if (!fields.length || fields.some(field => !allowedFields.includes(field))) {
        throw createError("Dữ liệu chứa trường không được phép cập nhật");
    }

    const updates = {};

    if (data.fullName !== undefined) {
        if (typeof data.fullName !== "string" || !data.fullName.trim() || data.fullName.trim().length > 200) {
            throw createError("Họ tên không hợp lệ");
        }
        updates.fullName = data.fullName.trim();
    }

    if (data.gender !== undefined) {
        if (!["male", "female", "other"].includes(data.gender)) throw createError("Giới tính không hợp lệ");
        updates.gender = data.gender;
    }

    if (data.dateOfBirth !== undefined) {
        if (data.dateOfBirth === null || data.dateOfBirth === "") {
            updates.dateOfBirth = null;
        } else {
            const value = data.dateOfBirth;
            const date = new Date(value);
            if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value || date > new Date()) {
                throw createError("Ngày sinh không hợp lệ");
            }
            updates.dateOfBirth = date;
        }
    }

    if (data.phone !== undefined) {
        if (data.phone === null || data.phone === "") updates.phone = null;
        else if (typeof data.phone !== "string" || !/^\+?[0-9]{9,15}$/.test(data.phone.trim())) throw createError("Số điện thoại không hợp lệ");
        else updates.phone = data.phone.trim();
    }

    if (data.address !== undefined) {
        if (data.address === null || data.address === "") updates.address = null;
        else if (typeof data.address !== "string" || data.address.trim().length > 500) throw createError("Địa chỉ không hợp lệ");
        else updates.address = data.address.trim() || null;
    }

    return auditChange(studentId, actor, "student:profile_update", { fields }, async () => {
        const student = await StudentProfile.findByIdAndUpdate(studentId, { $set: updates }, { returnDocument: "after", runValidators: true });
        if (!student) throw createError("Không tìm thấy sinh viên", 404);
        return student;
    });
};

// Ghi audit thất bại trước thay đổi, sau đó chuyển thành thành công.
const auditChange = async (studentId, actor, action, metadata, operation) => {
    const log = await AuditLog.create({
        actor: actor.userId,
        actorRole: "admin",
        action,
        resource: "StudentProfile",
        resourceId: studentId,
        targetStudent: studentId,
        outcome: "failure",
        metadata
    });
    const result = await operation();
    await AuditLog.updateOne({ _id: log._id }, { $set: { outcome: "success" } });
    return result;
};

const validateClassTransfer = async (student, targetClassId) => {
    validateId(targetClassId, "Class ID");
    const target = await AdministrativeClass.findById(targetClassId).lean();
    if (!target) throw createError("Không tìm thấy lớp hành chính", 404);
    if (target.status !== "active") throw createError("Lớp hành chính không hoạt động", 422);
    const major = await Major.findById(target.major).lean();
    if (!major || major.status !== "active") throw createError("Ngành không hợp lệ", 422);
    const faculty = await Faculty.findById(major.faculty).lean();
    if (!faculty || faculty.status !== "active") throw createError("Khoa không hợp lệ", 422);
    if (!student.major?.code || normalizeCode(student.major.code) !== normalizeCode(major.majorCode) || !student.faculty?.code || normalizeCode(student.faculty.code) !== normalizeCode(faculty.facultyCode) || normalizeCode(student.cohort) !== normalizeCode(target.cohort)) {
        throw createError("Khoa, ngành hoặc khóa của sinh viên không phù hợp lớp đích", 422);
    }
    if (!student.curriculumVersion || !student.curriculum) throw createError("Chưa có đủ thông tin phiên bản chương trình", 422);
    const version = await CurriculumVersion.findById(student.curriculumVersion).lean();
    const curriculum = await Curriculum.findById(student.curriculum).lean();
    if (!version || !curriculum || String(version.curriculum) !== String(curriculum._id) || normalizeCode(version.cohort) !== normalizeCode(target.cohort) || !curriculum.major || String(curriculum.major) !== String(major._id)) {
        throw createError("Lớp đích không phù hợp chương trình đào tạo hiện tại", 422);
    }
    return target;
};

const changeAcademicStatus = async (studentId, data, actor) => {
    validateId(studentId, "Student ID");
    if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).length !== 1 || !Object.hasOwn(data, "academicStatus")) throw createError("Chỉ cho phép cập nhật academicStatus");
    const statuses = ["studying", "reserved", "graduated", "suspended", "withdrawn"];
    if (!statuses.includes(data.academicStatus)) throw createError("Trạng thái học tập không hợp lệ");
    if (data.academicStatus === "graduated") throw createError("Chưa hỗ trợ xét duyệt tốt nghiệp; không thể cập nhật trạng thái này", 422);
    const student = await StudentProfile.findById(studentId);
    if (!student) throw createError("Không tìm thấy sinh viên", 404);
    const previousStatus = student.academicStatus;
    return auditChange(studentId, actor, "student:academic_status_change", { previousStatus, academicStatus: data.academicStatus }, async () => {
        const result = await StudentProfile.findOneAndUpdate({ _id: studentId, academicStatus: previousStatus }, { $set: { academicStatus: data.academicStatus } }, { returnDocument: "after", runValidators: true });
        if (!result) throw createError("Trạng thái đã thay đổi, vui lòng thử lại", 409);
        return result;
    });
};

const updateEducation = async (studentId, data, actor) => {
    validateId(studentId, "Student ID");
    const allowed = ["facultyId", "majorId", "curriculumId", "cohort", "admissionYear", "administrativeClass"];
    if (!data || typeof data !== "object" || Array.isArray(data) || Object.keys(data).some(k => !allowed.includes(k)) || allowed.some(k => !Object.hasOwn(data,k))) throw createError("Dữ liệu thông tin đào tạo không hợp lệ");
    for (const [key,label] of [["facultyId","Khoa"],["majorId","Ngành"],["curriculumId","Chương trình"]]) validateId(data[key], label);
    if (data.administrativeClass !== null) validateId(data.administrativeClass, "Lớp hành chính");
    if (typeof data.cohort !== "string" || !data.cohort.trim() || data.cohort.trim().length > 100 || !Number.isInteger(data.admissionYear) || data.admissionYear < 1900 || data.admissionYear > 2100) throw createError("Khóa tuyển sinh hoặc năm nhập học không hợp lệ");
    const cohort = data.cohort.trim();
    const [student, faculty, major, curriculum] = await Promise.all([
        StudentProfile.findById(studentId).lean(), Faculty.findOne({_id:data.facultyId,status:"active"}).lean(),
        Major.findOne({_id:data.majorId,faculty:data.facultyId,status:"active"}).lean(),
        Curriculum.findOne({_id:data.curriculumId,major:data.majorId,status:"active"}).lean()
    ]);
    if (!student) throw createError("Không tìm thấy sinh viên",404);
    if (!faculty || !major || !curriculum) throw createError("Khoa, ngành hoặc chương trình không hợp lệ, không hoạt động hoặc không thuộc nhau",422);
    const escaped = cohort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const versions = await CurriculumVersion.find({curriculum:curriculum._id,status:"active",cohort:{$regex:new RegExp('^'+escaped+'$','i')}}).limit(2).lean();
    if (versions.length !== 1) throw createError(versions.length ? "Có nhiều phiên bản đang áp dụng cho chương trình và khóa; không thể xác định duy nhất" : "Không có phiên bản đang áp dụng phù hợp chương trình và khóa",422);
    const version=versions[0];
    const candidate={...student,faculty:{code:faculty.facultyCode,name:faculty.name},major:{code:major.majorCode,name:major.name},cohort:version.cohort,curriculum:curriculum._id,curriculumVersion:version._id};
    const oldClass=String(student.administrativeClass||''); const newClass=String(data.administrativeClass||'');
    if (newClass) {
        const target=await validateClassTransfer(candidate,newClass);
        if (oldClass!==newClass) require('../administrative-class/administrative-class-student.service').validateStudentForClass(candidate,target,major);
    } else if (oldClass) {
        const Enrollment=require('../attendance/models/course-enrollment.model'); const Course=require('../attendance/models/course-class.model');
        const ids=await Enrollment.distinct('courseClass',{student:studentId,status:'enrolled'});
        if (await Course.exists({_id:{$in:ids},status:{$in:['planned','ongoing']}})) throw createError('Không thể bỏ lớp khi sinh viên còn đăng ký học phần chưa kết thúc',409);
    }
    const coreChanged=normalizeCode(student.faculty?.code)!==normalizeCode(faculty.facultyCode)||normalizeCode(student.major?.code)!==normalizeCode(major.majorCode)||normalizeCode(student.cohort)!==normalizeCode(version.cohort)||String(student.curriculum||'')!==String(curriculum._id)||String(student.curriculumVersion||'')!==String(version._id);
    if (coreChanged) {
        const Record=require('../academic/models/academic-record.model');const Enrollment=require('../attendance/models/course-enrollment.model');const Plan=require('../study-plans/models/study-plan.model');const Progress=require('../academic/models/student-semester-progress.model');
        const used=await Promise.all([Record.exists({student:studentId}),Enrollment.exists({student:studentId}),Plan.exists({student:studentId}),Progress.exists({student:studentId})]);
        if (used.some(Boolean)) throw createError('Không thể thay đổi khoa, ngành, khóa hoặc chương trình vì sinh viên đã có điểm, ghi danh, kế hoạch hoặc tiến độ học tập',409);
    }
    return auditChange(studentId,actor,'student:education_update',{fields:allowed},async()=>{
        const result=await StudentProfile.findOneAndUpdate({_id:studentId,updatedAt:student.updatedAt},{$set:{faculty:candidate.faculty,major:candidate.major,cohort:version.cohort,admissionYear:data.admissionYear,curriculum:curriculum._id,curriculumVersion:version._id,administrativeClass:data.administrativeClass}},{returnDocument:'after',runValidators:true});
        if (!result) throw createError('Hồ sơ đã thay đổi, vui lòng tải lại',409);return result;
    });
};

module.exports = { updateProfile, validateClassTransfer, auditChange, changeAcademicStatus, updateEducation };
