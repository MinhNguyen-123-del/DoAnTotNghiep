const mongoose = require("mongoose");

const Faculty = require("./faculty.model");
const Major = require("./major.model");
const Curriculum = require("./curriculum.model");
const CurriculumVersion = require("./curriculum-version.model");
const CurriculumSubject = require("./curriculum-subject.model");
const Prerequisite = require("./prerequisite.model");
const Subject = require("../academic/models/subject.model");
const StudentProfile = require("../students/student-profile.model");
const AdministrativeClass = require("../administrative-class/administrative-class.model");
const AcademicRecord = require("../academic/models/academic-record.model");
const CourseClass = require("../attendance/models/course-class.model");
const PlannedCourse = require("../study-plans/models/planned-course.model");
const User = require("../users/user.model");

// =====================================================
// 1. HAM HO TRO
// =====================================================

const createError = (message, statusCode = 400) => {
    const error = new Error(message);

    error.statusCode = statusCode;

    return error;
};

const validateObjectId = (id, fieldName = "ID") => {
    if (!mongoose.Types.ObjectId.isValid(id)) {
        throw createError(`${fieldName} khong hop le`);
    }
};

const normalizeObjectId = (id) => {
    return id?.toString();
};

const handleDuplicateError = (error) => {
    if (error?.code === 11000) {
        throw createError("Du lieu da ton tai hoac bi trung", 409);
    }

    throw error;
};

const findDocumentOrThrow = async (Model, id, documentName) => {
    validateObjectId(id, documentName);

    const document = await Model.findById(id);

    if (!document) {
        throw createError(`Khong tim thay ${documentName}`, 404);
    }

    return document;
};

const ensureDraftVersion = (version) => {
    if (version.status !== "draft") {
        throw createError(
            "Chi duoc phep chinh sua phien ban o trang thai draft",
            409
        );
    }
};

// =====================================================
// 2. QUAN LY KHOA
// =====================================================

const createFaculty = async (data) => {
    if (typeof data?.facultyCode !== "string" || !data.facultyCode.trim() || typeof data?.name !== "string" || !data.name.trim()) {
        throw createError("Mã khoa và tên khoa là bắt buộc");
    }
    try {
        const faculty = await Faculty.create({ facultyCode: data.facultyCode.trim(), name: data.name.trim() });

        return faculty;
    } catch (error) {
        handleDuplicateError(error);
    }
};

const updateFacultyName = async (id, name) => {
    validateObjectId(id, "Mã khoa");
    if (typeof name !== "string" || !name.trim()) throw createError("Tên khoa không được để trống");
    const faculty = await Faculty.findByIdAndUpdate(id, { name: name.trim() }, { new: true, runValidators: true });
    if (!faculty) throw createError("Không tìm thấy khoa", 404);
    return faculty;
};

const deleteFaculty = async (id) => {
    const faculty = await findDocumentOrThrow(Faculty, id, "khoa");
    const [major, student, user] = await Promise.all([
        Major.exists({ faculty: faculty._id }),
        StudentProfile.exists({ "faculty.code": faculty.facultyCode }),
        User.exists({ faculty: faculty._id })
    ]);
    if (major || student || user) throw createError("Không thể xóa khoa đang được ngành, hồ sơ sinh viên hoặc tài khoản sử dụng", 409);
    await faculty.deleteOne();
};

const getFaculties = async () => {
    const faculties = await Faculty.find()
        .sort({ facultyCode: 1 })
        .lean();

    return faculties;
};

// =====================================================
// 3. QUAN LY NGANH HOC
// =====================================================

const createMajor = async (data) => {
    if (typeof data?.majorCode !== "string" || !data.majorCode.trim() || typeof data?.name !== "string" || !data.name.trim()) throw createError("Mã ngành và tên ngành là bắt buộc");
    const faculty = await findDocumentOrThrow(Faculty, data.faculty, "khoa");
    if (faculty.status !== "active") throw createError("Khoa không hoạt động", 409);

    try {
        const major = await Major.create({ majorCode: data.majorCode.trim(), name: data.name.trim(), faculty: faculty._id });

        return major;
    } catch (error) {
        handleDuplicateError(error);
    }
};

