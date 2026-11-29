const Role = require("../modules/system/models/role.model");
// Register Permission with Mongoose before Role.populate("permissions").
require("../modules/system/models/permission.model");

// =====================================================
// KIEM TRA QUYEN DONG THEO RBAC
// =====================================================

const requirePermission = (...requiredPermissions) => {
    return async (req, res, next) => {
        try {
            if (!req.user?.userId || !req.user?.role) {
                return res.status(401).json({
                    success: false,
                    message: "Vui long dang nhap de tiep tuc"
                });
            }

            const role = await Role.findOne({
                code: req.user.role,
                status: "active"
            })
                .populate({
                    path: "permissions",
                    match: { status: "active" },
                    select: "code"
                })
                .lean();

            if (!role) {
                return res.status(403).json({
                    success: false,
                    message: "Role chua duoc cau hinh trong RBAC"
                });
            }

            const grantedPermissions = new Set(
                role.permissions
                    .filter(Boolean)
                    .map(permission => permission.code)
            );

            const isAllowed = requiredPermissions.every(
                permission => grantedPermissions.has(permission)
            );

            if (!isAllowed) {
                return res.status(403).json({
                    success: false,
                    message: "Ban khong co quyen thuc hien chuc nang nay"
                });
            }

            req.permissions = grantedPermissions;
            next();
        } catch (error) {
            next(error);
        }
    };
};

module.exports = {
    requirePermission
};
