
const courseManagementService = require(
    "./course-management.service"
);

// =====================================================
// LAY DU LIEU QUAN LY LOP HOC PHAN
// =====================================================

const getCourseManagement = async (req, res, next) => {
    try {

        const result =
            await courseManagementService.getCourseManagement(
                req.params.courseClassId,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Lấy dữ liệu quản lý lớp học phần thành công",
            data: result
        });

    } catch (error) {
        next(error);
    }
};

// =====================================================
// EXPORT
// =====================================================

module.exports = {
    getCourseManagement
};
