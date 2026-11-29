const curriculumService = require("./curriculum.service");

// =====================================================
// 1. HAM HO TRO TRA PHAN HOI
// =====================================================

const sendResponse = (res, statusCode, data) => {
    return res.status(statusCode).json({
        success: true,
        data
    });
};

// =====================================================
// 2. KHOA
// =====================================================

const getFaculties = async (req, res, next) => {
    try {
        const faculties = await curriculumService.getFaculties();

        return sendResponse(res, 200, faculties);
    } catch (error) {
        next(error);
    }
};

const createFaculty = async (req, res, next) => {
    try {
        const faculty = await curriculumService.createFaculty(req.body);

        return sendResponse(res, 201, faculty);
    } catch (error) {
        next(error);
    }
};

const updateFacultyName = async (req, res, next) => {
    try { return sendResponse(res, 200, await curriculumService.updateFacultyName(req.params.id, req.body.name)); }
    catch (error) { next(error); }
};

const deleteFaculty = async (req, res, next) => {
    try { await curriculumService.deleteFaculty(req.params.id); return res.status(200).json({ success: true, message: "Đã xóa khoa" }); }
    catch (error) { next(error); }
};

// =====================================================
// 3. NGANH HOC
// =====================================================

const getMajors = async (req, res, next) => {
    try {
        const majors = await curriculumService.getMajors(req.query.faculty);

        return sendResponse(res, 200, majors);
    } catch (error) {
        next(error);
    }
};

const createMajor = async (req, res, next) => {
    try {
        const major = await curriculumService.createMajor(req.body);

        return sendResponse(res, 201, major);
    } catch (error) {
        next(error);
    }
};

const updateMajorName = async (req, res, next) => {
    try { return sendResponse(res, 200, await curriculumService.updateMajorName(req.params.id, req.body.name)); } catch (error) { next(error); }
};
const deleteMajor = async (req, res, next) => {
    try { await curriculumService.deleteMajor(req.params.id); return res.json({ success: true, message: "Đã xóa ngành" }); } catch (error) { next(error); }
};

// =====================================================
// 4. MON HOC
// =====================================================

const getSubjects = async (req, res, next) => {
    try {
        const subjects = await curriculumService.getSubjects();

        return sendResponse(res, 200, subjects);
    } catch (error) {
        next(error);
    }
};

const createSubject = async (req, res, next) => {
    try {
        const subject = await curriculumService.createSubject(req.body);

        return sendResponse(res, 201, subject);
    } catch (error) {
        next(error);
    }
};

const updateSubjectName = async (req, res, next) => {
    try { return sendResponse(res, 200, await curriculumService.updateSubjectName(req.params.id, req.body.subjectName)); } catch (error) { next(error); }
};
const deleteSubject = async (req, res, next) => {
    try { await curriculumService.deleteSubject(req.params.id); return res.json({ success: true, message: "Đã xóa môn học" }); } catch (error) { next(error); }
};

// =====================================================
// 5. CHUONG TRINH DAO TAO
// =====================================================

const getCurriculums = async (req, res, next) => {
    try {
        const curriculums = await curriculumService.getCurriculums();

        return sendResponse(res, 200, curriculums);
    } catch (error) {
        next(error);
    }
};

const createCurriculum = async (req, res, next) => {
    try {
        const curriculum = await curriculumService.createCurriculum(req.body);

        return sendResponse(res, 201, curriculum);
    } catch (error) {
        next(error);
    }
};

const updateCurriculum = async (req, res, next) => { try { return sendResponse(res, 200, await curriculumService.updateCurriculum(req.params.id, req.body)); } catch (error) { next(error); } };

// =====================================================
// 6. PHIEN BAN CHUONG TRINH
// =====================================================

const getCurriculumVersions = async (req, res, next) => {
    try {
        const versions = await curriculumService.getCurriculumVersions(
            req.query.curriculum
        );

        return sendResponse(res, 200, versions);
    } catch (error) {
        next(error);
    }
};

const createCurriculumVersion = async (req, res, next) => {
    try {
        const version = await curriculumService.createCurriculumVersion(
            req.body
        );

        return sendResponse(res, 201, version);
    } catch (error) {
        next(error);
    }
};

const updateVersionStatus = async (req, res, next) => { try { return sendResponse(res, 200, await curriculumService.updateVersionStatus(req.params.versionId, req.body.status)); } catch (error) { next(error); } };
const updateVersionCredits = async (req, res, next) => { try { return sendResponse(res, 200, await curriculumService.updateVersionCredits(req.params.versionId, req.body.totalCreditsRequired)); } catch (error) { next(error); } };

const getCurriculumVersionDetail = async (req, res, next) => {
    try {
        const version = await curriculumService.getCurriculumVersionDetail(
            req.params.versionId
        );

        return sendResponse(res, 200, version);
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 7. MON HOC VA TIEN QUYET CUA PHIEN BAN
// =====================================================

const addSubjectToCurriculumVersion = async (req, res, next) => {
    try {
        const curriculumSubject = await curriculumService.addSubjectToCurriculumVersion(
            req.params.versionId,
            req.body
        );

        return sendResponse(res, 201, curriculumSubject);
    } catch (error) {
        next(error);
    }
};

const updateVersionSubject = async (req, res, next) => { try { return sendResponse(res, 200, await curriculumService.updateVersionSubject(req.params.versionId, req.params.entryId, req.body)); } catch (error) { next(error); } };
const removeVersionSubject = async (req, res, next) => { try { await curriculumService.removeVersionSubject(req.params.versionId, req.params.entryId); return res.json({ success: true, message: "Đã xóa môn khỏi phiên bản" }); } catch (error) { next(error); } };

const addPrerequisite = async (req, res, next) => {
    try {
        const prerequisite = await curriculumService.addPrerequisite(
            req.params.versionId,
            req.body
        );

        return sendResponse(res, 201, prerequisite);
    } catch (error) {
        next(error);
    }
};

const removePrerequisite = async (req, res, next) => {
    try {
        await curriculumService.removePrerequisite(
            req.params.versionId,
            req.params.prerequisiteId
        );

        return res.status(204).end();
    } catch (error) {
        next(error);
    }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    getFaculties,
    createFaculty,
    updateFacultyName,
    deleteFaculty,
    getMajors,
    createMajor,
    updateMajorName,
    deleteMajor,
    getSubjects,
    createSubject,
    updateSubjectName,
    deleteSubject,
    getCurriculums,
    createCurriculum,
    updateCurriculum,
    getCurriculumVersions,
    createCurriculumVersion,
    updateVersionStatus,
    updateVersionCredits,
    getCurriculumVersionDetail,
    addSubjectToCurriculumVersion,
    updateVersionSubject,
    removeVersionSubject,
    addPrerequisite,
    removePrerequisite
};
