
const express = require("express");
const mongoose = require("mongoose");

const router = express.Router();

const studentController = require("./student.controller");

const authenticate = require("../../middlewares/auth.middleware");
const studentScheduleRoutes = require(
    "./student-schedule.routes"
);
const {
    authorize
} = require("../../middlewares/role.middleware");

const StudentProfile = require("./student-profile.model");
const User = require("../users/user.model");

const AdministrativeClass = require(
    "../administrative-class/administrative-class.model"
);

const Major = require(
    "../curriculums/major.model"
);

const Faculty = require(
    "../curriculums/faculty.model"
);
const { requirePermission } = require("../../middlewares/permission.middleware");
const studentAdminService = require("./student-admin.service");
const { checkStudentAccess } = require("../../middlewares/student-access.middleware");
const consultation = require("../study-plans/consultation.service");
router.get("/:studentId/consultations", authenticate, authorize("student","advisor"), requirePermission("academic:read"), checkStudentAccess(), async (req,res,next)=>{try{return res.json({success:true,data:await consultation.list(req.params.studentId)});}catch(error){next(error);}});
router.post("/:studentId/consultations", authenticate, authorize("student","advisor"), requirePermission("academic:read"), checkStudentAccess(), async (req,res,next)=>{try{return res.status(201).json({success:true,data:await consultation.create(req.targetStudent,req.user,req.body)});}catch(error){next(error);}});

// =====================================================
// 1. TRUY VẤN ĐẦY ĐỦ THÔNG TIN HỒ SƠ SINH VIÊN
// =====================================================

const populateStudentProfile = (query) => {
    return query

        // Lấy thông tin tài khoản
        .populate({
            path: "user",
            select: "email status"
        })

        // Lấy thông tin lớp hành chính
        .populate({
            path: "administrativeClass",

            model: AdministrativeClass,

            select: "classCode className major cohort status",

            // Lấy ngành học từ lớp hành chính
            populate: {
                path: "major",

                model: Major,

                select: "majorCode name faculty status",

                // Lấy khoa từ ngành học
                populate: {
                    path: "faculty",

                    model: Faculty,

                    select: "facultyCode name status"
                }
            }
        })

        // Lấy chương trình đào tạo
        .populate({
            path: "curriculum",

            select: "curriculumCode name"
        })

        // Lấy phiên bản chương trình đào tạo
        .populate({
            path: "curriculumVersion",

            select: "versionCode name cohort status totalCreditsRequired"
        });
};

// =====================================================
// 2. CHUẨN HÓA DỮ LIỆU TRẢ VỀ FRONTEND
// =====================================================

const formatStudentProfile = (profile) => {
    if (!profile) return null;

    const administrativeClass =
        profile.administrativeClass;

    const major =
        administrativeClass?.major;

    const faculty =
        major?.faculty;

    return {
        ...profile,

        // Ưu tiên thông tin ngành từ Collection majors
        major:
            major && major.name
                ? {
                    _id: major._id,
                    code: major.majorCode,
                    name: major.name
                }
                : profile.major ?? null,

        // Ưu tiên thông tin khoa từ Collection faculties
        faculty:
            faculty && faculty.name
                ? {
                    _id: faculty._id,
                    code: faculty.facultyCode,
                    name: faculty.name
                }
                : profile.faculty ?? null,

        // Thông tin lớp hành chính
        administrativeClass:
            administrativeClass ?? null
    };
};

// =====================================================
// 3. LẤY HỒ SƠ SINH VIÊN ĐANG ĐĂNG NHẬP
// =====================================================

router.get("/me", authenticate, async (req, res, next) => {
    try {

        // Kiểm tra vai trò
        if (req.user.role !== "student") {

            return res.status(403).json({
                success: false,
                message: "Chỉ sinh viên có thể xem hồ sơ này"
            });

        }

        // Truy vấn hồ sơ và các dữ liệu liên kết
        const profile = await populateStudentProfile(
            StudentProfile.findOne({
                user: req.user.userId
            })
        ).lean();

        // Kiểm tra hồ sơ tồn tại
        if (!profile) {

            return res.status(404).json({
                success: false,
                message:
                    "Chưa có hồ sơ sinh viên. Vui lòng liên hệ phòng đào tạo."
            });

        }

        // Trả về hồ sơ đã chuẩn hóa
        return res.status(200).json({
            success: true,

            data: formatStudentProfile(profile)
        });

    } catch (error) {

        next(error);

    }
});