const updateMajorName = async (id, name) => {
    validateObjectId(id, "Mã ngành");
    if (typeof name !== "string" || !name.trim()) throw createError("Tên ngành không được để trống");
    const major = await Major.findByIdAndUpdate(id, { name: name.trim() }, { new: true, runValidators: true });
    if (!major) throw createError("Không tìm thấy ngành", 404);
    return major;
};

const deleteMajor = async (id) => {
    const major = await findDocumentOrThrow(Major, id, "ngành");
    const references = await Promise.all([
        Curriculum.exists({ $or: [{ major: major._id }, { majorCode: major.majorCode }] }),
        AdministrativeClass.exists({ major: major._id }),
        StudentProfile.exists({ "major.code": major.majorCode })
    ]);
    if (references.some(Boolean)) throw createError("Không thể xóa ngành đang được chương trình, lớp hoặc hồ sơ sinh viên sử dụng", 409);
    await major.deleteOne();
};

const getMajors = async (facultyId) => {
    const filter = facultyId ? { faculty: facultyId } : {};

    if (facultyId) {
        validateObjectId(facultyId, "Faculty ID");
    }

    const majors = await Major.find(filter)
        .populate("faculty", "facultyCode name")
        .sort({ majorCode: 1 })
        .lean();

    return majors;
};

// =====================================================
// 4. QUAN LY MON HOC
// =====================================================

const createSubject = async (data) => {
    if (typeof data?.subjectCode !== "string" || !data.subjectCode.trim() || typeof data?.subjectName !== "string" || !data.subjectName.trim() || typeof data.credits !== "number" || !Number.isFinite(data.credits) || data.credits < 0) throw createError("Mã môn, tên môn và số tín chỉ không âm là bắt buộc");
    try {
        const subject = await Subject.create({ subjectCode: data.subjectCode.trim(), subjectName: data.subjectName.trim(), credits: data.credits });

        return subject;
    } catch (error) {
        handleDuplicateError(error);
    }
};

const updateSubjectName = async (id, subjectName) => {
    validateObjectId(id, "Mã môn học");
    if (typeof subjectName !== "string" || !subjectName.trim()) throw createError("Tên môn học không được để trống");
    const subject = await Subject.findByIdAndUpdate(id, { subjectName: subjectName.trim() }, { new: true, runValidators: true });
    if (!subject) throw createError("Không tìm thấy môn học", 404);
    return subject;
};

const deleteSubject = async (id) => {
    const subject = await findDocumentOrThrow(Subject, id, "môn học");
    const references = await Promise.all([
        AcademicRecord.exists({ subject: subject._id }),
        CourseClass.exists({ subject: subject._id }),
        PlannedCourse.exists({ subject: subject._id }),
        CurriculumSubject.exists({ $or: [{ subject: subject._id }, { prerequisites: subject._id }] }),
        Prerequisite.exists({ $or: [{ subject: subject._id }, { prerequisiteSubject: subject._id }] })
    ]);
    if (references.some(Boolean)) throw createError("Không thể xóa môn học đang được sử dụng trong chương trình, lớp, kết quả hoặc kế hoạch học tập", 409);
    await subject.deleteOne();
};

const getSubjects = async () => {
    const subjects = await Subject.find()
        .sort({ subjectCode: 1 })
        .lean();

    return subjects;
};

// =====================================================
// 5. QUAN LY CHUONG TRINH DAO TAO
// =====================================================

const createCurriculum = async (data) => {
    if (typeof data?.curriculumCode !== "string" || !data.curriculumCode.trim() || typeof data?.name !== "string" || !data.name.trim()) throw createError("Mã và tên chương trình là bắt buộc");
    if (data.major) {
        await findDocumentOrThrow(Major, data.major, "nganh");
    }

    try {
        const curriculum = await Curriculum.create({ curriculumCode: data.curriculumCode.trim(), name: data.name.trim(), major: data.major || null, description: typeof data.description === "string" ? data.description.trim() : "" });

        return curriculum;
    } catch (error) {
        handleDuplicateError(error);
    }
};

const getCurriculums = async () => {
    const curriculums = await Curriculum.find()
        .populate({
            path: "major",
            populate: {
                path: "faculty",
                select: "facultyCode name"
            }
        })
        .sort({ curriculumCode: 1 })
        .lean();

    return curriculums;
};

