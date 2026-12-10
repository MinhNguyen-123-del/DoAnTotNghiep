
const GradingService = require(
    "./academic-grading.service"
);

// =====================================================
// 1. ADMIN CAU HINH TRONG SO
// =====================================================

const configureGrading = async (req, res, next) => {
    try {
        const data = await GradingService.configureGrading(
            req.params.courseClassId,
            req.body?.gradingComponents,
            req.user,
            { onlyIfEmpty: req.body?.onlyIfEmpty === true }
        );

        return res.status(200).json({
            success: true,
            message: "Cấu hình trọng số thành công",
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 2. LAY CAU HINH TRONG SO
// =====================================================

const getGradingConfiguration = async (req, res, next) => {
    try {
        const data =
            await GradingService.getGradingConfiguration(
                req.params.courseClassId,
                req.user
            );

        return res.status(200).json({
            success: true,
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 3. LAY BANG DIEM CUA LOP HOC PHAN
// =====================================================

const getCourseClassGrades = async (req, res, next) => {
    try {
        const data =
            await GradingService.getCourseClassGrades(
                req.params.courseClassId,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Lấy bảng điểm lớp học phần thành công",
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 4. NHAP VA CAP NHAT DIEM THANH PHAN
// =====================================================

const saveStudentGrades = async (req, res, next) => {
    try {
        const data = await GradingService.saveStudentGrades(
            req.params.courseClassId,
            req.params.studentId,
            req.body,
            req.user
        );

        return res.status(200).json({
            success: true,

            message: data.isComplete
                ? "Lưu điểm và tính điểm tổng kết thành công"
                : "Lưu điểm thành phần thành công",

            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 5. ADMIN XAC NHAN DIEM
// =====================================================

const confirmStudentGrade = async (req, res, next) => {
    try {
        const data =
            await GradingService.confirmStudentGrade(
                req.params.courseClassId,
                req.params.recordId,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Xác nhận kết quả học tập thành công",
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// 6. ADMIN TU CHOI XAC NHAN DIEM
// =====================================================

const rejectStudentGrade = async (req, res, next) => {
    try {
        const data =
            await GradingService.rejectStudentGrade(
                req.params.courseClassId,
                req.params.recordId,
                req.body?.rejectionReason,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Đã từ chối xác nhận kết quả học tập",
            data
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    configureGrading,
    getGradingConfiguration,
    getCourseClassGrades,
    saveStudentGrades,
    confirmStudentGrade,
    rejectStudentGrade
};
