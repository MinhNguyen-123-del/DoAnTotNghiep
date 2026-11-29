import {
    Bell,
    BookOpen,
    CalendarDays,
    ChartNoAxesCombined,
    CheckCircle2,
    ClipboardList,
    GraduationCap,
    LayoutDashboard,
    Users,
    UserCog,
    BrainCircuit,
    UserRound
} from "lucide-react";

import type { Role } from "../types";

// =====================================================
// 1. TÊN VAI TRÒ
// =====================================================

export const roleLabel: Record<Role, string> = {
    student: "Sinh viên",
    instructor: "Giảng viên",
    advisor: "Cố vấn học tập",
    admin: "Quản trị viên"
};

// =====================================================
// 2. MENU THEO VAI TRÒ
// =====================================================

export const navigation: Record<
    Role,
    {
        label: string;
        icon: typeof LayoutDashboard;
    }[]
> = {

    // =================================================
    // SINH VIÊN
    // =================================================

    student: [
        {
            label: "Tổng quan",
            icon: LayoutDashboard
        },
        {
            label: "Hồ sơ sinh viên",
            icon: UserRound
        },
        {
            label: "Kết quả & tiến độ",
            icon: GraduationCap
        },
        {
            label: "Phân tích học tập",
            icon: ChartNoAxesCombined
        },
        {
            label: "Kế hoạch học tập",
            icon: ClipboardList
        },
        {
            label: "Lịch học & lịch thi",
            icon: CalendarDays
        },
        {
            label: "Thông báo",
            icon: Bell
        }
    ],

    // =================================================
    // GIẢNG VIÊN
    // =================================================

    instructor: [
        {
            label: "Tổng quan",
            icon: LayoutDashboard
        },
        {
            label: "Lớp học phần",
            icon: Users
        },
        {
            label: "Điểm danh",
            icon: CheckCircle2
        },
        {
            label: "Lịch giảng dạy",
            icon: CalendarDays
        }
    ],

    // =================================================
    // CỐ VẤN HỌC TẬP
    // =================================================

    advisor: [
        {
            label: "Tổng quan",
            icon: LayoutDashboard
        },
        {
            label: "Sinh viên phụ trách",
            icon: Users
        },
        {
            label: "Kết quả học tập",
            icon: GraduationCap
        },
        {
            label: "Chương trình đào tạo",
            icon: BookOpen
        }
    ],

    // =================================================
    // QUẢN TRỊ VIÊN
    // =================================================

    admin: [
        {
            label: "Tổng quan",
            icon: LayoutDashboard
        },
        {
            label: "Quản lý tài khoản",
            icon: UserCog
        },
        {
            label: "Sinh viên",
            icon: Users
        },
        {
            label: "Lớp hành chính",
            icon: GraduationCap
        },
        {
            label: "Đào tạo",
            icon: BookOpen
        },
        {
            label: "Quản lý học tập",
            icon: ClipboardList
        },
        {
            label: "Quản lý điểm danh",
            icon: CheckCircle2
        },
        {
            label: "Thống kê và phân tích",
            icon: ChartNoAxesCombined
        },
        {
            label: "Lịch & phòng học",
            icon: CalendarDays
        },
        {
            label: "Thông báo",
            icon: Bell
        },
        {
            label: "Tri thức AI – RAG",
            icon: BrainCircuit
        }
    ]
};