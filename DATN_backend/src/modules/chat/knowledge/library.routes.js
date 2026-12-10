const express = require("express");
const path = require("path");
const fs = require("fs");
const authenticate = require("../../../middlewares/auth.middleware");
const { authorize } = require("../../../middlewares/role.middleware");
const Document = require("./models/knowledge-document.model");
const { studentDocumentQuery } = require("./library-access.service");
const Course = require("../../attendance/models/course-class.model");
const router = express.Router();

router.use(authenticate, authorize("student"));

router.get("/", async (req, res, next) => {
    try {
        const publicQuery = await studentDocumentQuery(req.user.userId);
        const documents = await Document.find(publicQuery)
            .select("title description fileName fileType category academicYear version courseClass subject")
            .populate("courseClass", "name subject").populate("subject", "subjectName subjectCode")
            .sort({ createdAt: -1 }).lean();
        const courses = await Course.find({ _id: { $in: publicQuery.$or[1].courseClass.$in } }).select("name subject").populate("subject", "subjectName subjectCode").lean();
        res.json({ success: true, data: documents, courses });
    } catch (error) { next(error); }
});

router.get("/:id/file", async (req, res, next) => {
    try {
        if (!require("mongoose").isValidObjectId(req.params.id)) return res.sendStatus(404);
        const publicQuery = await studentDocumentQuery(req.user.userId);
        const document = await Document.findOne({ ...publicQuery, _id: req.params.id }).lean();
        if (!document || !document.filePath) return res.sendStatus(404);
        const base = path.resolve(__dirname, "../../../uploads/knowledge");
        const file = path.resolve(document.filePath);
        if (!file.startsWith(base + path.sep) || !fs.existsSync(file)) return res.sendStatus(404);
        if (req.query.preview === "1" && document.fileType === "pdf") { res.type("application/pdf"); return res.sendFile(file); }
        return res.download(file, path.basename(document.fileName));
    } catch (error) { next(error); }
});

module.exports = router;
