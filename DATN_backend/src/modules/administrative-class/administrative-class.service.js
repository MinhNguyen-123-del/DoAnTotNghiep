
const mongoose = require("mongoose");

const AdministrativeClass = require(
    "./administrative-class.model"
);

const User = require(
    "../users/user.model"
);

const Major = require(
    "../curriculums/major.model"
);

const Faculty = require(
    "../curriculums/faculty.model"
);

const StudentProfile = require(
    "../students/student-profile.model"
);

const CourseClass = require(
    "../attendance/models/course-class.model"
);
const AuditLog = require("../system/models/audit-log.model");
const Curriculum = require("../curriculums/curriculum.model");
const CurriculumVersion = require("../curriculums/curriculum-version.model");

// =====================================================
// HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);
    error.statusCode = statusCode;
    return error;
};

const validateId = (id, fieldName = "ID") => {
    if (!mongoose.isValidObjectId(id)) {
        throw createError(`${fieldName} không hợp lệ`);
    }
};

const normalizeCode = (value) => {
    return String(value || "")
        .trim()
        .toUpperCase();
};

// =====================================================
// KIEM TRA CO VAN HOC TAP DUOC PHAN CONG
// =====================================================

const validateAdvisorForClass = async (
    advisorId,
    majorId
) => {
    validateId(advisorId, "Advisor ID");
    validateId(majorId, "Major ID");

    const [advisor, major] = await Promise.all([
        User.findById(advisorId)
            .select("email role status faculty isVerified staffVerified")
            .lean(),

        Major.findById(majorId)
            .select("majorCode name faculty status")
            .lean()
    ]);

    // Kiểm tra tài khoản cố vấn

    if (!advisor) {
        throw createError(
            "Không tìm thấy cố vấn học tập",
            404
        );
    }

    // Chỉ tài khoản Advisor được phân công

    if (advisor.role !== "advisor") {
        throw createError(
            "Tài khoản được phân công phải có vai trò Advisor",
            422
        );
    }

    // Kiểm tra trạng thái hoạt động

    if (advisor.status !== "active") {
        throw createError(
            "Tài khoản cố vấn không hoạt động",
            422
        );
    }

    // Kiểm tra xác minh tài khoản

    if (advisor.isVerified !== true && advisor.staffVerified !== true) {
        throw createError(
            "Tài khoản cố vấn chưa được xác minh",
            422
        );
    }

    // Kiểm tra khoa công tác

    if (!advisor.faculty) {
        throw createError(
            "Cố vấn chưa được phân công khoa. " +
            "Vui lòng phân công khoa trước.",
            422
        );
    }

    // Kiểm tra ngành đào tạo

    if (!major) {
        throw createError(
            "Không tìm thấy ngành đào tạo",
            404
        );
    }

    if (major.status !== "active") {
        throw createError(
            "Ngành đào tạo không hoạt động",
            422
        );
    }

    if (!major.faculty) {
        throw createError(
            "Ngành đào tạo chưa được liên kết với khoa",
            422
        );
    }

    // Không cho phân công Advisor khác khoa

    if (
        String(advisor.faculty) !==
        String(major.faculty)
    ) {
        throw createError(
            "Không thể phân công cố vấn phụ trách lớp thuộc khoa khác",
            403
        );
    }

    // Kiểm tra khoa có đang hoạt động không

    const faculty = await Faculty.findOne({
        _id: advisor.faculty,
        status: "active"
    })
        .select("facultyCode name")
        .lean();

    if (!faculty) {
        throw createError(
            "Khoa của cố vấn không tồn tại hoặc đã ngừng hoạt động",
            422
        );
    }

    return advisor;
};

// =====================================================
// 1. TAO LOP HANH CHINH
// =====================================================

