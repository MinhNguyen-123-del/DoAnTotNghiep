const jwt = require("jsonwebtoken");
const ENV = require("../config/environment");
const User = require("../modules/users/user.model");
const mongoose = require("mongoose");

const authenticate = async (req, res, next) => {
    let decoded;
    try {
        const authorization = req.headers.authorization;

        if (
            !authorization ||
            !authorization.startsWith("Bearer ")
        ) {
            return res.status(401).json({
                success: false,
                message: "Vui lòng đăng nhập để tiếp tục"
            });
        }

        const token = authorization.split(" ")[1];

        decoded = jwt.verify(
            token,
            ENV.JWT_ACCESS_SECRET,
            { algorithms: ["HS256"] }
        );

        if (!decoded.userId || !decoded.role || !mongoose.isValidObjectId(decoded.userId)) {
            return res.status(401).json({
                success: false,
                message: "Token thiếu thông tin xác thực"
            });
        }

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Token không hợp lệ hoặc đã hết hạn"
        });
    }

    try {
        const user = await User.findById(decoded.userId).select("role status +authVersion").lean();
        // Token cũ không có authVersion chỉ hợp lệ nếu tài khoản chưa bị thu hồi.
        const tokenVersion = decoded.authVersion ?? 0;
        if (!user || user.status !== "active" || user.role !== decoded.role || !Number.isInteger(tokenVersion) || tokenVersion !== (user.authVersion ?? 0)) {
            return res.status(401).json({ success: false, message: "Phiên đăng nhập không còn hợp lệ" });
        }
        req.user = { userId: String(user._id), role: user.role };
        return next();
    } catch (error) { return next(error); }
};

module.exports = authenticate;
