const jwt = require("jsonwebtoken");
const ENV = require("../config/environment");

// =====================================================
// 1. TAO ACCESS TOKEN
// =====================================================

const generateAccessToken = (user) => {
    return jwt.sign(
        {
            userId: user._id.toString(),
            role: user.role,
            authVersion: user.authVersion ?? 0
        },
        ENV.JWT_ACCESS_SECRET,
        {
            algorithm: "HS256",
            expiresIn: ENV.JWT_ACCESS_EXPIRES_IN
        }
    );
};

// =====================================================
// 2. XAC THUC ACCESS TOKEN
// =====================================================

const verifyAccessToken = (token) => {
    return jwt.verify(
        token,
        ENV.JWT_ACCESS_SECRET,
        {
            algorithms: ["HS256"]
        }
    );
};

// =====================================================
// 3. EXPORT
// =====================================================

module.exports = {
    generateAccessToken,
    verifyAccessToken
};