const createAdministrativeClass = async (data) => {
    if (
        !data ||
        typeof data !== "object" ||
        Array.isArray(data)
    ) {
        throw createError("Dữ liệu không hợp lệ");
    }

    const classCode = normalizeCode(data.classCode);

    const className = String(
        data.className || ""
    ).trim();

    const cohort = String(
        data.cohort || ""
    ).trim().toUpperCase();

    if (
        !classCode ||
        !className ||
        !cohort ||
        !data.major
    ) {
        throw createError(
            "Vui lòng nhập đầy đủ mã lớp, tên lớp, ngành và khóa"
        );
    }

    validateId(data.major, "Major ID");

    // Kiểm tra ngành đào tạo

    const major = await Major.findById(data.major);

    if (!major) {
        throw createError(
            "Không tìm thấy ngành đào tạo",
            404
        );
    }

    if (major.status !== "active") {
        throw createError(
            "Ngành đào tạo không hoạt động",
            422
        );
    }
    if (!/^K\d{2,4}$/.test(cohort)) throw createError("Khóa tuyển sinh phải theo dạng K20, K21 hoặc K2025");
    if (!await Faculty.exists({ _id: major.faculty, status: "active" })) throw createError("Khoa của ngành không hoạt động", 422);
    if (data.status !== undefined && !["active", "inactive"].includes(data.status)) throw createError("Trạng thái lớp không hợp lệ");
    if (data.homeroomTeacher && data.status === "inactive") throw createError("Không thể phân công cố vấn cho lớp ngừng hoạt động", 422);

    // Kiểm tra mã lớp trùng

    const existingClass =
        await AdministrativeClass.findOne({
            classCode
        });

    if (existingClass) {
        throw createError(
            "Mã lớp đã tồn tại",
            409
        );
    }

    // Kiểm tra cố vấn nếu được phân công

    if (
        data.homeroomTeacher !== undefined &&
        data.homeroomTeacher !== null
    ) {
        await validateAdvisorForClass(
            data.homeroomTeacher,
            data.major
        );
    }

    try {
        const result =
            await AdministrativeClass.create({
                classCode,

                className,

                major: data.major,

                cohort,

                status: data.status || "active",

                homeroomTeacher:
                    data.homeroomTeacher || null,

                note: data.note || ""
            });

        return result;

    } catch (error) {

        if (error.code === 11000) {
            throw createError(
                "Mã lớp đã tồn tại",
                409
            );
        }

        throw error;
    }
};

// =====================================================
// 2. LAY DANH SACH LOP HANH CHINH
// =====================================================

const getAdministrativeClasses = async (
    query = {}
) => {

    const filter = {};

    // Lọc theo ngành

    if (query.major) {
        validateId(query.major, "Major ID");

        filter.major = query.major;
    }

    // Lọc theo khoa

    if (query.faculty) {

        validateId(
            query.faculty,
            "Faculty ID"
        );

        const majors = await Major.find({
            faculty: query.faculty
        })
            .select("_id")
            .lean();

        const majorIds = majors.map(
            item => item._id
        );

        if (query.major) {

            const belongsToFaculty =
                majorIds.some(
                    id =>
                        String(id) ===
                        String(query.major)
                );

            if (!belongsToFaculty) {
                return [];
            }

        } else {

            filter.major = {
                $in: majorIds
            };

        }
    }

    // Lọc theo khóa tuyển sinh

    if (query.cohort) {
        filter.cohort = query.cohort;
    }

    // Lọc theo cố vấn phụ trách

    if (query.advisorId) {

        validateId(
            query.advisorId,
            "Advisor ID"
        );

        filter.homeroomTeacher =
            query.advisorId;
    }

    // Lọc lớp đã hoặc chưa có người phụ trách

    if (query.hasAdvisor !== undefined) {

        if (
            !["true", "false"].includes(
                String(query.hasAdvisor)
            )
        ) {
            throw createError(
                "hasAdvisor phải là true hoặc false"
            );
        }

        const hasAdvisor =
            String(query.hasAdvisor) === "true";

        if (query.advisorId) {

            if (!hasAdvisor) {
                return [];
            }

        } else {

            filter.homeroomTeacher =
                hasAdvisor
                    ? { $ne: null }
                    : null;
        }
    }

    // Lọc theo trạng thái lớp

    if (query.status) {

        if (
            !["active", "inactive"]
                .includes(query.status)
        ) {
            throw createError(
                "Trạng thái lớp không hợp lệ"
            );
        }

        filter.status = query.status;
    }

    const classes =
        await AdministrativeClass.find(filter)

            .populate({
                path: "major",

                select:
                    "majorCode name faculty status",

                populate: {
                    path: "faculty",

                    select:
                        "facultyCode name status"
                }
            })

            .populate(
                "homeroomTeacher",
                "fullName email role faculty status isVerified"
            )

            .sort({
                cohort: -1,
                classCode: 1
            })

            .lean();

    const counts = classes.length ? await StudentProfile.aggregate([
        { $match: { administrativeClass: { $in: classes.map(item => item._id) } } },
        { $group: {
            _id: "$administrativeClass",
            totalStudents: { $sum: 1 },
            studyingStudents: { $sum: { $cond: [{ $eq: ["$academicStatus", "studying"] }, 1, 0] } },
            reservedStudents: { $sum: { $cond: [{ $eq: ["$academicStatus", "reserved"] }, 1, 0] } },
            withdrawnStudents: { $sum: { $cond: [{ $eq: ["$academicStatus", "withdrawn"] }, 1, 0] } },
            graduatedStudents: { $sum: { $cond: [{ $eq: ["$academicStatus", "graduated"] }, 1, 0] } },
            suspendedStudents: { $sum: { $cond: [{ $eq: ["$academicStatus", "suspended"] }, 1, 0] } }
        } }
    ]) : [];
    const byClass = new Map(counts.map(({ _id, ...count }) => [String(_id), count]));
    return classes.map(item => ({ ...item, totalStudents: 0, studyingStudents: 0, reservedStudents: 0, withdrawnStudents: 0, graduatedStudents: 0, suspendedStudents: 0, ...byClass.get(String(item._id)) }));
};