// =====================================================
// 4. CẬP NHẬT HỒ SƠ CÁ NHÂN SINH VIÊN
// =====================================================

router.patch("/me", authenticate, async (req, res, next) => {
    try {

        // Kiểm tra quyền truy cập
        if (req.user.role !== "student") {

            return res.status(403).json({
                success: false,
                message:
                    "Chỉ sinh viên có thể cập nhật hồ sơ cá nhân"
            });

        }

        const body = req.body;

        if (
            !body ||
            typeof body !== "object" ||
            Array.isArray(body)
        ) {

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

        // =============================================
        // Kiểm tra ngày sinh
        // =============================================

        if (dateOfBirth !== undefined) {

            if (
                dateOfBirth === null ||
                dateOfBirth === ""
            ) {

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

        // =============================================
        // Kiểm tra giới tính
        // =============================================

        if (gender !== undefined) {

            if (
                !["male", "female", "other"].includes(gender)
            ) {

                return res.status(400).json({
                    success: false,
                    message: "Giới tính không hợp lệ"
                });

            }

            updateData.gender = gender;

        }

        // =============================================
        // Kiểm tra số điện thoại
        // =============================================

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

        // =============================================
        // Kiểm tra địa chỉ
        // =============================================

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
                        message:
                            "Địa chỉ không hợp lệ hoặc vượt quá 500 ký tự"
                    });

                }

                updateData.address =
                    address.trim() || null;

            }

        }

        // =============================================
        // Kiểm tra dữ liệu cập nhật
        // =============================================

        if (Object.keys(updateData).length === 0) {

            return res.status(400).json({
                success: false,
                message: "Không có thông tin cần cập nhật"
            });

        }

        // =============================================
        // Cập nhật và lấy đầy đủ thông tin hồ sơ
        // =============================================

        const profile = await populateStudentProfile(

            StudentProfile.findOneAndUpdate(
                {
                    user: req.user.userId
                },
                {
                    $set: updateData
                },
                {
                    returnDocument: "after",

                    runValidators: true
                }
            )

        ).lean();

        // Kiểm tra hồ sơ tồn tại
        if (!profile) {

            return res.status(404).json({
                success: false,
                message: "Không tìm thấy hồ sơ sinh viên"
            });

        }

        return res.status(200).json({
            success: true,

            message: "Cập nhật hồ sơ thành công",

            data: formatStudentProfile(profile)
        });

    } catch (error) {

        next(error);

    }
});

// =====================================================
// 5. KIỂM TRA TÀI KHOẢN CÓ THỂ TẠO HỒ SƠ
// =====================================================

router.get(
    "/available-account",

    authenticate,

    authorize("admin"),

    async (req, res, next) => {
        try {

            const email =
                typeof req.query.email === "string"
                    ? req.query.email.trim().toLowerCase()
                    : "";

            if (!email) {

                return res.status(400).json({
                    success: false,
                    message: "Vui lòng nhập email tài khoản"
                });

            }

            const user = await User.findOne({
                email,

                role: "student",
                provisioningToken: null
            })
                .select("email status")
                .lean();

            if (!user) {

                return res.status(404).json({
                    success: false,
                    message: "Không tìm thấy tài khoản sinh viên"
                });

            }

            const existingProfile =
                await StudentProfile.exists({
                    user: user._id
                });

            if (existingProfile) {

                return res.status(409).json({
                    success: false,
                    message: "Tài khoản đã có hồ sơ sinh viên"
                });

            }

            return res.json({
                success: true,

                data: user
            });

        } catch (error) {

            next(error);

        }
    }
);

// =====================================================
// 6. LẤY DANH SÁCH SINH VIÊN - ADMIN
// =====================================================

