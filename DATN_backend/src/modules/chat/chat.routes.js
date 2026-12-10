const express = require("express");

const router = express.Router();

const chatController = require("./chat.controller");
const { uploadChatAttachment } = require("../../middlewares/upload.middleware");

const authenticate = require(
    "../../middlewares/auth.middleware"
);

const { authorize } = require(
    "../../middlewares/role.middleware"
);

const {
    validateChatRequest,
    validateConversationParam,
    validatePaginationRequest
} = require("./chat.validation");

// =====================================================
// 1. XÁC THỰC VÀ PHÂN QUYỀN
// =====================================================

// Yêu cầu đăng nhập và có vai trò sinh viên

router.use(
    authenticate,
    authorize("student")
);

// =====================================================
// 2. GỬI TIN NHẮN
// POST /api/chat
// =====================================================

router.post(
    "/",
    (req, res, next) => {
        if (!req.is("multipart/form-data")) return next();
        uploadChatAttachment(req, res, error => error ? res.status(400).json({ success: false, message: error.code === "LIMIT_FILE_SIZE" ? "Tệp không được vượt quá 10 MB." : error.message }) : next());
    },
    validateChatRequest,
    chatController.sendMessage
);

// =====================================================
// 3. LẤY DANH SÁCH HỘI THOẠI
// GET /api/chat
// =====================================================

router.get(
    "/",
    validatePaginationRequest,
    chatController.getConversations
);

// =====================================================
// 4. LẤY CHI TIẾT HỘI THOẠI
// GET /api/chat/:conversationId
// =====================================================

router.get(
    "/:conversationId",
    validateConversationParam,
    validatePaginationRequest,
    chatController.getConversationDetail
);

// =====================================================
// 5. CẬP NHẬT TRẠNG THÁI HỘI THOẠI
// PATCH /api/chat/:conversationId/status
// =====================================================

router.patch(
    "/:conversationId/status",
    validateConversationParam,
    chatController.updateConversationStatus
);

// =====================================================
// 6. XÓA HỘI THOẠI
// DELETE /api/chat/:conversationId
// =====================================================

router.delete(
    "/:conversationId",
    validateConversationParam,
    chatController.deleteConversation
);

// =====================================================
// 7. EXPORT ROUTER
// =====================================================

module.exports = router;
