import { useEffect, useState } from "react";
import {
    Bell,
    BookOpen,
    CheckCircle2,
    GraduationCap,
    LogOut,
    Menu,
    X
} from "lucide-react";

import api from "../services/api";
import type { ApiResponse, Notice, User } from "../types";
import { navigation, roleLabel } from "../config/navigation";
import { getError } from "../utils/error";

// =====================================================
// IMPORT PAGES
// =====================================================

import AcademicPage from "../pages/academic/AcademicPage";
import NoticeList from "../pages/notifications/NoticeList";
import AdminResources from "../pages/admin/AdminResources";
import StudentsPage from "../pages/admin/StudentsPage";
import KnowledgePage from "../pages/admin/KnowledgePage";
import StudentAcademicPage from "../pages/admin/StudentAcademicPage";
import SemesterPlansPage from "../pages/admin/SemesterPlansPage";
import CurriculumPage from "../pages/admin/CurriculumPage";
import StudentProfile from "../pages/student/StudentProfile";

// =====================================================
// MENU ĐÀO TẠO
// =====================================================

const trainingItems = [
    "Quản lý khoa",
    "Quản lý ngành",
    "Quản lý môn học",
    "Quản lý học kỳ",
    "Chương trình đào tạo",
    "Kế hoạch đào tạo theo kỳ"
];

// =====================================================
// DASHBOARD
// =====================================================