const updateCurriculum = async (id, data) => {
    const curriculum = await findDocumentOrThrow(Curriculum, id, "chương trình");
    if (typeof data?.name !== "string" || !data.name.trim()) throw createError("Tên chương trình là bắt buộc");
    curriculum.name = data.name.trim();
    if (typeof data.description === "string") curriculum.description = data.description.trim();
    await curriculum.save();
    return curriculum;
};

// =====================================================
// 6. QUAN LY PHIEN BAN CHUONG TRINH
// =====================================================

const createCurriculumVersion = async (data) => {
    if (!data || [data.versionCode, data.name, data.cohort].some((value) => typeof value !== "string" || !value.trim()) || typeof data.totalCreditsRequired !== "number" || !Number.isFinite(data.totalCreditsRequired) || data.totalCreditsRequired < 0) throw createError("Mã, tên, khóa và tổng tín chỉ không âm là bắt buộc");
    await findDocumentOrThrow(
        Curriculum,
        data.curriculum,
        "chuong trinh dao tao"
    );

    try {
        const version = await CurriculumVersion.create({ curriculum: data.curriculum, versionCode: data.versionCode.trim(), name: data.name.trim(), cohort: data.cohort.trim(), totalCreditsRequired: data.totalCreditsRequired, status: "draft" });

        return version;
    } catch (error) {
        handleDuplicateError(error);
    }
};

const getCurriculumVersions = async (curriculumId) => {
    const filter = curriculumId
        ? { curriculum: curriculumId }
        : {};

    if (curriculumId) {
        validateObjectId(curriculumId, "Curriculum ID");
    }

    const versions = await CurriculumVersion.find(filter)
        .populate("curriculum", "curriculumCode name")
        .sort({ cohort: -1, versionCode: -1 })
        .lean();

    return versions;
};

const updateVersionStatus = async (id, status) => {
    const transitions = { draft: ["active"], active: ["retired"], retired: ["archived"], archived: [] };
    const version = await findDocumentOrThrow(CurriculumVersion, id, "phiên bản");
    if (!transitions[version.status]?.includes(status)) throw createError("Không thể chuyển phiên bản sang trạng thái này", 409);
    if (status === "active") {
        const entries = await CurriculumSubject.find({ curriculumVersion: id }).populate("subject", "status").lean();
        if (!Number.isFinite(version.totalCreditsRequired) || version.totalCreditsRequired <= 0) throw createError("Cần đặt tín chỉ yêu cầu tốt nghiệp lớn hơn 0 trước khi áp dụng", 409);
        if (!entries.length) throw createError("Chương trình chưa có môn học", 409);
        if (entries.some((entry) => !entry.subject || entry.subject.status !== "active")) throw createError("Chương trình có môn học không tồn tại hoặc đã ngừng hoạt động", 409);
        const listed = entries.reduce((sum, entry) => sum + Number(entry.credits || 0), 0);
        const required = entries.reduce((sum, entry) => sum + (entry.isRequired ? Number(entry.credits || 0) : 0), 0);
        if (listed < version.totalCreditsRequired) throw createError(`Tổng tín chỉ môn học còn thiếu ${version.totalCreditsRequired - listed} so với yêu cầu tốt nghiệp`, 409);
        if (required > version.totalCreditsRequired) throw createError("Tín chỉ môn bắt buộc vượt quá tín chỉ yêu cầu tốt nghiệp", 409);
    }
    const updated = await CurriculumVersion.findOneAndUpdate({ _id: id, status: version.status }, { $set: { status } }, { new: true, runValidators: true });
    if (!updated) throw createError("Trạng thái phiên bản đã thay đổi, vui lòng tải lại", 409);
    return updated;
};

const updateVersionCredits = async (id, totalCreditsRequired) => {
    const version = await findDocumentOrThrow(CurriculumVersion, id, "phiên bản");
    ensureDraftVersion(version);
    if (typeof totalCreditsRequired !== "number" || !Number.isFinite(totalCreditsRequired) || totalCreditsRequired < 0) throw createError("Tổng tín chỉ yêu cầu phải là số không âm");
    const result = await CurriculumVersion.findOneAndUpdate({ _id: id, status: "draft" }, { $set: { totalCreditsRequired } }, { new: true, runValidators: true });
    if (!result) throw createError("Phiên bản không còn là bản nháp", 409);
    return result;
};

