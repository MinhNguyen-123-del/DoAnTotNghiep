const jwt = require("jsonwebtoken");
const ENV = require("../config/environment");

const authenticate = (req, res, next) => {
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

        const decoded = jwt.verify(
            token,
            ENV.JWT_ACCESS_SECRET,
            { algorithms: ["HS256"] }
        );

        if (!decoded.userId || !decoded.role) {
            return res.status(401).json({
                success: false,
                message: "Token thiếu thông tin xác thực"
            });
        }

        req.user = {
            userId: decoded.userId,
            role: decoded.role
        };

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Token không hợp lệ hoặc đã hết hạn"
        });
    }
};

module.exports = authenticate;