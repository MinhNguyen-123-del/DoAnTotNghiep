import Consultation from "../components/consultation/Consultation";
import StudentAnalytics from "../pages/student/StudentAnalytics";
import { useEffect, useState } from "react";
import StudentAIChat from "../components/chat/StudentAIChat";
import StudentLibrary from "../pages/student/StudentLibrary";
import {
    Bell,
    BookOpen,   
    CheckCircle2,
    GraduationCap,
    LogOut,
    Menu,
    X,
    UserRound,
    IdCard,
    School,
    Users,
    CalendarDays,
    ArrowRight
} from "lucide-react";

import api from "../services/api";
import type { ApiResponse, Notice, User } from "../types";
import { navigation, roleLabel } from "../config/navigation";
import { getError } from "../utils/error";

// =====================================================
// 1. IMPORT PAGES
// =====================================================

import StudentAcademicResults from "../pages/student/StudentAcademicResults";
import NoticeList from "../pages/notifications/NoticeList";
import AdminResources from "../pages/admin/AdminResources";
import StudentsPage from "../pages/admin/StudentsPage";
import KnowledgePage from "../pages/admin/KnowledgePage";
import AdminStatisticsPage from "../pages/admin/AdminStatisticsPage";
import AdminAcademicPage from "../pages/admin/AdminAcademicPage";
import AdminAttendancePage from "../pages/admin/AdminAttendancePage";
import AdminSchedulePage from "../pages/admin/AdminSchedulePage";
import SemesterPlansPage from "../pages/admin/SemesterPlansPage";
import CurriculumPage from "../pages/admin/CurriculumPage";
import AdminOverview from "../pages/admin/AdminOverview";
import AdminAccounts from "../pages/admin/AdminAccounts";
import AdministrativeClassesPage from "../pages/admin/AdministrativeClassesPage";
import FacultyPage from "../pages/admin/FacultyPage";
import MajorPage from "../pages/admin/MajorPage";
import SubjectPage from "../pages/admin/SubjectPage";
import SemesterPage from "../pages/admin/SemesterPage";
import StudentProfile from "../pages/student/StudentProfile";
import StudentOverview from "../pages/student/StudentOverview";
import AdvisorDashboard from "../pages/advisor/AdvisorDashboard";
import AdvisorStudents from "../pages/advisor/AdvisorStudents";
import NotificationsPage from "../pages/notifications/NotificationsPage";
import AdvisorAccount from "../pages/advisor/AdvisorAccount";
import StudentStudyPlan from "../pages/student/study-plan/StudentStudyPlan";
import StudentSchedule from "../pages/student/StudentSchedule";
import { InstructorHome, InstructorClassList } from "../pages/instructor/InstructorHome";
import InstructorAccount from "../pages/instructor/InstructorAccount";
import ClassManagement from "../pages/instructor/ClassManagement";

// =====================================================
// 2. KIỂU DỮ LIỆU HỒ SƠ SINH VIÊN
// =====================================================

interface StudentProfileData {
    _id: string;

    studentCode: string;

    fullName: string;

    avatar?: string | null;

    cohort?: string;

    admissionYear?: number;

    academicStatus?: string;

    faculty?: {
        code?: string;
        name?: string;
    };

    major?: {
        code?: string;
        name?: string;
    };

    administrativeClass?: string | {
        classCode?: string;
        className?: string;
    };
}

// =====================================================
// 3. HIỂN THỊ TRẠNG THÁI TIẾNG VIỆT
// =====================================================

const academicStatusLabels: Record<string, string> = {
    studying: "Đang học",
    reserved: "Bảo lưu",
    graduated: "Đã tốt nghiệp",
    suspended: "Đình chỉ",
    withdrawn: "Thôi học"
};

const accountStatusLabels: Record<string, string> = {
    active: "Tài khoản đang hoạt động",
    inactive: "Tài khoản ngừng hoạt động",
    locked: "Tài khoản bị khóa"
};

// =====================================================
// 4. MENU ĐÀO TẠO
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
// 5. COMPONENT DASHBOARD
// =====================================================