router.get("/statistics", authenticate, authorize("admin"), async (req, res, next) => {
    try {
        const [result] = await StudentProfile.aggregate([{
            $facet: {
                totals: [{ $group: { _id: null, total: { $sum: 1 }, studying: { $sum: { $cond: [{ $eq: ["$academicStatus", "studying"] }, 1, 0] } }, unassigned: { $sum: { $cond: [{ $eq: [{ $ifNull: ["$administrativeClass", null] }, null] }, 1, 0] } } } }],
                cohorts: [{ $match: { cohort: { $type: "string", $ne: "" } } }, { $group: { _id: "$cohort", count: { $sum: 1 }, latestAdmissionYear: { $max: "$admissionYear" } } }, { $sort: { latestAdmissionYear: -1, _id: 1 } }, { $project: { _id: 0, cohort: "$_id", count: 1, latestAdmissionYear: 1 } }]
            }
        }]);
        const totals = result.totals[0] || { total: 0, studying: 0, unassigned: 0 };
        return res.json({ success: true, data: { total: totals.total, studying: totals.studying, unassigned: totals.unassigned, cohortCount: result.cohorts.length, cohorts: result.cohorts } });
    } catch (error) { next(error); }
});

router.get(
    "/",

    authenticate,

    authorize("admin"),

    async (req, res, next) => {
        try {

            const page = Math.max(
                1,
                Number.parseInt(req.query.page, 10) || 1
            );

            const limit = Math.min(
                100,

                Math.max(
                    1,
                    Number.parseInt(req.query.limit, 10) || 20
                )
            );

            const search =
                typeof req.query.search === "string"
                    ? req.query.search.trim().slice(0, 100)
                    : "";

            const escaped = search.replace(
                /[.*+?^${}()|[\]\\]/g,
                "\\$&"
            );

            const filter = search
                ? {
                    $or: [
                        {
                            studentCode: {
                                $regex: escaped,
                                $options: "i"
                            }
                        },
                        {
                            fullName: {
                                $regex: escaped,
                                $options: "i"
                            }
                        }
                    ]
                }
                : {};

            const { faculty, major, cohort, administrativeClass, academicStatus } = req.query;
            for (const [label, id] of Object.entries({ faculty, major, administrativeClass })) {
                if (id !== undefined && (typeof id !== "string" || !mongoose.isValidObjectId(id))) {
                    return res.status(400).json({ success: false, message: `${label} khong hop le` });
                }
            }
            if (cohort !== undefined) {
                if (typeof cohort !== "string" || !cohort.trim() || cohort.length > 100) return res.status(400).json({ success: false, message: "Khoa tuyen sinh khong hop le" });
                filter.cohort = cohort.trim();
            }
            if (academicStatus !== undefined) {
                if (!["studying", "reserved", "graduated", "suspended", "withdrawn"].includes(academicStatus)) return res.status(400).json({ success: false, message: "Trang thai hoc tap khong hop le" });
                filter.academicStatus = academicStatus;
            }
            if (administrativeClass) filter.administrativeClass = administrativeClass;
            if (major || faculty) {
                const majorFilter = {};
                if (major) majorFilter._id = major;
                if (faculty) majorFilter.faculty = faculty;
                const majors = await Major.find(majorFilter).select("_id majorCode faculty").lean();
                const classes = await AdministrativeClass.find({ major: { $in: majors.map(item => item._id) } }).select("_id").lean();
                const classIds = classes.map(item => item._id);
                const majorCodes = majors.map(item => item.majorCode);
                const codes = faculty ? await require("../curriculums/faculty.model").find({ _id: faculty }).distinct("facultyCode") : [];
                const profileConditions = [];
                if (major) profileConditions.push({ "major.code": { $in: majorCodes } });
                if (faculty) profileConditions.push({ "faculty.code": { $in: codes } });
                filter.$and = [{ $or: [
                    { $and: profileConditions },
                    { $and: [{ $or: [{ "major.code": { $exists: false } }, { "major.code": null }, { "major.code": "" }, { "faculty.code": { $exists: false } }, { "faculty.code": null }, { "faculty.code": "" }] }, { administrativeClass: { $in: classIds } }] }
                ] }];
            }

            const [students, total] =
                await Promise.all([

                    populateStudentProfile(StudentProfile.find(filter)

                        .select(
                            "studentCode fullName user faculty major cohort admissionYear academicStatus administrativeClass curriculum curriculumVersion"
                        )

                    )

                        .sort({
                            studentCode: 1,
                            _id: 1
                        })

                        .skip((page - 1) * limit)

                        .limit(limit)

                        .lean(),

                    StudentProfile.countDocuments(filter)

                ]);

            return res.json({
                success: true,

                data: students.map(formatStudentProfile),

                total,

                page,

                limit
            });

        } catch (error) {

            next(error);

        }
    }
);

