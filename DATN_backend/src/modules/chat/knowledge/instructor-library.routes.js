const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const fs = require("fs");
const authenticate = require("../../../middlewares/auth.middleware");
const { authorize } = require("../../../middlewares/role.middleware");
const { requirePermission } = require("../../../middlewares/permission.middleware");
const { uploadKnowledgeFile } = require("../../../middlewares/upload.middleware");
const Course = require("../../attendance/models/course-class.model");
const { ensureCourseClassAccess } = require("../../attendance/course-access.service");
const Document = require("./models/knowledge-document.model");
const { uploadKnowledgeDocument } = require("./knowledge.controller");
const { clearCache } = require("../services/retrieval-cache.service");
const router = express.Router();
router.use(authenticate, authorize("instructor"), requirePermission("attendance:write"));
router.use("/:classId", async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.classId)) return res.sendStatus(404);
        const course = await Course.findById(req.params.classId);
        if (!course) return res.sendStatus(404);
        await ensureCourseClassAccess(course, req.user);
        req.knowledgeCourse = course;
        next();
    } catch (error) { next(error); }
});
router.get("/:classId", async (req, res, next) => { try {
    const data = await Document.find({ courseClass: req.params.classId, uploadedBy: req.user.userId }).select("title description category fileName fileType processingStatus status").sort({ createdAt: -1 }).lean();
    res.json({ success: true, data });
} catch (error) { next(error); } });
router.post("/:classId", uploadKnowledgeFile, (req, res, next) => {
    req.body.scope = "public";
    uploadKnowledgeDocument(req, res, next);
});
router.patch("/:classId/:id", async (req, res, next) => { try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
    const update = {};
    if (typeof req.body.title === "string" && req.body.title.trim()) update.title = req.body.title.trim().slice(0, 200);
    if (typeof req.body.description === "string") update.description = req.body.description.trim().slice(0, 2000);
    if (req.body.withdraw === true) update.status = "inactive";
    if (!Object.keys(update).length) return res.status(400).json({ message: "Thông tin không hợp lệ" });
    const doc = await Document.findOneAndUpdate({ _id: req.params.id, courseClass: req.params.classId, uploadedBy: req.user.userId }, { $set: update }, { returnDocument: "after", runValidators: true });
    if (!doc) return res.sendStatus(404);
    clearCache(); res.json({ success: true });
} catch (error) { next(error); } });
router.get("/:classId/:id/file", async (req, res, next) => { try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.sendStatus(404);
    const doc = await Document.findOne({ _id: req.params.id, courseClass: req.params.classId, uploadedBy: req.user.userId }).lean();
    const base = path.resolve(__dirname, "../../../uploads/knowledge");
    const file = doc?.filePath && path.resolve(doc.filePath);
    if (!file || !file.startsWith(base + path.sep) || !fs.existsSync(file)) return res.sendStatus(404);
    return res.download(file, path.basename(doc.fileName));
} catch (error) { next(error); } });
module.exports = router;