// =====================================================
// 3. LAY CHI TIET LOP HANH CHINH
// =====================================================

const getAdministrativeClassById = async (id) => {

    validateId(id, "Class ID");

    const administrativeClass =
        await AdministrativeClass.findById(id)

            .populate({
                path: "major",

                select:
                    "majorCode name faculty status",

                populate: {
                    path: "faculty",

                    select:
                        "facultyCode name status"
                }
            })

            .populate({
                path: "homeroomTeacher",

                select:
                    "fullName email role faculty status isVerified",

                populate: {
                    path: "faculty",

                    select:
                        "facultyCode name status"
                }
            });

    if (!administrativeClass) {
        throw createError(
            "Không tìm thấy lớp hành chính",
            404
        );
    }

    return administrativeClass;
};

// =====================================================
// 4. CAP NHAT LOP HANH CHINH
// =====================================================

const updateAdministrativeClass = async (id, data, actor) => {
    validateId(id, "Class ID");
    const allowed = ["classCode", "className", "major", "cohort", "homeroomTeacher", "status", "note"];
    if (!data || typeof data !== "object" || Array.isArray(data) || !Object.keys(data).length || Object.keys(data).some(key => !allowed.includes(key))) throw createError("Dữ liệu cập nhật không hợp lệ");
    const current = await AdministrativeClass.findById(id).lean();
    if (!current) throw createError("Không tìm thấy lớp hành chính", 404);
    const updates = {};
    if (data.classCode !== undefined) { if (typeof data.classCode !== "string" || !data.classCode.trim()) throw createError("Mã lớp không hợp lệ"); updates.classCode = normalizeCode(data.classCode); }
    if (data.className !== undefined) { if (typeof data.className !== "string" || !data.className.trim()) throw createError("Tên lớp không hợp lệ"); updates.className = data.className.trim(); }
    if (data.note !== undefined) { if (typeof data.note !== "string") throw createError("Ghi chú không hợp lệ"); updates.note = data.note.trim(); }
    if (data.status !== undefined) { if (!["active", "inactive"].includes(data.status)) throw createError("Trạng thái lớp không hợp lệ"); updates.status = data.status; }
    const targetMajorId = data.major === undefined ? String(current.major) : data.major;
    validateId(targetMajorId, "Major ID");
    const major = await Major.findById(targetMajorId).lean();
    if (!major || major.status !== "active") throw createError("Ngành đào tạo không tồn tại hoặc không hoạt động", 422);
    const faculty = await Faculty.findOne({ _id: major.faculty, status: "active" }).lean();
    if (!faculty) throw createError("Khoa của ngành không tồn tại hoặc không hoạt động", 422);
    if (data.major !== undefined) updates.major = major._id;
    const rawCohort = data.cohort === undefined ? current.cohort : data.cohort;
    if (typeof rawCohort !== "string" || !rawCohort.trim()) throw createError("Khóa tuyển sinh không hợp lệ");
    const cohort = rawCohort.trim();
    const cohortChanged = cohort !== current.cohort;
    if (cohortChanged && !/^K\d{2,4}$/.test(cohort.toUpperCase())) throw createError("Khóa tuyển sinh phải theo dạng K20, K21 hoặc K2025");
    if (data.cohort !== undefined) updates.cohort = cohortChanged ? cohort.toUpperCase() : current.cohort;
    const majorChanged = String(major._id) !== String(current.major);
    const advisorId = data.homeroomTeacher === undefined ? current.homeroomTeacher : data.homeroomTeacher;
    if (advisorId) {
        if ((updates.status ?? current.status) !== "active" && data.homeroomTeacher !== undefined && String(advisorId) !== String(current.homeroomTeacher)) throw createError("Không thể phân công cố vấn cho lớp ngừng hoạt động", 422);
        if (data.homeroomTeacher !== undefined || majorChanged) await validateAdvisorForClass(String(advisorId), String(major._id));
    }
    if (data.homeroomTeacher !== undefined) updates.homeroomTeacher = advisorId || null;
    if (majorChanged || cohortChanged) {
        const [students, courseCount] = await Promise.all([StudentProfile.find({ administrativeClass: id }).select("faculty major cohort curriculum curriculumVersion").lean(), CourseClass.countDocuments({ administrativeClass: id })]);
        if (courseCount) throw createError("Không thể đổi ngành hoặc khóa: lớp đã liên kết lớp học phần; cần giữ nhất quán dữ liệu giảng dạy", 409);
        const [curriculums, versions] = await Promise.all([Curriculum.find({ _id: { $in: students.map(s => s.curriculum).filter(Boolean) } }).select("major").lean(), CurriculumVersion.find({ _id: { $in: students.map(s => s.curriculumVersion).filter(Boolean) } }).select("curriculum cohort").lean()]);
        const incompatible = students.some(student => {
            const curriculum = curriculums.find(c => String(c._id) === String(student.curriculum));
            const version = versions.find(v => String(v._id) === String(student.curriculumVersion));
            return normalizeCode(student.major?.code) !== normalizeCode(major.majorCode) || normalizeCode(student.faculty?.code) !== normalizeCode(faculty.facultyCode) || normalizeCode(student.cohort) !== normalizeCode(updates.cohort ?? current.cohort) || !curriculum || String(curriculum.major) !== String(major._id) || !version || String(version.curriculum) !== String(curriculum._id) || normalizeCode(version.cohort) !== normalizeCode(updates.cohort ?? current.cohort);
        });
        if (incompatible) throw createError("Không thể đổi ngành hoặc khóa: hồ sơ, chương trình hoặc khóa của sinh viên không phù hợp", 409);
    }
    if (updates.status === "inactive" && current.status !== "inactive") {
        const [students, courses] = await Promise.all([StudentProfile.countDocuments({ administrativeClass: id, academicStatus: "studying" }), CourseClass.countDocuments({ administrativeClass: id, status: { $in: ["planned", "ongoing"] } })]);
        if (students || courses) throw createError("Không thể ngừng hoạt động: lớp còn sinh viên đang học hoặc học phần chưa kết thúc", 409);
    }
    const log = await AuditLog.create({ actor: actor?.userId || null, actorRole: "admin", action: "administrative_class:update", resource: "AdministrativeClass", resourceId: id, outcome: "failure", metadata: { fields: Object.keys(updates) } });
    try {
        const result = await AdministrativeClass.findOneAndUpdate({ _id: id, updatedAt: current.updatedAt }, { $set: updates }, { returnDocument: "after", runValidators: true });
        if (!result) throw createError("Lớp đã thay đổi, vui lòng tải lại", 409);
        await AuditLog.updateOne({ _id: log._id }, { $set: { outcome: "success" } });
        return result;
    } catch (err) { if (err.code === 11000) throw createError("Mã lớp đã tồn tại", 409); throw err; }
};