// Admin cap nhat thong tin hanh chinh; lop va trang thai co luong rieng.
router.patch(
    "/:studentId",
    authenticate,
    authorize("admin"),
    requirePermission("users:manage"),
    async (req, res, next) => {
        try {
            const student = await studentAdminService.updateProfile(req.params.studentId, req.body, req.user);
            const result = await populateStudentProfile(StudentProfile.findById(student._id)).lean();
            return res.json({ success: true, message: "Cap nhat ho so thanh cong", data: formatStudentProfile(result) });
        } catch (error) { next(error); }
    }
);

router.patch('/:studentId/education', authenticate, authorize('admin'), requirePermission('users:manage'), async (req, res, next) => {
    try {
        const student = await studentAdminService.updateEducation(req.params.studentId, req.body, req.user);
        const result = await populateStudentProfile(StudentProfile.findById(student._id)).lean();
        return res.json({ success: true, message: 'Cập nhật thông tin đào tạo thành công', data: formatStudentProfile(result) });
    } catch (error) { next(error); }
});

router.patch(
    "/:studentId/academic-status",
    authenticate,
    authorize("admin"),
    requirePermission("users:manage"),
    async (req, res, next) => {
        try {
            const student = await studentAdminService.changeAcademicStatus(req.params.studentId, req.body, req.user);
            const result = await populateStudentProfile(StudentProfile.findById(student._id)).lean();
            return res.json({ success: true, message: "Cap nhat trang thai hoc tap thanh cong", data: formatStudentProfile(result) });
        } catch (error) { next(error); }
    }
);

// =====================================================
// 7. KIỂM TRA API STUDENTS
// =====================================================

router.get("/health", (req, res) => {

    return res.status(200).json({
        success: true,

        message: "Students API is running"
    });

});

// =====================================================
// 8. XEM CHI TIẾT HỒ SƠ SINH VIÊN - ADMIN
// =====================================================

router.get(
    "/:studentId",

    authenticate,

    authorize("admin"),

    async (req, res, next) => {
        try {

            const { studentId } = req.params;

            if (!mongoose.isValidObjectId(studentId)) {

                return res.status(400).json({
                    success: false,

                    message: "Mã hồ sơ sinh viên không hợp lệ"
                });

            }

            const student =
                await populateStudentProfile(

                    StudentProfile.findById(studentId)

                        .select(
                            "studentCode fullName dateOfBirth gender phone address faculty major cohort admissionYear academicStatus user administrativeClass curriculum curriculumVersion"
                        )

                ).lean();

            if (!student) {

                return res.status(404).json({
                    success: false,

                    message: "Không tìm thấy hồ sơ sinh viên"
                });

            }

            return res.json({
                success: true,

                data: formatStudentProfile(student)
            });

        } catch (error) {

            next(error);

        }
    }
);

// =====================================================
// 9. TẠO HỒ SƠ SINH VIÊN - ADMIN
// =====================================================

router.post("/with-account", authenticate, authorize("admin"), requirePermission("users:manage"), async (req, res, next) => {
    try { return res.status(201).json({ success: true, data: await require("./student-provision.service").createAccountAndStudent(req) }); }
    catch (error) { return next(error); }
});

router.post(
    "/",

    authenticate,

    authorize("admin"),

    studentController.createStudent
);
// API lịch học và lịch thi cá nhân

router.use(
    "/me/schedule",
    studentScheduleRoutes
);
// =====================================================
// 10. EXPORT ROUTER
// =====================================================

module.exports = router;