const getCurriculumVersionDetail = async (versionId) => {
    validateObjectId(versionId, "Curriculum Version ID");

    const version = await CurriculumVersion.findById(versionId)
        .populate({
            path: "curriculum",
            populate: {
                path: "major",
                select: "majorCode name"
            }
        })
        .lean();

    if (!version) {
        throw createError("Khong tim thay phien ban chuong trinh", 404);
    }

    const subjects = await CurriculumSubject.find({
        curriculumVersion: versionId
    })
        .populate("subject", "subjectCode subjectName credits status")
        .sort({ recommendedSemester: 1, createdAt: 1 })
        .lean();

    const prerequisites = await Prerequisite.find({
        curriculumVersion: versionId
    })
        .populate("subject", "subjectCode subjectName")
        .populate("prerequisiteSubject", "subjectCode subjectName")
        .lean();

    const creditSummary = subjects.reduce(
        (summary, curriculumSubject) => {
            const credits = Number(curriculumSubject.credits) || 0;

            summary.totalListedCredits += credits;

            if (curriculumSubject.isRequired) {
                summary.requiredCredits += credits;
                summary.requiredSubjectCount += 1;
            } else {
                summary.electiveCredits += credits;
                summary.electiveSubjectCount += 1;
            }

            return summary;
        },
        {
            requiredCredits: 0,
            electiveCredits: 0,
            totalListedCredits: 0,
            requiredSubjectCount: 0,
            electiveSubjectCount: 0,
            totalCreditsRequired: version.totalCreditsRequired,
            // Electives may mean this is positive; it is informational only.
            creditDifference: 0
        }
    );

    creditSummary.creditDifference =
        creditSummary.totalListedCredits - creditSummary.totalCreditsRequired;

    return {
        ...version,
        subjects,
        prerequisites,
        creditSummary
    };
};

// =====================================================
// 7. MON HOC TRONG PHIEN BAN
// =====================================================


const addSubjectToCurriculumVersion = async (versionId, data) => {
    const version = await findDocumentOrThrow(
        CurriculumVersion,
        versionId,
        "phien ban chuong trinh"
    );

    ensureDraftVersion(version);

    const subject = await findDocumentOrThrow(
        Subject,
        data.subject,
        "mon hoc"
    );
    if (subject.status !== "active") throw createError("Không thể thêm môn đã ngừng hoạt động vào chương trình", 409);

    try {
        const curriculumSubject = await CurriculumSubject.create({
            subject: subject._id,
            credits: subject.credits,
            isRequired: data.isRequired !== false,
            recommendedSemester: data.recommendedSemester || null,
            requirementType: data.requirementType || "normal",
            curriculum: version.curriculum,
            curriculumVersion: version._id
        });

        return curriculumSubject;

    } catch (error) {
        handleDuplicateError(error);
    }
};

const updateVersionSubject = async (versionId, entryId, data) => {
    const version = await findDocumentOrThrow(CurriculumVersion, versionId, "phiên bản");
    ensureDraftVersion(version);
    validateObjectId(entryId, "Mã môn trong chương trình");
    if (typeof data.isRequired !== "boolean") throw createError("Loại môn học không hợp lệ");
    const semester = data.recommendedSemester;
    if (semester != null && (!Number.isInteger(semester) || semester < 1)) throw createError("Học kỳ khuyến nghị phải là số nguyên dương");
    const entry = await CurriculumSubject.findOneAndUpdate({ _id: entryId, curriculumVersion: versionId }, { $set: { isRequired: data.isRequired, recommendedSemester: semester ?? null } }, { new: true, runValidators: true });
    if (!entry) throw createError("Không tìm thấy môn trong phiên bản", 404);
    return entry;
};

const removeVersionSubject = async (versionId, entryId) => {
    const version = await findDocumentOrThrow(CurriculumVersion, versionId, "phiên bản");
    ensureDraftVersion(version);
    validateObjectId(entryId, "Mã môn trong chương trình");
    const entry = await CurriculumSubject.findOne({ _id: entryId, curriculumVersion: versionId });
    if (!entry) throw createError("Không tìm thấy môn trong phiên bản", 404);
    const [prerequisite, embedded] = await Promise.all([
        Prerequisite.exists({ curriculumVersion: versionId, $or: [{ subject: entry.subject }, { prerequisiteSubject: entry.subject }] }),
        CurriculumSubject.exists({ curriculumVersion: versionId, prerequisites: entry.subject })
    ]);
    if (prerequisite || embedded) throw createError("Môn đang có liên kết tiên quyết; hãy xử lý liên kết trước", 409);
    await entry.deleteOne();
};


