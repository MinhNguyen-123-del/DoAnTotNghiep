
import { useEffect, useRef, useState } from "react";

import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import {
    Bot,
    X,
    Minus,
    Send,
    History,
    Plus,
    ArrowLeft,
    MessageSquare,
    RefreshCw,
    Trash2,
    UserRound,
    Maximize2,
    Minimize2,
    Copy,
    Check,
    ChevronDown,
    FileText
    , Paperclip
} from "lucide-react";

import api from "../../services/api";

import type { AxiosError } from "axios";
import type { ApiResponse } from "../../types";

import "./StudentAIChat.css";

// =====================================================
// 1. KHAI BÁO KIỂU DỮ LIỆU
// =====================================================

interface Conversation {
    _id: string;
    student: string;
    title: string;
    status: string;
    lastMessageAt: string;
    createdAt: string;
}

interface ChatSource {
    document?: string;
    chunk?: string;
    title?: string;
    pageNumber?: number | null;
    excerpt?: string;
}

interface ChatMessage {
    _id: string;
    role: "user" | "assistant";
    content: string;
    sources: ChatSource[];
    createdAt: string;
}

interface Pagination {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
}

interface ConversationList {
    conversations: Conversation[];
    pagination: Pagination;
}

interface ConversationDetail {
    conversation: Conversation;
    messages: ChatMessage[];
    pagination: Pagination;
}

interface SendMessageResponse {
    conversationId: string;
    message: {
        id: string;
        role: "assistant";
        content: string;
        sources: ChatSource[];
        createdAt: string;
    };
    intent?: string;
}

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

const getErrorMessage = (
    error: unknown,
    fallback: string
) => {

    return (
        (error as AxiosError<{ message?: string }>)
            .response?.data?.message ??
        (
            error instanceof Error
                ? error.message
                : fallback
        )
    );

};

const formatDate = (value: string) => {

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "";
    }

    return date.toLocaleString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh",
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
    });

};

// =====================================================
// 3. HIỂN THỊ MARKDOWN
// =====================================================

const renderContent = (content: string) => {

    const normalizedContent = content.replace(
        /^([ \t]*)\\\*(?=\s)/gm,
        "$1*"
    );

    return (

        <ReactMarkdown
            remarkPlugins={[remarkGfm]}
            skipHtml
            components={{

                img: () => null,

                a: ({ href, children }) => (

                    <a
                        href={href}
                        target="_blank"
                        rel="noopener noreferrer"
                    >
                        {children}
                    </a>

                )

            }}
        >

            {normalizedContent}

        </ReactMarkdown>

    );

};

// =====================================================
// 4. CÂU HỎI GỢI Ý
// =====================================================

const suggestedQuestions = [

    "GPA tích lũy hiện tại của tôi là bao nhiêu?",

    "Tôi còn thiếu bao nhiêu tín chỉ để tốt nghiệp?",

    "Tôi có cảnh báo học vụ nào không?",

    "Điều kiện tốt nghiệp là gì?",

    "Tôi có công việc học tập nào đã quá hạn không?",

    "Dựa trên kết quả học tập hiện tại, tôi cần làm gì tiếp theo?"

];

// =====================================================
// 5. COMPONENT CHAT AI
// =====================================================