export default function Dashboard({
    user,
    logout
}: {
    user: User;
    logout: () => void;
}) {

    // =================================================
    // STATE
    // =================================================

    const [active, setActive] = useState(() => {
        try {
            return (
                decodeURIComponent(
                    window.location.hash.slice(1)
                ) || "Tổng quan"
            );
        } catch {
            return "Tổng quan";
        }
    });

    const [mobileMenu, setMobileMenu] = useState(false);
    const [trainingOpen, setTrainingOpen] = useState(true);

    const [notices, setNotices] = useState<Notice[]>([]);
    const [unread, setUnread] = useState(0);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(true);

    // =================================================
    // ĐỒNG BỘ ĐƯỜNG DẪN
    // =================================================

    useEffect(() => {
        const sync = () => {
            try {
                setActive(
                    decodeURIComponent(
                        window.location.hash.slice(1)
                    ) || "Tổng quan"
                );
            } catch {
                setActive("Tổng quan");
            }
        };

        window.addEventListener("hashchange", sync);

        return () => {
            window.removeEventListener("hashchange", sync);
        };
    }, []);

    // =================================================
    // ĐIỀU HƯỚNG
    // =================================================

    function navigate(label: string) {
        window.history.pushState(
            null,
            "",
            `#${encodeURIComponent(label)}`
        );

        setActive(label);
    }

    // =================================================
    // LOAD THÔNG BÁO
    // =================================================

    async function loadNotices() {
        setLoading(true);
        setError("");

        try {
            const [list, count] = await Promise.all([

                api.get<
                    ApiResponse<
                        {
                            data?: Notice[];
                            items?: Notice[];
                            notifications?: Notice[];
                        } | Notice[]
                    >
                >("/notifications", {
                    params: {
                        limit: 10
                    }
                }),

                api.get<
                    ApiResponse<{
                        unreadCount?: number;
                    }>
                >("/notifications/unread-count")

            ]);

            const data = list.data.data;

            setNotices(
                Array.isArray(data)
                    ? data
                    : data.data ??
                      data.items ??
                      data.notifications ??
                      []
            );

            setUnread(
                count.data.data.unreadCount ?? 0
            );

        } catch (requestError) {
            setError(getError(requestError));
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        void Promise.resolve().then(loadNotices);
    }, []);

    const list = navigation[user.role];

    const isNotifications = active === "Thông báo";

    // =================================================
    // HIỂN THỊ NỘI DUNG THEO CHỨC NĂNG
    // =================================================

    function renderContent() {

        // =============================================
        // SINH VIÊN
        // =============================================

        if (user.role === "student") {

            // Hồ sơ sinh viên
            if (active === "Hồ sơ sinh viên") {
                return <StudentProfile email={user.email} />;
            }

            // Kết quả và tiến độ học tập
            if (active === "Kết quả & tiến độ") {
                return <AcademicPage />;
            }
        }

        // =============================================
        // QUẢN TRỊ VIÊN
        // =============================================

        if (user.role === "admin") {

            if (active === "Tri thức AI – RAG") {
                return <KnowledgePage />;
            }

            if (active === "Quản lý học tập") {
                return <StudentAcademicPage />;
            }

            if (active === "Kế hoạch đào tạo theo kỳ") {
                return <SemesterPlansPage />;
            }

            if (active === "Chương trình đào tạo") {
                return <CurriculumPage />;
            }

            if (
                [
                    "Quản lý khoa",
                    "Quản lý ngành",
                    "Quản lý môn học"
                ].includes(active)
            ) {
                return (
                    <AdminResources
                        key={active}
                        section="Đào tạo"
                        initialIndex={[
                            "Quản lý khoa",
                            "Quản lý ngành",
                            "Quản lý môn học",
                            "Chương trình đào tạo"
                        ].indexOf(active)}
                    />
                );
            }

            if (active === "Quản lý học kỳ") {
                return (
                    <AdminResources
                        key={active}
                        section={active}
                    />
                );
            }

            if (active === "Quản lý tài khoản") {
                return (
                    <section className="academic-panel">
                        <h2>Quản lý tài khoản</h2>

                        <p>
                            Backend chưa có API quản lý
                            tài khoản và phân quyền.
                        </p>
                    </section>
                );
            }

            if (active === "Thống kê và phân tích") {
                return (
                    <section className="academic-panel">

                        <h2>Thống kê và phân tích</h2>

                        <p>
                            Backend hiện có phân tích
                            theo từng sinh viên, chưa có
                            API thống kê toàn hệ thống.
                        </p>

                        <StudentAcademicPage />

                    </section>
                );
            }

            if (active === "Sinh viên") {
                return <StudentsPage />;
            }

            if (
                [
                    "Lớp hành chính",
                    "Đào tạo",
                    "Lịch & phòng học",
                    "Quản lý điểm danh"
                ].includes(active)
            ) {
                return (
                    <AdminResources
                        key={active}
                        section={active}
                    />
                );
            }
        }

        // =============================================
        // THÔNG BÁO
        // =============================================

        if (isNotifications) {
            return (
                <>
                    <section className="section-heading">

                        <div>
                            <h2>Thông báo</h2>

                            <p>
                                Quản lý các cập nhật
                                của tài khoản
                            </p>
                        </div>

                        <button
                            className="secondary"
                            onClick={() => void loadNotices()}
                        >
                            Làm mới
                        </button>

                    </section>

                    <NoticeList
                        notices={notices}
                        loading={loading}
                        error={error}
                    />
                </>
            );
        }

        // =============================================
        // TRANG TỔNG QUAN
        // =============================================

        if (active === "Tổng quan") {
            return (
                <>
                    <section className="welcome">

                        <div>
                            <h2>Xin chào!</h2>

                            <p>
                                {user.email} ·{" "}
                                {roleLabel[user.role]}
                            </p>
                        </div>

                        <div className="status-chip">

                            <CheckCircle2 size={17} />

                            Tài khoản đang hoạt động

                        </div>

                    </section>

                    <section className="section-heading">

                        <div>
                            <h2>Thông báo gần đây</h2>

                            <p>
                                Cập nhật mới dành cho bạn
                            </p>
                        </div>

                    </section>

                    <NoticeList
                        notices={notices.slice(0, 5)}
                        loading={loading}
                        error={error}
                    />
                </>
            );
        }

        // =============================================
        // CHỨC NĂNG CHƯA TRIỂN KHAI
        // =============================================

        return (
            <section className="coming-soon">

                <BookOpen size={32} />

                <h2>{active}</h2>

                <p>
                    Giao diện đã được đặt trong luồng{" "}
                    {roleLabel[user.role]}.
                    Phần gọi API nghiệp vụ sẽ được
                    nối theo endpoint tương ứng.
                </p>

            </section>
        );
    }

    // =================================================
    // GIAO DIỆN DASHBOARD
    // =================================================

    return (
        <div className="app-shell">

            {/* ====================================== */}
            {/* SIDEBAR */}
            {/* ====================================== */}

            <aside
                className={
                    mobileMenu
                        ? "sidebar open"
                        : "sidebar"
                }
            >

                {/* Logo */}

                <div className="side-brand">

                    <GraduationCap />

                    <span>EduTrack</span>

                    <button
                        className="icon-button close"
                        onClick={() => setMobileMenu(false)}
                    >
                        <X />
                    </button>

                </div>

                {/* Vai trò */}

                <p className="sidebar-role">
                    {roleLabel[user.role]}
                </p>

                {/* Menu chức năng */}

                <nav>

                    {list.map(({ label, icon: Icon }) => (

                        <div key={label}>

                            <button
                                className={
                                    active === label
                                        ? "nav-item active"
                                        : "nav-item"
                                }
                                onClick={() => {

                                    if (
                                        user.role === "admin" &&
                                        label === "Đào tạo"
                                    ) {
                                        setTrainingOpen(
                                            !trainingOpen
                                        );

                                        return;
                                    }

                                    navigate(label);

                                    setMobileMenu(false);
                                }}
                            >

                                <Icon size={19} />

                                {label}

                                {label === "Thông báo" &&
                                    unread > 0 && (

                                        <span className="badge">
                                            {unread}
                                        </span>

                                    )}

                                {user.role === "admin" &&
                                    label === "Đào tạo" && (

                                        <span className="training-arrow">
                                            {trainingOpen
                                                ? "⌃"
                                                : "⌄"}
                                        </span>

                                    )}

                            </button>

                            {/* Menu con đào tạo */}

                            {user.role === "admin" &&
                                label === "Đào tạo" &&
                                trainingOpen && (

                                    <div className="training-menu">

                                        {trainingItems.map(
                                            (item) => (

                                                <button
                                                    key={item}
                                                    className={
                                                        active === item
                                                            ? "training-item active"
                                                            : "training-item"
                                                    }
                                                    onClick={() => {
                                                        navigate(item);

                                                        setMobileMenu(false);
                                                    }}
                                                >
                                                    {item}
                                                </button>

                                            )
                                        )}

                                    </div>

                                )}

                        </div>

                    ))}

                </nav>

                {/* Đăng xuất */}

                <button
                    className="nav-item logout"
                    onClick={logout}
                >

                    <LogOut size={19} />

                    Đăng xuất

                </button>

            </aside>

            {/* ====================================== */}
            {/* MAIN PAGE */}
            {/* ====================================== */}

            <div className="page">

                {/* HEADER */}

                <header>

                    <button
                        className="icon-button menu-button"
                        onClick={() => setMobileMenu(true)}
                    >
                        <Menu />
                    </button>

                    <div>

                        <p className="eyebrow">
                            {roleLabel[user.role]}
                        </p>

                        <h1>{active}</h1>

                    </div>

                    {/* Thông báo */}

                    <button
                        className="notification-button"
                        onClick={() => navigate("Thông báo")}
                    >

                        <Bell size={20} />

                        {unread > 0 && (
                            <span>{unread}</span>
                        )}

                    </button>

                    {/* Avatar */}

                    <div className="user-avatar">
                        {user.email[0]?.toUpperCase()}
                    </div>

                </header>

                {/* NỘI DUNG CHÍNH */}

                <main className="content">
                    {renderContent()}
                </main>

            </div>

        </div>
    );
}