export default function Dashboard({
    user,
    logout
}: {
    user: User;
    logout: () => void;
}) {

    // =================================================
    // STATE ĐIỀU HƯỚNG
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

    const [mobileMenu, setMobileMenu] =
        useState(false);

    const [trainingOpen, setTrainingOpen] =
        useState(true);

    const [instructorClassId, setInstructorClassId] = useState<string | null>(null);
    const [studentPlanTab, setStudentPlanTab] = useState("Tổng quan");
    const [advisorClassId, setAdvisorClassId] = useState("");

    // =================================================
    // STATE THÔNG BÁO
    // =================================================

    const [notices, setNotices] =
        useState<Notice[]>([]);

    const [unread, setUnread] =
        useState(0);

    const [error, setError] =
        useState("");

    const [loading, setLoading] =
        useState(true);

    // =================================================
    // STATE HỒ SƠ SINH VIÊN
    // =================================================

    const [studentProfile, setStudentProfile] =
        useState<StudentProfileData | null>(null);

    const [profileLoading, setProfileLoading] =
        useState(true);

    const [profileError, setProfileError] =
        useState("");

    // =================================================
    // 6. ĐỒNG BỘ ĐƯỜNG DẪN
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

        window.addEventListener(
            "hashchange",
            sync
        );

        return () => {
            window.removeEventListener(
                "hashchange",
                sync
            );
        };

    }, []);

    // =================================================
    // 7. ĐIỀU HƯỚNG
    // =================================================

    function navigate(label: string) {

        if (user.role === "instructor" && active === "Lớp học phần" && label !== active && !window.dispatchEvent(new Event("instructor:before-navigate", { cancelable: true }))) return;

        if (label !== "Kế hoạch học tập") setStudentPlanTab("Tổng quan");

        window.history.pushState(
            null,
            "",
            `#${encodeURIComponent(label)}`
        );

        setActive(label);
        setMobileMenu(false);
    }

    // =================================================
    // 8. LẤY HỒ SƠ SINH VIÊN TỪ BACKEND
    // =================================================

    useEffect(() => {

        // Không gọi API hồ sơ sinh viên đối với Admin
        // hoặc các vai trò khác

        if (user.role !== "student") {
            let cancelled = false;
            void Promise.resolve().then(() => {
                if (cancelled) return;
                setStudentProfile(null);
                setProfileLoading(false);
                setProfileError("");
            });
            return () => { cancelled = true; };
        }

        const controller = new AbortController();

        async function loadStudentProfile() {

            setProfileLoading(true);
            setProfileError("");
            setStudentProfile(null);

            try {

                const response =
                    await api.get<
                        ApiResponse<StudentProfileData>
                    >(
                        "/students/me",
                        {
                            signal: controller.signal
                        }
                    );

                if (controller.signal.aborted) return;

                const profile = response.data.data;

                if (!profile || !profile._id) {

                    setProfileError(
                        "Không tìm thấy hồ sơ sinh viên."
                    );

                    return;
                }

                setStudentProfile(profile);

            } catch (requestError) {

                if (!controller.signal.aborted) {

                    setProfileError(
                        getError(requestError)
                    );

                }

            } finally {

                if (!controller.signal.aborted) {
                    setProfileLoading(false);
                }

            }

        }

        void loadStudentProfile();

        return () => {
            controller.abort();
        };

    }, [user.id, user.role]);

    // =================================================
    // 9. LẤY THÔNG BÁO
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
                >(
                    "/notifications",
                    {
                        params: {
                            limit: 10
                        }
                    }
                ),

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

            setError(
                getError(requestError)
            );

        } finally {

            setLoading(false);

        }
    }

    useEffect(() => {

        void Promise.resolve().then(loadNotices);

        const timer = window.setInterval(() => { if (document.visibilityState === "visible") void loadNotices(); }, 60000);
        return () => window.clearInterval(timer);

    }, []);

    // =================================================
    // 10. XỬ LÝ DỮ LIỆU HIỂN THỊ
    // =================================================

    const list = navigation[user.role];

    const isNotifications =
        active === "Thông báo";

    const studentName =
        studentProfile?.fullName?.trim() || "";

    const studentCode =
        studentProfile?.studentCode;

    const majorName =
        studentProfile?.major?.name;

    const facultyName =
        studentProfile?.faculty?.name;

    const className =
        typeof studentProfile?.administrativeClass === "object"
            ? studentProfile.administrativeClass?.className
                || studentProfile.administrativeClass?.classCode
            : undefined;

    const academicStatus =
        academicStatusLabels[
            studentProfile?.academicStatus ?? ""
        ] ?? "Chưa xác định";

    const accountStatus =
        accountStatusLabels[user.status ?? ""]
        ?? "Chưa xác định trạng thái tài khoản";

    const isAccountActive =
        user.status === "active";

    const avatarLetter =
        studentName
            ? studentName
                .split(/\s+/)
                .pop()
                ?.charAt(0)
                .toUpperCase()
            : user.email[0]?.toUpperCase();

    // =================================================
    // 11. THÔNG TIN TÓM TẮT SINH VIÊN
    // =================================================

    const studentInformation = [
        {
            label: "Mã sinh viên",
            value: studentCode,
            icon: IdCard
        },
        {
            label: "Ngành học",
            value: majorName,
            icon: GraduationCap
        },
        {
            label: "Lớp hành chính",
            value: className,
            icon: Users
        },
        {
            label: "Khoa",
            value: facultyName,
            icon: School
        },
        {
            label: "Khóa tuyển sinh",
            value: studentProfile?.cohort,
            icon: CalendarDays
        },
        {
            label: "Trạng thái học tập",
            value: academicStatus,
            icon: CheckCircle2
        }
    ];

    // =================================================
    // 12. GIAO DIỆN LỜI CHÀO SINH VIÊN
    // =================================================

    function renderStudentWelcome() {

        return (

            <section
                className="overflow-hidden rounded-2xl p-6 text-white shadow-sm md:p-8"
                style={{
                    background:
                        "linear-gradient(120deg, #142b48 0%, #1e4975 100%)"
                }}
            >

                {/* Thông tin sinh viên */}

                <div className="flex flex-wrap items-center justify-between gap-5">

                    <div className="flex items-center gap-4">

                        {/* Ảnh đại diện */}

                        <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white/30 bg-white/10">

                            {studentProfile?.avatar ? (

                                <img
                                    src={studentProfile.avatar}
                                    alt="Ảnh đại diện sinh viên"
                                    className="h-full w-full object-cover"
                                />

                            ) : (

                                <UserRound
                                    size={36}
                                    className="text-white"
                                />

                            )}

                        </div>

                        {/* Lời chào */}

                        <div>

                            <p className="mb-1 text-xs font-medium uppercase tracking-widest text-blue-200">

                                CỔNG THÔNG TIN SINH VIÊN

                            </p>

                            <h2 className="text-2xl font-semibold text-white md:text-3xl">

                                {profileLoading
                                    ? "Đang tải thông tin..."
                                    : studentName
                                        ? `Xin chào, ${studentName}!`
                                        : "Xin chào!"}

                            </h2>

                            <p className="mt-2 text-sm text-blue-100">

                                Chúc bạn có một ngày học tập hiệu quả.

                            </p>

                            <p className="mt-1 text-xs text-blue-200">

                                {user.email}

                            </p>

                        </div>

                    </div>

                    {/* Trạng thái tài khoản */}

                    <div
                        className={`flex items-center gap-2 rounded-full px-4 py-2 text-xs font-medium ${
                            isAccountActive
                                ? "bg-green-400/15 text-green-200"
                                : "bg-white/10 text-blue-100"
                        }`}
                    >

                        <CheckCircle2 size={16} />

                        {accountStatus}

                    </div>

                </div>

                {/* Lỗi tải hồ sơ */}

                {profileError && (

                    <div className="mt-5 rounded-lg border border-white/20 bg-white/10 p-3 text-sm text-white">

                        {profileError}

                    </div>

                )}

                {/* Thông tin đào tạo */}

                <div className="mt-6 grid grid-cols-1 gap-5 border-t border-white/20 pt-6 sm:grid-cols-2 xl:grid-cols-3">

                    {studentInformation.map(item => {

                        const Icon = item.icon;

                        return (

                            <div
                                key={item.label}
                                className="flex items-start gap-3"
                            >

                                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white/10">

                                    <Icon
                                        size={19}
                                        className="text-blue-200"
                                    />

                                </div>

                                <div className="min-w-0">

                                    <p className="text-xs text-blue-200">

                                        {item.label}

                                    </p>

                                    {profileLoading ? (

                                        <div className="mt-2 h-4 w-24 animate-pulse rounded bg-white/20" />

                                    ) : (

                                        <p className="mt-1 break-words text-sm font-medium text-white">

                                            {profileError
                                                ? "Không tải được"
                                                : item.value
                                                    || "Chưa cập nhật"}

                                        </p>

                                    )}

                                </div>

                            </div>

                        );

                    })}

                </div>

                {/* Xem hồ sơ sinh viên */}

                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/20 pt-5">

                    <p className="text-xs text-blue-200">

                        {studentProfile?.admissionYear
                            ? `Năm nhập học: ${studentProfile.admissionYear}`
                            : "Theo dõi thông tin và tiến độ học tập của bạn"}

                    </p>

                    <button
                        type="button"
                        onClick={() =>
                            navigate("Hồ sơ sinh viên")
                        }
                        className="flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/20"
                    >

                        Xem hồ sơ cá nhân

                        <ArrowRight size={16} />

                    </button>

                </div>

            </section>

        );
    }

    // =================================================
    // 13. HIỂN THỊ NỘI DUNG THEO CHỨC NĂNG
    // =================================================

    function renderContent() {

        if (isNotifications) return <NotificationsPage onChanged={() => void loadNotices()} onNavigate={url => { if (!url.startsWith("#")) return; try { const label = decodeURIComponent(url.slice(1)); if (navigation[user.role].some(item => item.label === label)) navigate(label); } catch { /* invalid links are ignored */ } }} />;

        if (user.role === "instructor") {
            if (active === "Tổng quan") return <InstructorHome onOpenClasses={() => { setInstructorClassId(null); navigate("Lớp học phần"); }} />;
            if (active === "Lớp học phần") return instructorClassId ? <ClassManagement key={instructorClassId} classId={instructorClassId} onBack={() => setInstructorClassId(null)} /> : <InstructorClassList onSelect={setInstructorClassId} />;
            if (active === "Tài khoản") return <InstructorAccount />;
        }

        // =============================================
        // SINH VIÊN
        // =============================================

        if (user.role === "student") {

            if (active === "Thư viện học tập") return <StudentLibrary />;
            if (active === "Trợ lý UniMate AI") return <section className="academic-panel"><h2>Trợ lý UniMate AI</h2><p>Hỏi về bài học, bài tập, GPA, học bổng, lịch học hoặc tài liệu.</p>{["Giải thích bài học cho tôi", "Tôi có bài tập nào chưa nộp?", "GPA của tôi hiện tại là bao nhiêu?", "Điều kiện xét học bổng là gì?", "Lịch học của tôi thế nào?", "Tìm tài liệu ôn tập giúp tôi"].map(question => <button key={question} className="admin-link" onClick={() => window.dispatchEvent(new CustomEvent("edutrack:open-student-chat", { detail: { question } }))}>{question}</button>)}<p><button className="primary" onClick={() => window.dispatchEvent(new Event("edutrack:open-student-chat"))}>Mở cuộc trò chuyện</button></p></section>;

            if (active === "Hồ sơ sinh viên") {

                return (
                    <StudentProfile
                        email={user.email}
                    />
                );

            }

            if (active === "Kế hoạch học tập") return <StudentStudyPlan initialTab={studentPlanTab} />;
            if (active === "Trao đổi cố vấn") return <section className="academic-panel">{profileLoading?<p>Đang tải hồ sơ…</p>:profileError?<p role="alert">{profileError}</p>:studentProfile?._id?<Consultation studentId={studentProfile._id} role="student"/>:<p>Chưa có hồ sơ sinh viên.</p>}</section>;
            if (active === "Học kỳ & lịch học") return <StudentSchedule onStudyPlan={() => { setStudentPlanTab("Công việc"); navigate("Kế hoạch học tập"); }} />;

            if (active === "Kết quả & tiến độ") {

                return <StudentAcademicResults onNavigate={navigate} />;

            }

        }

        if (user.role === "advisor") {
            if (active === "Tổng quan") return <AdvisorDashboard onStudents={classId => { setAdvisorClassId(classId ?? ""); navigate("Sinh viên phụ trách"); }} />;
            const advisorSections = {"Sinh viên phụ trách":"profile","Kết quả học tập":"academic","Chương trình đào tạo":"curriculum","Cảnh báo học vụ":"alerts","Kế hoạch học tập":"plans","Duyệt đăng ký học phần":"review","Tư vấn sinh viên":"consult"} as const;
            if (active in advisorSections) {
                type AdvisorLabel = keyof typeof advisorSections;
                const section=advisorSections[active as AdvisorLabel];
                return <AdvisorStudents initialClassId={advisorClassId} initialSection={section} onSectionChange={next=>{const label=(Object.keys(advisorSections) as AdvisorLabel[]).find(key=>advisorSections[key]===next);if(label&&label!==active)navigate(label);}} />;
            }
            if (active === "Tài khoản") return <AdvisorAccount />;
        }

        // =============================================
        // QUẢN TRỊ VIÊN
        // =============================================

        if (user.role === "admin") {

            if (active === "Tổng quan") return <AdminOverview />;
            if (active === "Quản lý điểm danh") return <AdminAttendancePage />;
            if (active === "Lịch & phòng học") return <AdminSchedulePage />;
            if (active === "Lớp hành chính") return <AdministrativeClassesPage />;
            if (active === "Quản lý khoa") return <FacultyPage />;
            if (active === "Quản lý ngành") return <MajorPage />;
            if (active === "Quản lý môn học") return <SubjectPage />;

            if (active === "Tri thức AI – RAG") {

                return <KnowledgePage />;

            }

            if (active === "Quản lý học tập") {

                return <AdminAcademicPage />;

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
                return <SemesterPage />;

            }

            if (active === "Quản lý tài khoản") {
                return <AdminAccounts />;

            }

            if (active === "Thống kê và phân tích") {
                return <AdminStatisticsPage />;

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
                            onClick={() =>
                                void loadNotices()
                            }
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

                <div className="space-y-6">

                    {/* Lời chào sinh viên */}

                    {user.role === "student" ? (

                        renderStudentWelcome()

                    ) : (

                        /* Giữ giao diện của các vai trò khác */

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

                                {accountStatus}

                            </div>

                        </section>

                    )}

                    {/* Tổng quan học tập */}

                    {user.role === "student" && (

                        <StudentOverview
                            onNavigate={navigate}
                        />

                    )}

                    {/* Thông báo gần đây */}

                    <section>

                        <div className="section-heading">

                            <div>

                                <h2>Thông báo gần đây</h2>

                                <p>
                                    Cập nhật mới dành cho bạn
                                </p>

                            </div>

                        </div>

                        <NoticeList
                            notices={notices.slice(0, 5)}
                            loading={loading}
                            error={error}
                        />

                    </section>

                </div>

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
    // 14. GIAO DIỆN DASHBOARD
    // =================================================

    return (

        <div className="app-shell">

            {/* ====================================== */}
            {/* SIDEBAR */}
            {/* ====================================== */}

            <aside
                className={
                    mobileMenu
                        ? `sidebar open ${user.role === "advisor" ? "advisor-sidebar" : ""}`
                        : `sidebar ${user.role === "advisor" ? "advisor-sidebar" : ""}`
                }
            >

                {/* Logo */}

                <div className="side-brand">

                    <GraduationCap />

                    <span>UniMate AI</span>

                    <button
                        className="icon-button close"
                        onClick={() =>
                            setMobileMenu(false)
                        }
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

                                }}
                            >

                                <Icon size={19} />

                                {label}

                                {/* Số thông báo chưa đọc */}

                                {label === "Thông báo" &&
                                    unread > 0 && (

                                        <span className="badge">

                                            {unread}

                                        </span>

                                    )}

                                {/* Mở rộng menu đào tạo */}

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

                                        {trainingItems.map(item => (

                                            <button
                                                key={item}
                                                className={
                                                    active === item
                                                        ? "training-item active"
                                                        : "training-item"
                                                }
                                                onClick={() =>
                                                    navigate(item)
                                                }
                                            >

                                                {item}

                                            </button>

                                        ))}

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
                        onClick={() =>
                            setMobileMenu(true)
                        }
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
                        onClick={() =>
                            navigate("Thông báo")
                        }
                    >

                        <Bell size={20} />

                        {unread > 0 && (

                            <span>{unread}</span>

                        )}

                    </button>

                    {/* Avatar người dùng */}

                    <div
                        className="user-avatar"
                        title={
                            studentName || user.email
                        }
                        style={{
                            overflow: "hidden"
                        }}
                    >

                        {user.role === "student" &&
                        studentProfile?.avatar ? (

                            <img
                                src={studentProfile.avatar}
                                alt="Ảnh đại diện"
                                className="h-full w-full object-cover"
                            />

                        ) : (

                            avatarLetter

                        )}

                    </div>

                </header>

              {/* NỘI DUNG CHÍNH */}

            <main className="content">

                {user.role === "student" &&
                active === "Phân tích học tập" ? (

                    <StudentAnalytics />

                ) : (

                    renderContent()

                )}

            </main>
            </div>

            {/* ====================================== */}
            {/* TRỢ LÝ TƯ VẤN HỌC TẬP GEMINI AI */}
            {/* ====================================== */}

            {user.role === "student" && (
                <StudentAIChat key={user.id} />
            )}
        </div>

    );
}

