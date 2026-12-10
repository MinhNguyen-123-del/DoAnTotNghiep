
const mongoose = require("mongoose");
const connectDB = require("../config/database");

const Permission = require(
    "../modules/system/models/permission.model"
);

const Role = require(
    "../modules/system/models/role.model"
);

// =====================================================
// 1. DANH SACH QUYEN MAC DINH
// =====================================================

const permissions = [
    [
        "users:manage",
        "Quan ly tai khoan",
        "users",
        "manage"
    ],
    [
        "roles:manage",
        "Quan ly vai tro",
        "roles",
        "manage"
    ],
    [
        "permissions:manage",
        "Quan ly quyen",
        "permissions",
        "manage"
    ],
    [
        "curriculum:read",
        "Xem chuong trinh dao tao",
        "curriculum",
        "read"
    ],
    [
        "curriculum:write",
        "Quan ly chuong trinh dao tao",
        "curriculum",
        "write"
    ],
    [
        "academic:read",
        "Xem ket qua hoc tap",
        "academic",
        "read"
    ],
    [
        "academic:write",
        "Nhap va sua ket qua hoc tap",
        "academic",
        "write"
    ],
    [
        "attendance:read",
        "Xem chuyen can",
        "attendance",
        "read"
    ],
    [
        "attendance:write",
        "Quan ly chuyen can",
        "attendance",
        "write"
    ],
    [
        "documents:read",
        "Xem tai lieu",
        "documents",
        "read"
    ],
    [
        "documents:write",
        "Quan ly tai lieu",
        "documents",
        "write"
    ],
    [
        "analytics:read",
        "Xem phan tich hoc tap",
        "analytics",
        "read"
    ],
    [
        "study_plans:read",
        "Xem ke hoach hoc tap",
        "study_plans",
        "read"
    ],
    [
        "study_plans:write",
        "Quan ly ke hoach hoc tap",
        "study_plans",
        "write"
    ],
    [
        "audit:read",
        "Xem nhat ky he thong",
        "audit",
        "read"
    ],
    [
        "self:read",
        "Xem du lieu ca nhan",
        "self",
        "read"
    ],
    [
        "self:write",
        "Cap nhat du lieu ca nhan",
        "self",
        "write"
    ]
].map(([code, name, module, action]) => ({
    code,
    name,
    module,
    action,
    status: "active"
}));

// =====================================================
// 2. PHAN QUYEN THEO VAI TRO
// =====================================================

const rolePermissionCodes = {

    // ADMIN: Quan ly toan bo he thong

    admin: permissions.map(
        permission => permission.code
    ),

    // ADVISOR: Co van hoc tap

    advisor: [
        "curriculum:read",
        "academic:read",
        "attendance:read",
        "documents:read",
        "analytics:read",
        "study_plans:read",
        "self:read",
        "self:write"
    ],

    // INSTRUCTOR: Giang vien

    instructor: [
        "curriculum:read",
        "academic:read",
        "academic:write",
        "attendance:read",
        "attendance:write",
        "documents:read",
        "self:read",
        "self:write"
    ],

    // STUDENT: Sinh vien

    student: [
        "academic:read",
        "attendance:read",
        "study_plans:read",
        "study_plans:write",
        "self:read",
        "self:write"
    ]
};

// =====================================================
// 3. DANH SACH VAI TRO
// =====================================================

const roles = [
    [
        "admin",
        "Admin",
        "Quan tri vien he thong"
    ],
    [
        "advisor",
        "Academic Advisor",
        "Co van hoc tap"
    ],
    [
        "instructor",
        "Lecturer",
        "Giang vien"
    ],
    [
        "student",
        "Student",
        "Sinh vien"
    ]
];

// =====================================================
// 4. TAO HOAC CAP NHAT DU LIEU RBAC
// =====================================================

const seedRBAC = async () => {

    await connectDB();

    try {

        // Tao hoac cap nhat danh sach Permission

        for (const permission of permissions) {

            await Permission.findOneAndUpdate(
                {
                    code: permission.code
                },
                {
                    $set: permission
                },
                {
                    upsert: true,
                    returnDocument: "after",
                    runValidators: true
                }
            );
        }

        // Lay danh sach Permission trong MongoDB

        const savedPermissions =
            await Permission.find({
                code: {
                    $in: permissions.map(
                        permission => permission.code
                    )
                }
            }).lean();

        const permissionIdByCode = new Map(
            savedPermissions.map(permission => [
                permission.code,
                permission._id
            ])
        );

        // Kiem tra day du Permission

        for (const [roleCode, codes] of
            Object.entries(rolePermissionCodes)) {

            for (const permissionCode of codes) {

                if (
                    !permissionIdByCode.has(
                        permissionCode
                    )
                ) {

                    throw new Error(
                        `Missing permission: ${permissionCode} for role ${roleCode}`
                    );
                }
            }
        }

        // Tao hoac cap nhat Role

        for (
            const [code, name, description]
            of roles
        ) {

            const permissionIds =
                rolePermissionCodes[code].map(
                    permissionCode =>
                        permissionIdByCode.get(
                            permissionCode
                        )
                );

            await Role.findOneAndUpdate(
                {
                    code
                },
                {
                    $set: {
                        name,
                        description,
                        permissions: permissionIds,
                        status: "active",
                        isSystemRole: true
                    }
                },
                {
                    upsert: true,
                    returnDocument: "after",
                    runValidators: true
                }
            );

            console.log(
                `[OK] ${code}: ${permissionIds.length} permissions`
            );
        }

        console.log(
            "RBAC default data seeded successfully"
        );

    } finally {

        await mongoose.disconnect();
    }
};

seedRBAC().catch(error => {

    console.error(
        "Cannot seed RBAC data:",
        error.message
    );

    process.exitCode = 1;
});
