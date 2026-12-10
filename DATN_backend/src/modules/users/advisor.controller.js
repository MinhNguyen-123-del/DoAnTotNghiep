
const advisorService = require(
    "./advisor.service"
);
const userService = require("./user.service");
const mongoose = require("mongoose");

// =====================================================
// 1. DANH SACH CO VAN
// =====================================================

const getAdvisors = async (req, res, next) => {
    try {
        const data =
            await advisorService.getAdvisors(
                req.query
            );

        return res.status(200).json({
            success: true,
            total: data.length,
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 2. PHAN CONG KHOA
// =====================================================

const assignFaculty = async (req, res, next) => {
    try {
        if (!mongoose.isValidObjectId(req.params.advisorId)) return res.status(400).json({ success: false, message: "Advisor ID không hợp lệ" });
        const data = await userService.audit(req, "user:faculty_assign", req.params.advisorId, async () => ({
            result: await advisorService.assignFaculty(req.params.advisorId, req.body?.facultyId),
            metadata: { facultyId: typeof req.body?.facultyId === "string" ? req.body.facultyId : null }
        }));

        return res.status(200).json({
            success: true,
            message:
                "Phân công khoa cho cố vấn thành công",
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 3. LOP CO VAN PHU TRACH
// =====================================================

const getMyClasses = async (req, res, next) => {
    try {
        const data =
            await advisorService.getMyClasses(
                req.user.userId
            );

        return res.status(200).json({
            success: true,
            total: data.length,
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 4. SINH VIEN CO VAN PHU TRACH
// =====================================================

const getMyStudents = async (req, res, next) => {
    try {
        const data =
            await advisorService.getMyStudents(
                req.user.userId,
                req.query
            );

        return res.status(200).json({
            success: true,
            total: data.length,
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 5. THONG KE PHAN CONG CO VAN THEO KHOA
// =====================================================

const getFacultyCoverage = async (req, res, next) => {
    try {
        const data =
            await advisorService.getFacultyCoverage();

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 6. THONG TIN CO VAN HIEN TAI
// =====================================================

const getMyProfile = async (req, res, next) => {
    try {
        const data =
            await advisorService.getMyProfile(
                req.user.userId
            );

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        next(error);
    }
};

module.exports = {
    getAdvisors,
    assignFaculty,
    getMyClasses,
    getMyStudents,
    getFacultyCoverage,
    getMyProfile
};
