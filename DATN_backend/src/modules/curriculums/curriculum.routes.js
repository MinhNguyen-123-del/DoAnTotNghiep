const express = require("express");

const curriculumController = require("./curriculum.controller");
const authenticate = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");
const mongoose = require("mongoose");
const Semester = require("../academic/models/semester.model");

const router = express.Router();

router.get("/health", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "Curriculums API is running"
    });
});

// =====================================================
// 1. KHOA, NGANH VA MON HOC
// =====================================================

router
    .route("/faculties")
    .get(curriculumController.getFaculties)
    .post(authenticate, authorize("admin"), curriculumController.createFaculty);

router.patch("/faculties/:id", authenticate, authorize("admin"), curriculumController.updateFacultyName);
router.delete("/faculties/:id", authenticate, authorize("admin"), curriculumController.deleteFaculty);

router.get("/semesters", authenticate, authorize("admin"), async (req, res, next) => {
    try { return res.json({ success: true, data: await Semester.find().sort({ startDate: -1 }).lean() }); } catch (error) { next(error); }
});
router.post("/semesters", authenticate, authorize("admin"), async (req, res, next) => {
    try {
        const { semesterCode, semesterName, academicYear, startDate, endDate, status } = req.body;
        const semester = await Semester.create({ semesterCode, semesterName, academicYear, startDate, endDate, status });
        return res.status(201).json({ success: true, data: semester });
    } catch (error) { if (error.name === "ValidationError" || error.name === "CastError" || error.code === 11000) return res.status(400).json({ success: false, message: error.code === 11000 ? "Mã học kỳ đã tồn tại" : error.message }); next(error); }
});
router.patch("/semesters/:id", authenticate, authorize("admin"), async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.id)) return res.status(400).json({ success: false, message: "Học kỳ không hợp lệ" });
        const semester = await Semester.findById(req.params.id);
        if (!semester) return res.status(404).json({ success: false, message: "Không tìm thấy học kỳ" });
        for (const field of ["semesterName", "academicYear", "startDate", "endDate", "status"]) if (req.body[field] !== undefined) semester[field] = req.body[field];
        await semester.save(); return res.json({ success: true, data: semester });
    } catch (error) { if (error.name === "ValidationError" || error.name === "CastError") return res.status(400).json({ success: false, message: error.message }); next(error); }
});

router
    .route("/majors")
    .get(curriculumController.getMajors)
    .post(authenticate, authorize("admin"), curriculumController.createMajor);

router.patch("/majors/:id", authenticate, authorize("admin"), curriculumController.updateMajorName);
router.delete("/majors/:id", authenticate, authorize("admin"), curriculumController.deleteMajor);

router
    .route("/subjects")
    .get(curriculumController.getSubjects)
    .post(authenticate, authorize("admin"), curriculumController.createSubject);

router.patch("/subjects/:id", authenticate, authorize("admin"), curriculumController.updateSubjectName);
router.delete("/subjects/:id", authenticate, authorize("admin"), curriculumController.deleteSubject);

// =====================================================
// 2. CHUONG TRINH VA PHIEN BAN
// =====================================================

router
    .route("/")
    .get(curriculumController.getCurriculums)
    .post(authenticate, authorize("admin"), curriculumController.createCurriculum);

router.patch("/:id", authenticate, authorize("admin"), curriculumController.updateCurriculum);

router
    .route("/versions")
    .get(curriculumController.getCurriculumVersions)
    .post(authenticate, authorize("admin"), curriculumController.createCurriculumVersion);

router.patch("/versions/:versionId/status", authenticate, authorize("admin"), curriculumController.updateVersionStatus);
router.patch("/versions/:versionId/credits", authenticate, authorize("admin"), curriculumController.updateVersionCredits);

router.get(
    "/versions/:versionId",
    curriculumController.getCurriculumVersionDetail
);

// =====================================================
// 3. QUY TAC CUA PHIEN BAN
// =====================================================

router.post(
    "/versions/:versionId/subjects",
    authenticate,
    authorize("admin"),
    curriculumController.addSubjectToCurriculumVersion
);

router.patch("/versions/:versionId/subjects/:entryId", authenticate, authorize("admin"), curriculumController.updateVersionSubject);
router.delete("/versions/:versionId/subjects/:entryId", authenticate, authorize("admin"), curriculumController.removeVersionSubject);

router.post(
    "/versions/:versionId/prerequisites",
    authenticate,
    authorize("admin"),
    curriculumController.addPrerequisite
);

router.delete(
    "/versions/:versionId/prerequisites/:prerequisiteId",
    authenticate,
    authorize("admin"),
    curriculumController.removePrerequisite
);

module.exports = router;