// =====================================================
// 5. NGUNG HOAT DONG LOP HANH CHINH
// =====================================================

const deactivateAdministrativeClass = async (id) => {

    validateId(id, "Class ID");

    const administrativeClass =
        await AdministrativeClass.findById(id);

    if (!administrativeClass) {
        throw createError(
            "Không tìm thấy lớp hành chính",
            404
        );
    }

    // Không ngừng hoạt động nếu còn sinh viên đang học

    const studentCount =
        await StudentProfile.countDocuments({
            administrativeClass: id,

            academicStatus: "studying"
        });

    if (studentCount > 0) {
        throw createError(
            `Lớp còn ${studentCount} sinh viên đang học. ` +
            "Không thể ngừng hoạt động.",
            409
        );
    }

    // Không ngừng hoạt động nếu còn học phần đang diễn ra

    const activeCourseCount =
        await CourseClass.countDocuments({
            administrativeClass: id,

            status: {
                $in: ["planned", "ongoing"]
            }
        });

    if (activeCourseCount > 0) {
        throw createError(
            `Lớp còn ${activeCourseCount} học phần chưa kết thúc. ` +
            "Không thể ngừng hoạt động.",
            409
        );
    }

    administrativeClass.status = "inactive";

    await administrativeClass.save();

    return administrativeClass;
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    createAdministrativeClass,
    getAdministrativeClasses,
    getAdministrativeClassById,
    updateAdministrativeClass,
    deactivateAdministrativeClass,
    validateAdvisorForClass
};