export default function StudentAIChat() {

    const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
    const [attachment, setAttachment] = useState<File | null>(null);
    const [question, setQuestion] = useState("");

    // Trạng thái cửa sổ Chat

    const [opened, setOpened] =
        useState(false);

    useEffect(() => {
        const openChat = (event: Event) => {
            const detail = (event as CustomEvent<{ documentId?: string; question?: string }>).detail;
            setSelectedDocumentId(detail?.documentId ?? null);
            if (detail?.question) setQuestion(detail.question);
            setOpened(true);
        };
        window.addEventListener("edutrack:open-student-chat", openChat);
        return () => window.removeEventListener("edutrack:open-student-chat", openChat);
    }, []);

    const [expanded, setExpanded] =
        useState(false);

    const [showHistory, setShowHistory] =
        useState(false);

    // Nội dung câu hỏi

    const [pendingQuestion, setPendingQuestion] =
        useState("");

    // Hội thoại

    const [conversationId, setConversationId] =
        useState<string | null>(null);

    const [messages, setMessages] =
        useState<ChatMessage[]>([]);

    const [conversations, setConversations] =
        useState<Conversation[]>([]);

    const [pagination, setPagination] =
        useState<Pagination | null>(null);

    // Trạng thái xử lý

    const [sending, setSending] =
        useState(false);

    const [loading, setLoading] =
        useState(false);

    const [error, setError] =
        useState("");

    // Trạng thái sao chép

    const [copiedMessageId, setCopiedMessageId] =
        useState<string | null>(null);

    // Trạng thái cuộn

    const [showScrollButton, setShowScrollButton] =
        useState(false);

    const chatBodyRef =
        useRef<HTMLDivElement | null>(null);

    const autoScrollRef =
        useRef(true);

    const busy = sending || loading;

    // =================================================
    // 6. CUỘN XUỐNG TIN NHẮN MỚI NHẤT
    // =================================================

    const scrollToBottom = (
        behavior: ScrollBehavior = "smooth"
    ) => {

        const body = chatBodyRef.current;

        if (!body) return;

        body.scrollTo({
            top: body.scrollHeight,
            behavior
        });

        autoScrollRef.current = true;

        setShowScrollButton(false);

    };

    // Kiểm tra vị trí đang cuộn

    const handleChatScroll = () => {

        const body = chatBodyRef.current;

        if (!body) return;

        const distanceToBottom =
            body.scrollHeight -
            body.scrollTop -
            body.clientHeight;

        const nearBottom =
            distanceToBottom < 100;

        autoScrollRef.current =
            nearBottom;

        setShowScrollButton(
            !nearBottom
        );

    };

    // Tự cuộn khi có tin nhắn mới

    useEffect(() => {

        if (!opened || showHistory) {
            return;
        }

        const body = chatBodyRef.current;

        if (!body) return;

        const frame = window.requestAnimationFrame(() => {
            if (messages.length === 0 && !sending) {
                body.scrollTop = 0;
                autoScrollRef.current = true;
                setShowScrollButton(false);
                return;
            }

            if (autoScrollRef.current) {
                body.scrollTop = body.scrollHeight;
                setShowScrollButton(false);
            } else {
                const distanceToBottom =
                    body.scrollHeight - body.scrollTop - body.clientHeight;
                setShowScrollButton(distanceToBottom >= 100);
            }
        });
        return () => window.cancelAnimationFrame(frame);

    }, [
        messages,
        sending,
        opened,
        showHistory,
        expanded,
        pendingQuestion
    ]);

    // =================================================
    // 7. THOÁT CHẾ ĐỘ MỞ RỘNG BẰNG ESC
    // =================================================

    useEffect(() => {

        if (!opened || !expanded) {
            return;
        }

        const handleEscape = (
            event: KeyboardEvent
        ) => {

            if (event.key === "Escape") {

                setExpanded(false);

            }

        };

        window.addEventListener(
            "keydown",
            handleEscape
        );

        return () => {

            window.removeEventListener(
                "keydown",
                handleEscape
            );

        };

    }, [opened, expanded]);

    // =================================================
    // 8. KHÓA CUỘN DASHBOARD KHI MỞ RỘNG
    // =================================================

    useEffect(() => {

        if (!opened || !expanded) {
            return;
        }

        const previousOverflow =
            document.body.style.overflow;

        document.body.style.overflow =
            "hidden";

        return () => {

            document.body.style.overflow =
                previousOverflow;

        };

    }, [opened, expanded]);

    // =================================================
    // 9. SAO CHÉP CÂU TRẢ LỜI
    // =================================================

    const copyMessage = async (
        messageId: string,
        content: string
    ) => {

        try {

            await navigator.clipboard.writeText(
                content
            );

            setCopiedMessageId(
                messageId
            );

        } catch {

            setError(
                "Không thể sao chép nội dung."
            );

        }

    };

    useEffect(() => {

        if (!copiedMessageId) {
            return;
        }

        const timer = window.setTimeout(() => {

            setCopiedMessageId(null);

        }, 2000);

        return () => {

            window.clearTimeout(timer);

        };

    }, [copiedMessageId]);

    // =================================================
    // 10. MỞ VÀ ĐÓNG CHAT
    // =================================================

    const closeChat = () => {

        setOpened(false);

        setExpanded(false);

    };

    const toggleChat = () => {

        if (opened) {

            closeChat();

        } else {

            autoScrollRef.current = true;

            setOpened(true);

        }

    };

    const toggleExpanded = () => {

        setExpanded(value => !value);

    };

    // =================================================
    // 11. LẤY CHI TIẾT HỘI THOẠI
    // =================================================

    const fetchConversation = async (
        id: string
    ) => {

        const allMessages: ChatMessage[] = [];

        let page = 1;

        let totalPages: number;

        do {

            const response =
                await api.get<
                    ApiResponse<ConversationDetail>
                >(
                    `/chat/${id}`,
                    {
                        params: {
                            page,
                            limit: 20
                        }
                    }
                );

            const result =
                response.data.data;

            if (
                !response.data.success ||
                !Array.isArray(result?.messages)
            ) {

                throw new Error(
                    "Dữ liệu hội thoại không hợp lệ."
                );

            }

            allMessages.push(
                ...result.messages
            );

            totalPages =
                result.pagination.totalPages;

            page++;

        } while (page <= totalPages);

        // Loại bỏ tin nhắn trùng ID

        const uniqueMessages = Array.from(

            new Map(

                allMessages.map(item => [

                    item._id,

                    item

                ])

            ).values()

        );

        // Sắp xếp theo thời gian

        return uniqueMessages.sort(

            (a, b) =>

                new Date(a.createdAt).getTime() -

                new Date(b.createdAt).getTime()

        );

    };

    // =================================================
    // 12. LẤY DANH SÁCH HỘI THOẠI
    // =================================================

    const loadHistory = async (
        page = 1
    ) => {

        if (busy) return;

        setShowHistory(true);

        setLoading(true);

        setError("");

        try {

            const response =
                await api.get<
                    ApiResponse<ConversationList>
                >(
                    "/chat",
                    {
                        params: {
                            page,
                            limit: 20
                        }
                    }
                );

            const result =
                response.data.data;

            if (
                !response.data.success ||
                !Array.isArray(
                    result?.conversations
                )
            ) {

                throw new Error(
                    "Dữ liệu lịch sử không hợp lệ."
                );

            }

            setConversations(
                result.conversations
            );

            setPagination(
                result.pagination
            );

        } catch (requestError) {

            setError(

                getErrorMessage(

                    requestError,

                    "Không thể tải lịch sử hội thoại."

                )

            );

        } finally {

            setLoading(false);

        }

    };

    // =================================================
    // 13. MỞ HỘI THOẠI CŨ
    // =================================================

    const openConversation = async (
        id: string
    ) => {

        if (busy) return;

        setLoading(true);

        setError("");

        try {

            const history =
                await fetchConversation(id);

            autoScrollRef.current = true;

            setConversationId(id);

            setMessages(history);

            setQuestion("");

            setPendingQuestion("");

            setShowHistory(false);

            setShowScrollButton(false);

        } catch (requestError) {

            setError(

                getErrorMessage(

                    requestError,

                    "Không thể mở hội thoại."

                )

            );

        } finally {

            setLoading(false);

        }

    };

    // =================================================
    // 14. TẠO CUỘC TRÒ CHUYỆN MỚI
    // =================================================

    const newConversation = () => {

        if (busy) return;

        autoScrollRef.current = true;

        setConversationId(null);

        setMessages([]);

        setQuestion("");

        setPendingQuestion("");

        setError("");

        setCopiedMessageId(null);

        setShowScrollButton(false);

        setShowHistory(false);

    };

    // =================================================
    // 15. GỬI CÂU HỎI CHO AI
    // =================================================

    const sendMessage = async () => {

        const content = question.trim();

        if (
            busy ||
            content.length < 2 ||
            content.length > 4000
        ) {

            return;

        }

        autoScrollRef.current = true;

        setSending(true);

        setError("");

        setPendingQuestion(content);

        setQuestion("");

        let accepted = false;

        try {

            const requestBody: {
                question: string;
                conversationId?: string;
                documentId?: string;
            } = {

                question: content

            };

            if (conversationId) {

                requestBody.conversationId =
                    conversationId;

            }

            if (selectedDocumentId) requestBody.documentId = selectedDocumentId;

            const payload = attachment ? (() => { const data = new FormData(); data.append("question", content); if (conversationId) data.append("conversationId", conversationId); if (selectedDocumentId) data.append("documentId", selectedDocumentId); data.append("file", attachment); return data; })() : requestBody;

            const response =
                await api.post<
                    ApiResponse<SendMessageResponse>
                >(
                    "/chat",
                    payload,
                    {
                        timeout: 120000,
                        ...(attachment ? { headers: { "Content-Type": "multipart/form-data" } } : {})
                    }
                );

            const result =
                response.data.data;

            if (
                !response.data.success ||
                !result?.conversationId ||
                typeof result.message?.content
                    !== "string"
            ) {

                throw new Error(
                    "Phản hồi AI không hợp lệ."
                );

            }

            accepted = true;
            setAttachment(null);

            setConversationId(
                result.conversationId
            );

            // Hiển thị phản hồi thật từ Backend

            setMessages(previous => [

                ...previous,

                {
                    _id:
                        `local-${result.message.id}`,

                    role: "user",

                    content,

                    sources: [],

                    createdAt:
                        new Date().toISOString()
                },

                {
                    _id:
                        result.message.id,

                    role:
                        result.message.role,

                    content:
                        result.message.content,

                    sources:
                        result.message.sources ?? [],

                    createdAt:
                        result.message.createdAt
                }

            ]);

            setPendingQuestion("");

            // Đồng bộ lịch sử thực tế từ MongoDB

            try {

                const history =
                    await fetchConversation(

                        result.conversationId

                    );

                setMessages(history);

            } catch {

                setError(

                    "AI đã trả lời, nhưng chưa đồng bộ được lịch sử. Bạn có thể mở lại hội thoại."

                );

            }

        } catch (requestError) {

            if (!accepted) {

                setQuestion(content);

            }

            setError(

                getErrorMessage(

                    requestError,

                    "Không thể gửi câu hỏi cho AI."

                )

            );

        } finally {

            setPendingQuestion("");

            setSending(false);

        }

    };

    // =================================================
    // 16. XÓA HỘI THOẠI
    // =================================================

    const removeConversation = async (
        id: string
    ) => {

        if (busy) return;

        const confirmed = window.confirm(

            "Bạn có chắc chắn muốn xóa cuộc trò chuyện này?"

        );

        if (!confirmed) return;

        setLoading(true);

        setError("");

        try {

            const response =
                await api.delete<
                    ApiResponse<unknown>
                >(`/chat/${id}`);

            if (!response.data.success) {

                throw new Error(

                    "Không thể xóa hội thoại."

                );

            }

            if (conversationId === id) {

                setConversationId(null);

                setMessages([]);

                setQuestion("");

            }

            setConversations(previous =>

                previous.filter(

                    item => item._id !== id

                )

            );

            const result =
                await api.get<
                    ApiResponse<ConversationList>
                >(
                    "/chat",
                    {
                        params: {
                            page: 1,
                            limit: 20
                        }
                    }
                );

            if (
                !result.data.success ||
                !Array.isArray(
                    result.data.data?.conversations
                )
            ) {

                throw new Error(
                    "Không thể tải lại lịch sử."
                );

            }

            setConversations(

                result.data.data.conversations

            );

            setPagination(

                result.data.data.pagination

            );

        } catch (requestError) {

            setError(

                getErrorMessage(

                    requestError,

                    "Không thể cập nhật lịch sử."

                )

            );

        } finally {

            setLoading(false);

        }

    };

    // =================================================
    // 17. GIAO DIỆN CHAT AI
    // =================================================

    return (

        <div className="edutrack-ai">

            {/* LỚP PHỦ KHI MỞ RỘNG */}

            {opened && expanded && (

                <div
                    className="edutrack-ai-overlay"
                    aria-hidden="true"
                    onClick={() =>
                        setExpanded(false)
                    }
                />

            )}

            {/* CỬA SỔ CHAT */}

            {opened && (

                <section
                    className={`edutrack-ai-window ${
                        expanded
                            ? "edutrack-ai-expanded"
                            : ""
                    }`}
                    aria-label="Trợ lý UniMate AI"
                >

                    {/* HEADER */}

                    <header className="edutrack-ai-header">

                        <div className="edutrack-ai-logo">

                            <Bot size={27} />

                        </div>

                        <div className="edutrack-ai-heading">

                            <h3>
                                UniMate AI
                            </h3>

                            <p>
                                Trợ lý tư vấn học tập
                            </p>

                        </div>

                        {/* LỊCH SỬ HỘI THOẠI */}

                        <button
                            type="button"
                            disabled={busy}
                            title="Lịch sử hội thoại"
                            aria-label="Lịch sử hội thoại"
                            onClick={() =>
                                void loadHistory()
                            }
                        >

                            <History size={20} />

                        </button>

                        {/* MỞ RỘNG CHAT */}

                        <button
                            type="button"
                            title={
                                expanded
                                    ? "Khôi phục kích thước"
                                    : "Mở rộng cửa sổ Chat"
                            }
                            aria-label={
                                expanded
                                    ? "Khôi phục kích thước"
                                    : "Mở rộng cửa sổ Chat"
                            }
                            aria-pressed={expanded}
                            onClick={toggleExpanded}
                        >

                            {expanded
                                ? <Minimize2 size={20} />
                                : <Maximize2 size={20} />}

                        </button>

                        {/* THU NHỎ CHAT */}

                        <button
                            type="button"
                            title="Thu nhỏ"
                            aria-label="Thu nhỏ"
                            onClick={closeChat}
                        >

                            <Minus size={20} />

                        </button>

                    </header>

                    {/* THANH CÔNG CỤ */}

                    <div className="edutrack-ai-toolbar">

                        {showHistory && (

                            <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                    setShowHistory(false)
                                }
                            >

                                <ArrowLeft size={17} />

                                Quay lại

                            </button>

                        )}

                        <button
                            type="button"
                            disabled={busy}
                            onClick={newConversation}
                        >

                            <Plus size={18} />

                            Cuộc trò chuyện mới

                        </button>

                    </div>

                    {/* THÔNG BÁO LỖI */}

                    {error && (

                        <div
                            role="alert"
                            className="edutrack-ai-error"
                        >

                            {error}

                        </div>

                    )}

                    {/* LỊCH SỬ HỘI THOẠI */}

                    {showHistory ? (

                        <div className="edutrack-ai-body">

                            <h4 className="edutrack-ai-history-title">

                                Lịch sử trò chuyện

                            </h4>

                            {loading ? (

                                <div className="edutrack-ai-empty">

                                    <RefreshCw
                                        className="edutrack-ai-spin"
                                        size={24}
                                    />

                                    Đang tải lịch sử...

                                </div>

                            ) : conversations.length === 0 ? (

                                <div className="edutrack-ai-empty">

                                    <MessageSquare size={32} />

                                    Chưa có hội thoại.

                                </div>

                            ) : (

                                conversations.map(item => (

                                    <div
                                        key={item._id}
                                        className={`edutrack-ai-history-item ${
                                            conversationId === item._id
                                                ? "active"
                                                : ""
                                        }`}
                                    >

                                        <button
                                            type="button"
                                            className="edutrack-ai-history-open"
                                            disabled={busy}
                                            onClick={() =>
                                                void openConversation(
                                                    item._id
                                                )
                                            }
                                        >

                                            <MessageSquare size={18} />

                                            <div>

                                                <strong>

                                                    {item.title}

                                                </strong>

                                                <small>

                                                    {formatDate(
                                                        item.lastMessageAt
                                                    )}

                                                </small>

                                            </div>

                                        </button>

                                        <button
                                            type="button"
                                            className="edutrack-ai-delete"
                                            disabled={busy}
                                            title="Xóa hội thoại"
                                            aria-label="Xóa hội thoại"
                                            onClick={() =>
                                                void removeConversation(
                                                    item._id
                                                )
                                            }
                                        >

                                            <Trash2 size={17} />

                                        </button>

                                    </div>

                                ))

                            )}

                            {/* PHÂN TRANG */}

                            {pagination &&
                                pagination.totalPages > 1 && (

                                <div className="edutrack-ai-pagination">

                                    <button
                                        type="button"
                                        disabled={
                                            busy ||
                                            pagination.page <= 1
                                        }
                                        onClick={() =>
                                            void loadHistory(
                                                pagination.page - 1
                                            )
                                        }
                                    >

                                        Trước

                                    </button>

                                    <span>

                                        {pagination.page}

                                        {" / "}

                                        {pagination.totalPages}

                                    </span>

                                    <button
                                        type="button"
                                        disabled={
                                            busy ||
                                            pagination.page >=
                                                pagination.totalPages
                                        }
                                        onClick={() =>
                                            void loadHistory(
                                                pagination.page + 1
                                            )
                                        }
                                    >

                                        Sau

                                    </button>

                                </div>

                            )}

                        </div>

                    ) : (

                        <>

                            {/* NỘI DUNG CHAT */}

                            <div className="edutrack-ai-chat-area">

                                <div
                                    ref={chatBodyRef}
                                    className="edutrack-ai-body"
                                    onScroll={handleChatScroll}
                                >

                                    {/* GIAO DIỆN CHÀO MỪNG */}

                                    {messages.length === 0 &&
                                        !sending && (

                                        <div className="edutrack-ai-welcome">

                                            <div className="edutrack-ai-welcome-icon">

                                                <Bot size={38} />

                                            </div>

                                            <h3>

                                                Xin chào!

                                            </h3>

                                            <p>

                                                Tôi là trợ lý học tập UniMate AI.

                                                Bạn cần hỗ trợ vấn đề gì?

                                            </p>

                                            <div className="edutrack-ai-suggestions">

                                                {suggestedQuestions.map(item => (

                                                    <button
                                                        type="button"
                                                        key={item}
                                                        disabled={busy}
                                                        onClick={() =>
                                                            setQuestion(item)
                                                        }
                                                    >

                                                        <MessageSquare size={15} />

                                                        {item}

                                                    </button>

                                                ))}

                                            </div>

                                        </div>

                                    )}

                                    {/* DANH SÁCH TIN NHẮN */}

                                    {messages.map(message => (

                                        <div
                                            key={message._id}
                                            className={`edutrack-ai-message ${message.role}`}
                                        >

                                            <div className="edutrack-ai-avatar">

                                                {message.role === "assistant"

                                                    ? <Bot size={18} />

                                                    : <UserRound size={18} />}

                                            </div>

                                            <div className="edutrack-ai-bubble">

                                                {/* NỘI DUNG MARKDOWN */}

                                                <div className="edutrack-ai-content">

                                                    {message.role === "assistant"

                                                        ? renderContent(
                                                            message.content
                                                        )

                                                        : message.content}

                                                </div>

                                                {/* NGUỒN THAM KHẢO */}

                                                {message.sources?.length > 0 && (

                                                    <details className="edutrack-ai-sources">

                                                        <summary>

                                                            <FileText size={15} />

                                                            Đoạn tài liệu truy xuất

                                                            {" "}

                                                            ({message.sources.length})

                                                        </summary>

                                                        {message.sources.map(
                                                            (source, index) => (

                                                                <div
                                                                    key={
                                                                        source.chunk ??
                                                                        index
                                                                    }
                                                                    className="edutrack-ai-source-item"
                                                                >

                                                                    <strong>

                                                                        Nguồn {index + 1}:

                                                                        {" "}

                                                                        {source.title ||
                                                                            "Chưa xác định tên tài liệu"}

                                                                    </strong>

                                                                    {source.pageNumber != null && (

                                                                        <p>

                                                                            Trang: {source.pageNumber}

                                                                        </p>

                                                                    )}

                                                                    {source.excerpt && (

                                                                        <p className="edutrack-ai-source-excerpt">

                                                                            {source.excerpt}

                                                                        </p>

                                                                    )}

                                                                </div>

                                                            )
                                                        )}

                                                    </details>

                                                )}

                                                {/* THỜI GIAN VÀ SAO CHÉP */}

                                                <div className="edutrack-ai-message-footer">

                                                    <small className="edutrack-ai-time">

                                                        {formatDate(
                                                            message.createdAt
                                                        )}

                                                    </small>

                                                    {message.role === "assistant" && (

                                                        <button
                                                            type="button"
                                                            className="edutrack-ai-copy"
                                                            title="Sao chép câu trả lời"
                                                            onClick={() =>
                                                                void copyMessage(
                                                                    message._id,
                                                                    message.content
                                                                )
                                                            }
                                                        >

                                                            {copiedMessageId === message._id

                                                                ? <Check size={14} />

                                                                : <Copy size={14} />}

                                                            {copiedMessageId === message._id

                                                                ? "Đã sao chép"

                                                                : "Sao chép"}

                                                        </button>

                                                    )}

                                                </div>

                                            </div>

                                        </div>

                                    ))}

                                    {/* CÂU HỎI ĐANG GỬI */}

                                    {pendingQuestion && (

                                        <div className="edutrack-ai-message user">

                                            <div className="edutrack-ai-avatar">

                                                <UserRound size={18} />

                                            </div>

                                            <div className="edutrack-ai-bubble">

                                                {pendingQuestion}

                                            </div>

                                        </div>

                                    )}

                                    {/* AI ĐANG XỬ LÝ */}

                                    {sending && pendingQuestion && (

                                        <div className="edutrack-ai-message assistant">

                                            <div className="edutrack-ai-avatar">

                                                <Bot size={18} />

                                            </div>

                                            <div className="edutrack-ai-bubble">

                                                <div className="edutrack-ai-thinking">

                                                    <span />

                                                    <span />

                                                    <span />

                                                    AI đang xử lý...

                                                </div>

                                            </div>

                                        </div>

                                    )}

                                </div>

                                {/* NÚT CUỘN XUỐNG */}

                                {showScrollButton && (

                                    <button
                                        type="button"
                                        className="edutrack-ai-scroll-bottom"
                                        title="Đến tin nhắn mới nhất"
                                        aria-label="Đến tin nhắn mới nhất"
                                        onClick={() =>
                                            scrollToBottom()
                                        }
                                    >

                                        <ChevronDown size={21} />

                                    </button>

                                )}

                            </div>

                            {/* NHẬP CÂU HỎI */}

                            <form
                                className="edutrack-ai-input-area"
                                onSubmit={event => {

                                    event.preventDefault();

                                    void sendMessage();

                                }}
                            >

                                <div className="edutrack-ai-input-box">

                                    <label title="Đính kèm PDF, DOCX hoặc TXT (tối đa 10 MB)" aria-label="Đính kèm tài liệu" style={{ cursor: "pointer", padding: 8 }}><Paperclip size={19} /><input type="file" accept=".pdf,.docx,.txt" hidden disabled={busy} onChange={event => { const file = event.target.files?.[0] ?? null; if (file && file.size > 10 * 1024 * 1024) { setError("Tệp không được vượt quá 10 MB."); setAttachment(null); } else { setError(""); setAttachment(file); } event.target.value = ""; }} /></label>

                                    <textarea
                                        value={question}
                                        maxLength={4000}
                                        disabled={busy}
                                        placeholder="Nhập câu hỏi của bạn..."
                                        aria-label="Nhập câu hỏi"
                                        onChange={event =>
                                            setQuestion(
                                                event.target.value
                                            )
                                        }
                                        onKeyDown={event => {

                                            if (
                                                event.key === "Enter" &&
                                                !event.shiftKey &&
                                                !event.nativeEvent.isComposing
                                            ) {

                                                event.preventDefault();

                                                void sendMessage();

                                            }

                                        }}
                                    />

                                    <button
                                        type="submit"
                                        disabled={
                                            busy ||
                                            question.trim().length < 2
                                        }
                                        aria-label="Gửi câu hỏi"
                                        title="Gửi câu hỏi"
                                    >

                                        {sending

                                            ? <RefreshCw
                                                size={19}
                                                className="edutrack-ai-spin"
                                              />

                                            : <Send size={19} />}

                                    </button>

                                </div>

                                <div className="edutrack-ai-footer">

                                    {attachment && <span>{attachment.name} <button type="button" onClick={() => setAttachment(null)}>Bỏ tệp</button></span>}

                                    <span>

                                        Powered by Gemini

                                    </span>

                                    <span>

                                        {question.length}/4000

                                    </span>

                                </div>

                                <p className="edutrack-ai-disclaimer">

                                    AI có thể mắc lỗi. Hãy đối chiếu

                                    thông tin quan trọng với phòng đào tạo.

                                </p>

                            </form>

                        </>

                    )}

                </section>

            )}

            {/* NÚT CHAT NỔI */}

            {!(opened && expanded) && (

                <button
                    type="button"
                    className="edutrack-ai-launcher"
                    title="Trợ lý UniMate AI"
                    aria-label={
                        opened

                            ? "Đóng trợ lý AI"

                            : "Mở trợ lý AI"
                    }
                    aria-expanded={opened}
                    onClick={toggleChat}
                >

                    {opened

                        ? <X size={28} />

                        : <Bot size={30} />}

                </button>

            )}

        </div>

    );

}
