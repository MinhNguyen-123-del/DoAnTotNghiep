const service = require(
    "./administrative-class.service"
);

// =====================================================
// 1. TAO LOP HANH CHINH
// POST /api/administrative-classes
// =====================================================

const createAdministrativeClass = async (
    req,
    res,
    next
) => {
    try {
        const result =
            await service.createAdministrativeClass(
                req.body
            );

        return res.status(201).json({
            success: true,
            message: "Tao lop hanh chinh thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 2. LAY DANH SACH LOP HANH CHINH
// GET /api/administrative-classes
// =====================================================

const getAdministrativeClasses = async (
    req,
    res,
    next
) => {
    try {
        const result =
            await service.getAdministrativeClasses(
                req.query
            );

        return res.status(200).json({
            success: true,
            total: result.length,
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 3. LAY CHI TIET LOP HANH CHINH
// GET /api/administrative-classes/:id
// =====================================================

const getAdministrativeClassById = async (
    req,
    res,
    next
) => {
    try {
        const result =
            await service.getAdministrativeClassById(
                req.params.id
            );

        return res.status(200).json({
            success: true,
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 4. CAP NHAT LOP HANH CHINH
// PATCH /api/administrative-classes/:id
// =====================================================

const updateAdministrativeClass = async (
    req,
    res,
    next
) => {
    try {
        const result =
            await service.updateAdministrativeClass(
                req.params.id,
                req.body,
                req.user
            );

        return res.status(200).json({
            success: true,
            message: "Cap nhat lop hanh chinh thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

// =====================================================
// 5. NGUNG HOAT DONG LOP
// PATCH /api/administrative-classes/:id/deactivate
// =====================================================

const deactivateAdministrativeClass = async (
    req,
    res,
    next
) => {
    try {
        const result =
            await service.deactivateAdministrativeClass(
                req.params.id
            );

        return res.status(200).json({
            success: true,
            message: "Ngung hoat dong lop thanh cong",
            data: result
        });
    } catch (error) {
        next(error);
    }
};

module.exports = {
    createAdministrativeClass,
    getAdministrativeClasses,
    getAdministrativeClassById,
    updateAdministrativeClass,
    deactivateAdministrativeClass
};
