
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");

const userSchema = new mongoose.Schema(
    {
        // Email đăng nhập
        email: {
            type: String,
            required: true,
            unique: true,
            lowercase: true,
            trim: true
        },

        // Mật khẩu đã mã hóa
        password: {
            type: String,
            required: true,
            select: false
        },

        // Vai trò tài khoản
        role: {
            type: String,
            enum: [
                "student",
                "admin",
                "advisor",
                "instructor"
            ],
            default: "student",
            required: true
        },

        // Khoa công tác của cố vấn học tập
        // Được Admin phân công
        faculty: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Faculty",
            default: null
        },

        // Trạng thái tài khoản
        status: {
            type: String,
            enum: [
                "active",
                "inactive",
                "locked"
            ],
            default: "active"
        },

        // Trạng thái xác minh email
        isVerified: {
            type: Boolean,
            default: false
        },

        // Admin xác nhận nhân sự; không chứng minh quyền sở hữu email.
        staffVerified: { type: Boolean, default: false },

        // Dấu sở hữu của yêu cầu tạo đồng thời tài khoản/hồ sơ; không cho đăng nhập khi còn đang xử lý.
        provisioningToken: { type: String, default: null, select: false },

        // Tăng giá trị để vô hiệu hóa mọi access token đã cấp trước đó.
        authVersion: {
            type: Number,
            default: 0,
            min: 0,
            select: false
        },

        // Điểm khóa chung khi transaction thay đổi trạng thái admin.
        adminGuardVersion: { type: Number, default: 0, select: false },

        // Lần đăng nhập gần nhất
        lastLogin: {
            type: Date,
            default: null
        }
    },
    {
        timestamps: true,
        versionKey: false
    }
);

// =====================================================
// 1. MÃ HÓA MẬT KHẨU TRƯỚC KHI LƯU
// =====================================================

userSchema.pre("save", async function () {
    if (!this.isModified("password")) {
        return;
    }

    // Đổi mật khẩu qua model làm các access token đã cấp mất hiệu lực.
    if (!this.isNew) this.$inc("authVersion", 1);
    const salt = await bcrypt.genSalt(12);

    this.password = await bcrypt.hash(
        this.password,
        salt
    );
});

// =====================================================
// 2. KIỂM TRA MẬT KHẨU
// =====================================================

userSchema.methods.comparePassword = async function (
    candidatePassword
) {
    return bcrypt.compare(
        candidatePassword,
        this.password
    );
};

// =====================================================
// 3. INDEX
// =====================================================

// Tìm kiếm cố vấn theo khoa và trạng thái hoạt động
userSchema.index({
    role: 1,
    faculty: 1,
    status: 1
});

// =====================================================
// 4. EXPORT MODEL
// =====================================================

const User = mongoose.model("User", userSchema);

module.exports = User;
