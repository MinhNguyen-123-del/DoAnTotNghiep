const express = require("express");
const authenticate = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");
const { requirePermission } = require("../../middlewares/permission.middleware");
const service = require("./user.service");

const router = express.Router();
router.get("/health", (_req, res) => res.json({ success: true, message: "Users API is running" }));
router.use(authenticate, authorize("admin"), requirePermission("users:manage"));

const handle = (fn) => async (req, res, next) => {
    try { const { data, status = 200 } = await fn(req); return res.status(status).json({ success: true, data }); }
    catch (err) { return next(err); }
};

router.get("/", handle(async (req) => ({ data: await service.listUsers(req.query) })));
router.get("/instructors", handle(async (req) => ({ data: await service.listUsers(req.query, "instructor") })));
router.post("/staff", handle(async (req) => ({ data: await service.createStaff(req), status: 201 })));
router.get("/:userId", handle(async (req) => ({ data: await service.getUser(req.params.userId) })));
router.patch("/:userId/status", handle(async (req) => ({ data: await service.changeStatus(req, req.params.userId) })));
router.patch("/:userId/staff-verification", handle(async (req) => ({ data: await service.verifyStaff(req, req.params.userId) })));
router.patch("/instructors/:userId/faculty", handle(async (req) => ({ data: await service.assignInstructorFaculty(req, req.params.userId) })));

module.exports = router;