// =====================================================
// 8. DIEU KIEN TIEN QUYET
// =====================================================

const hasPrerequisitePath = async (
    versionId,
    startSubjectId,
    targetSubjectId
) => {
    const normalizedStartSubjectId = normalizeObjectId(startSubjectId);
    const normalizedTargetSubjectId = normalizeObjectId(targetSubjectId);

    const prerequisites = await Prerequisite.find({
        curriculumVersion: versionId,
        type: "prerequisite"
    }).lean();

    const prerequisiteGraph = new Map();

    for (const prerequisite of prerequisites) {
        const subjectId = prerequisite.subject.toString();
        const prerequisiteId = prerequisite.prerequisiteSubject.toString();

        if (!prerequisiteGraph.has(subjectId)) {
            prerequisiteGraph.set(subjectId, []);
        }

        prerequisiteGraph.get(subjectId).push(prerequisiteId);
    }

    const visitedSubjectIds = new Set();

    const visitSubject = (subjectId) => {
        if (subjectId === normalizedTargetSubjectId) {
            return true;
        }

        if (visitedSubjectIds.has(subjectId)) {
            return false;
        }

        visitedSubjectIds.add(subjectId);

        const nextSubjectIds = prerequisiteGraph.get(subjectId) || [];

        return nextSubjectIds.some(visitSubject);
    };

    return visitSubject(normalizedStartSubjectId);
};

const addPrerequisite = async (versionId, data) => {
    const version = await findDocumentOrThrow(
        CurriculumVersion,
        versionId,
        "phien ban chuong trinh"
    );

    ensureDraftVersion(version);

    validateObjectId(data.subject, "Subject ID");
    validateObjectId(
        data.prerequisiteSubject,
        "Prerequisite Subject ID"
    );

    const subjectId = normalizeObjectId(data.subject);
    const prerequisiteSubjectId = normalizeObjectId(
        data.prerequisiteSubject
    );

    if (subjectId === prerequisiteSubjectId) {
        throw createError("Mon hoc khong the la dieu kien cua chinh no");
    }

    const subjectCount = await CurriculumSubject.countDocuments({
        curriculumVersion: versionId,
        subject: {
            $in: [data.subject, data.prerequisiteSubject]
        }
    });

    if (subjectCount !== 2) {
        throw createError(
            "Hai mon hoc phai cung thuoc phien ban chuong trinh",
            422
        );
    }

    const prerequisiteType = data.type || "prerequisite";

    if (prerequisiteType === "prerequisite") {
        const createsCycle = await hasPrerequisitePath(
            versionId,
            prerequisiteSubjectId,
            subjectId
        );

        if (createsCycle) {
            throw createError("Dieu kien tien quyet tao thanh chu trinh", 422);
        }
    }

    try {
        const prerequisite = await Prerequisite.create({
            ...data,
            curriculumVersion: versionId
        });

        return prerequisite;
    } catch (error) {
        handleDuplicateError(error);
    }
};

const removePrerequisite = async (versionId, prerequisiteId) => {
    validateObjectId(versionId, "Curriculum Version ID");
    validateObjectId(prerequisiteId, "Prerequisite ID");

    const version = await findDocumentOrThrow(
        CurriculumVersion,
        versionId,
        "phien ban chuong trinh"
    );

    ensureDraftVersion(version);

    const prerequisite = await Prerequisite.findOneAndDelete({
        _id: prerequisiteId,
        curriculumVersion: versionId
    });

    if (!prerequisite) {
        throw createError("Khong tim thay dieu kien tien quyet", 404);
    }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    createFaculty,
    getFaculties,
    updateFacultyName,
    deleteFaculty,
    createMajor,
    getMajors,
    updateMajorName,
    deleteMajor,
    createSubject,
    getSubjects,
    updateSubjectName,
    deleteSubject,
    createCurriculum,
    getCurriculums,
    updateCurriculum,
    createCurriculumVersion,
    getCurriculumVersions,
    updateVersionStatus,
    updateVersionCredits,
    getCurriculumVersionDetail,
    addSubjectToCurriculumVersion,
    updateVersionSubject,
    removeVersionSubject,
    addPrerequisite,
    removePrerequisite
};
