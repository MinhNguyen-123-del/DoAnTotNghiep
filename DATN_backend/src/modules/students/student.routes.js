
const express = require("express");
const router = express.Router();

const studentController = require("./student.controller");
const authenticate = require("../../middlewares/auth.middleware");
const { authorize } = require("../../middlewares/role.middleware");
const StudentProfile = require("./student-profile.model");
const User = require("../users/user.model");
const mongoose = require("mongoose");

router.get("/me", authenticate, async (req, res, next) => {
    try {
        if (req.user.role !== "student") return res.status(403).json({ success: false, message: "Chỉ sinh viên có thể xem hồ sơ này" });
        const profile = await StudentProfile.findOne({ user: req.user.userId }).lean();
        if (!profile) return res.status(404).json({ success: false, message: "Chưa có hồ sơ sinh viên. Vui lòng liên hệ phòng đào tạo." });
        return res.json({ success: true, data: profile });
    } catch (error) { next(error); }
});
// =====================================================
// CẬP NHẬT HỒ SƠ CÁ NHÂN CỦA SINH VIÊN
// =====================================================

router.patch("/me", authenticate, async (req, res, next) => {
    try {
        // 1. Kiểm tra quyền truy cập
        if (req.user.role !== "student") {
            return res.status(403).json({
                success: false,
                message: "Chỉ sinh viên có thể cập nhật hồ sơ cá nhân"
            });
        }

        const body = req.body;

        if (!body || typeof body !== "object" || Array.isArray(body)) {
            return res.status(400).json({
                success: false,
                message: "Dữ liệu cập nhật không hợp lệ"
            });
        }

        const {
            dateOfBirth,
            gender,
            phone,
            address
        } = body;

        const updateData = {};

        // 2. Kiểm tra ngày sinh
        if (dateOfBirth !== undefined) {
            if (dateOfBirth === null || dateOfBirth === "") {
                updateData.dateOfBirth = null;
            } else {
                if (
                    typeof dateOfBirth !== "string" ||
                    !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Ngày sinh không hợp lệ"
                    });
                }

                const birthDate = new Date(dateOfBirth);

                if (
                    Number.isNaN(birthDate.getTime()) ||
                    birthDate.toISOString().slice(0, 10) !== dateOfBirth ||
                    birthDate > new Date()
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Ngày sinh không hợp lệ"
                    });
                }

                updateData.dateOfBirth = birthDate;
            }
        }

        // 3. Kiểm tra giới tính
        if (gender !== undefined) {
            if (!["male", "female", "other"].includes(gender)) {
                return res.status(400).json({
                    success: false,
                    message: "Giới tính không hợp lệ"
                });
            }

            updateData.gender = gender;
        }

        // 4. Kiểm tra số điện thoại
        if (phone !== undefined) {
            if (phone === null || phone === "") {
                updateData.phone = null;
            } else {
                if (
                    typeof phone !== "string" ||
                    !/^\+?[0-9]{9,15}$/.test(phone.trim())
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Số điện thoại không hợp lệ"
                    });
                }

                updateData.phone = phone.trim();
            }
        }

        // 5. Kiểm tra địa chỉ
        if (address !== undefined) {
            if (address === null || address === "") {
                updateData.address = null;
            } else {
                if (
                    typeof address !== "string" ||
                    address.trim().length > 500
                ) {
                    return res.status(400).json({
                        success: false,
                        message: "Địa chỉ không hợp lệ hoặc vượt quá 500 ký tự"
                    });
                }

                updateData.address = address.trim() || null;
            }
        }

        // 6. Kiểm tra dữ liệu cập nhật
        if (Object.keys(updateData).length === 0) {
            return res.status(400).json({
                success: false,
                message: "Không có thông tin cần cập nhật"
            });
        }

        // 7. Cập nhật hồ sơ của sinh viên đang đăng nhập
        const profile = await StudentProfile.findOneAndUpdate(
            {
                user: req.user.userId
            },
            {
                $set: updateData
            },
            {
                new: true,
                runValidators: true
            }
        ).lean();

        // 8. Kiểm tra hồ sơ tồn tại
        if (!profile) {
            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hồ sơ sinh viên"
            });
        }

        // 9. Trả về kết quả
        return res.status(200).json({
            success: true,
            message: "Cập nhật hồ sơ thành công",
            data: profile
        });

    } catch (error) {
        next(error);
    }
});
router.get("/available-account", authenticate, authorize("admin"), async (req, res, next) => {
    try {
        const email = typeof req.query.email === "string" ? req.query.email.trim().toLowerCase() : "";
        if (!email) return res.status(400).json({ success: false, message: "Vui lòng nhập email tài khoản" });
        const user = await User.findOne({ email, role: "student" }).select("email status").lean();
        if (!user) return res.status(404).json({ success: false, message: "Không tìm thấy tài khoản sinh viên" });
        if (await StudentProfile.exists({ user: user._id })) return res.status(409).json({ success: false, message: "Tài khoản đã có hồ sơ sinh viên" });
        return res.json({ success: true, data: user });
    } catch (error) { next(error); }
});

// Danh sách hồ sơ chỉ dành cho quản trị viên.
router.get("/", authenticate, authorize("admin"), async (req, res, next) => {
    try {
        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 20));
        const search = typeof req.query.search === "string" ? req.query.search.trim().slice(0, 100) : "";
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const filter = search ? { $or: [{ studentCode: { $regex: escaped, $options: "i" } }, { fullName: { $regex: escaped, $options: "i" } }] } : {};
        const [students, total] = await Promise.all([
            StudentProfile.find(filter).select("studentCode fullName user major cohort admissionYear academicStatus administrativeClass")
                .populate("user", "email").populate("administrativeClass", "classCode className")
                .sort({ studentCode: 1, _id: 1 }).skip((page - 1) * limit).limit(limit).lean(),
            StudentProfile.countDocuments(filter)
        ]);
        return res.json({ success: true, data: students, total, page, limit });
    } catch (error) { next(error); }
});

// Kiểm tra API Students
router.get("/health", (req, res) => {
    return res.status(200).json({
        success: true,
        message: "Students API is running"
    });
});

// Chi tiết hồ sơ chỉ dành cho quản trị viên.
router.get("/:studentId", authenticate, authorize("admin"), async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.studentId)) return res.status(400).json({ success: false, message: "Mã hồ sơ sinh viên không hợp lệ" });
        const student = await StudentProfile.findById(req.params.studentId)
            .select("studentCode fullName dateOfBirth gender phone address faculty major cohort admissionYear academicStatus user administrativeClass curriculum curriculumVersion")
            .populate("user", "email status")
            .populate("administrativeClass", "classCode className cohort")
            .populate("curriculum", "curriculumCode name")
            .populate("curriculumVersion", "versionCode name cohort status totalCreditsRequired")
            .lean();
        if (!student) return res.status(404).json({ success: false, message: "Không tìm thấy hồ sơ sinh viên" });
        return res.json({ success: true, data: student });
    } catch (error) { next(error); }
});

// Tạo hồ sơ sinh viên
router.post("/", authenticate, authorize("admin"), studentController.createStudent);

module.exports = router;
