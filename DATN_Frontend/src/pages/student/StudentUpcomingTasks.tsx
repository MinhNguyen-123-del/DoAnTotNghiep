
import { useEffect, useState } from "react";

import {
    ClipboardList,
    CheckCircle2,
    Clock,
    TriangleAlert,
    RefreshCw,
    ArrowRight,
    Circle,
    CalendarDays,
    ListTodo
} from "lucide-react";

import type { AxiosError } from "axios";
import type { ApiResponse } from "../../types";

import api from "../../services/api";

// =====================================================
// 1. KHAI BÁO KIỂU DỮ LIỆU
// =====================================================

interface StudentUpcomingTasksProps {
    onNavigate: (label: string) => void;
}

interface StudentProfile {
    _id: string;
}

interface StudyPlan {
    _id: string;
    planName: string;

    status:
        | "draft"
        | "active"
        | "completed"
        | "cancelled";
}

interface StudyTask {
    _id: string;

    student: string;

    studyPlan: string;

    title: string;

    description?: string;

    dueDate: string;

    priority:
        | "low"
        | "medium"
        | "high"
        | "urgent";

    status:
        | "todo"
        | "in_progress"
        | "completed"
        | "cancelled";

    completedAt?: string | null;

    isOverdue?: boolean;
}

interface DashboardTask extends StudyTask {
    planId: string;
    planName: string;
}

// =====================================================
// 2. CẤU HÌNH DEADLINE
// =====================================================

// Đồng nhất với deadline-reminder.service.js

const REMINDER_HOURS = 24;

const REMINDER_MS =
    REMINDER_HOURS * 60 * 60 * 1000;

// =====================================================
// 3. HÀM HỖ TRỢ
// =====================================================

const getErrorMessage = (
    error: unknown,
    fallback: string
): string => {

    return (
        (error as AxiosError<{ message?: string }>)
            .response?.data?.message ??
        (error instanceof Error
            ? error.message
            : fallback)
    );

};

const formatDate = (
    value?: string | null
): string => {

    if (!value) {
        return "Chưa cập nhật";
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Thời gian không hợp lệ";
    }

    return date.toLocaleString(
        "vi-VN",
        {
            timeZone: "Asia/Ho_Chi_Minh",
            hour: "2-digit",
            minute: "2-digit",
            day: "2-digit",
            month: "2-digit",
            year: "numeric"
        }
    );

};

// Kiểm tra công việc chưa hoàn thành

const isPendingTask = (
    task: StudyTask
): boolean => {

    return (
        task.status === "todo" ||
        task.status === "in_progress"
    );

};

// Kiểm tra công việc quá hạn

const isOverdueTask = (
    task: StudyTask,
    now: number
): boolean => {

    if (!isPendingTask(task)) {
        return false;
    }

    const dueTime =
        new Date(task.dueDate).getTime();

    return (
        Number.isFinite(dueTime) &&
        dueTime < now
    );

};

// Kiểm tra công việc sắp đến hạn

const isUpcomingTask = (
    task: StudyTask,
    now: number
): boolean => {

    if (!isPendingTask(task)) {
        return false;
    }

    const dueTime =
        new Date(task.dueDate).getTime();

    if (!Number.isFinite(dueTime)) {
        return false;
    }

    const remainingTime = dueTime - now;

    return (
        remainingTime > 0 &&
        remainingTime <= REMINDER_MS
    );

};

// =====================================================
// 4. NHÃN TRẠNG THÁI VÀ MỨC ĐỘ ƯU TIÊN
// =====================================================

const priorityLabels: Record<
    StudyTask["priority"],
    string
> = {

    low: "Thấp",

    medium: "Trung bình",

    high: "Cao",

    urgent: "Khẩn cấp"

};

const priorityClasses: Record<
    StudyTask["priority"],
    string
> = {

    low: "bg-slate-100 text-slate-600",

    medium: "bg-blue-50 text-blue-700",

    high: "bg-orange-100 text-orange-700",

    urgent: "bg-red-100 text-red-700"

};

const statusLabels: Record<
    StudyTask["status"],
    string
> = {

    todo: "Chưa thực hiện",

    in_progress: "Đang thực hiện",

    completed: "Đã hoàn thành",

    cancelled: "Đã hủy"

};

// =====================================================
// 5. COMPONENT CÔNG VIỆC HỌC TẬP
// =====================================================

export default function StudentUpcomingTasks({
    onNavigate
}: StudentUpcomingTasksProps) {

    const [studentId, setStudentId] =
        useState("");

    const [tasks, setTasks] =
        useState<DashboardTask[]>([]);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState("");

    const [actionError, setActionError] =
        useState("");

    const [successMessage, setSuccessMessage] =
        useState("");

    const [updatingTaskId, setUpdatingTaskId] =
        useState<string | null>(null);

    const [reload, setReload] =
        useState(0);

    const [now, setNow] =
        useState(() => Date.now());

    // =================================================
    // 6. CẬP NHẬT THỜI GIAN DEADLINE
    // =================================================

    useEffect(() => {

        const timer = window.setInterval(() => {

            setNow(Date.now());

        }, 60000);

        return () => {

            window.clearInterval(timer);

        };

    }, []);

    // =================================================
    // 7. LẤY DỮ LIỆU THẬT TỪ BACKEND
    // =================================================

    useEffect(() => {

        const controller = new AbortController();

        async function loadTasks() {

            setLoading(true);

            setError("");

            setTasks([]);

            setStudentId("");

            try {

                // -------------------------------------
                // BƯỚC 1: LẤY HỒ SƠ SINH VIÊN
                // -------------------------------------

                const studentResponse =
                    await api.get<
                        ApiResponse<StudentProfile>
                    >(
                        "/students/me",
                        {
                            signal: controller.signal
                        }
                    );

                const id =
                    studentResponse.data.data?._id;

                if (!id) {

                    throw new Error(
                        "Không tìm thấy hồ sơ sinh viên."
                    );

                }

                // -------------------------------------
                // BƯỚC 2: LẤY KẾ HOẠCH HỌC TẬP
                // -------------------------------------

                const planResponse =
                    await api.get<
                        ApiResponse<StudyPlan[]>
                    >(
                        `/study-plans/students/${id}`,
                        {
                            signal: controller.signal
                        }
                    );

                const plans =
                    planResponse.data.data;

                if (
                    !planResponse.data.success ||
                    !Array.isArray(plans)
                ) {

                    throw new Error(
                        "Dữ liệu kế hoạch học tập không hợp lệ."
                    );

                }

                // Không lấy kế hoạch đã hủy

                const validPlans =
                    plans.filter(
                        plan =>
                            plan.status !== "cancelled"
                    );

                // -------------------------------------
                // BƯỚC 3: LẤY CÔNG VIỆC TỪ KẾ HOẠCH
                // -------------------------------------

                const taskGroups =
                    await Promise.all(

                        validPlans.map(async plan => {

                            const response =
                                await api.get<
                                    ApiResponse<StudyTask[]>
                                >(
                                    `/study-plans/students/${id}/${plan._id}/tasks`,
                                    {
                                        signal:
                                            controller.signal
                                    }
                                );

                            if (
                                !response.data.success ||
                                !Array.isArray(
                                    response.data.data
                                )
                            ) {

                                throw new Error(
                                    `Không thể đọc công việc của kế hoạch ${plan.planName}.`
                                );

                            }

                            return response.data.data.map(
                                task => ({

                                    ...task,

                                    planId: plan._id,

                                    planName: plan.planName

                                })
                            );

                        })

                    );

                if (controller.signal.aborted) {
                    return;
                }

                // Gộp công việc từ các kế hoạch

                const allTasks = taskGroups.flat();

                setStudentId(id);

                setTasks(allTasks);

                setNow(Date.now());

            } catch (requestError) {

                if (!controller.signal.aborted) {

                    setError(
                        getErrorMessage(
                            requestError,
                            "Không thể tải công việc học tập."
                        )
                    );

                }

            } finally {

                if (!controller.signal.aborted) {

                    setLoading(false);

                }

            }

        }

        void loadTasks();

        return () => {

            controller.abort();

        };

    }, [reload]);

    // =================================================
    // 8. THỐNG KÊ CÔNG VIỆC
    // =================================================

    // Không tính công việc đã hủy

    const validTasks = tasks.filter(
        task => task.status !== "cancelled"
    );

    const completedTasks = validTasks.filter(
        task => task.status === "completed"
    );

    const pendingTasks = validTasks.filter(
        isPendingTask
    );

    const upcomingTasks = pendingTasks.filter(
        task => isUpcomingTask(task, now)
    );

    const overdueTasks = pendingTasks.filter(
        task => isOverdueTask(task, now)
    );

    // Sắp xếp công việc theo thời hạn gần nhất

    const sortedTasks = [...pendingTasks].sort(
        (a, b) => {

            const aTime =
                new Date(a.dueDate).getTime();

            const bTime =
                new Date(b.dueDate).getTime();

            return (
                (Number.isFinite(aTime)
                    ? aTime
                    : Infinity) -
                (Number.isFinite(bTime)
                    ? bTime
                    : Infinity)
            );

        }
    );

    // Dashboard chỉ hiển thị tối đa 5 công việc

    const displayedTasks =
        sortedTasks.slice(0, 5);

    // =================================================
    // 9. ĐÁNH DẤU HOÀN THÀNH CÔNG VIỆC
    // =================================================

    const completeTask = async (
        task: DashboardTask
    ) => {

        if (
            !studentId ||
            updatingTaskId ||
            !isPendingTask(task)
        ) {
            return;
        }

        setUpdatingTaskId(task._id);

        setActionError("");

        setSuccessMessage("");

        try {

            const response =
                await api.patch<
                    ApiResponse<StudyTask>
                >(
                    `/study-plans/students/${studentId}/${task.planId}/tasks/${task._id}`,
                    {
                        status: "completed"
                    }
                );

            const updatedTask =
                response.data.data;

            if (
                !response.data.success ||
                !updatedTask ||
                updatedTask._id !== task._id ||
                updatedTask.status !== "completed"
            ) {

                throw new Error(
                    "Backend chưa xác nhận hoàn thành công việc."
                );

            }

            // Chỉ cập nhật sau khi Backend thành công

            setTasks(previous =>

                previous.map(item =>

                    item._id === task._id

                        ? {
                            ...item,
                            ...updatedTask
                        }

                        : item

                )

            );

            setSuccessMessage(
                `Đã hoàn thành: ${task.title}`
            );

        } catch (requestError) {

            setActionError(
                getErrorMessage(
                    requestError,
                    "Không thể cập nhật công việc."
                )
            );

        } finally {

            setUpdatingTaskId(null);

        }

    };

    // =================================================
    // 10. DANH SÁCH CHỈ SỐ
    // =================================================

    const statistics = [

        {
            title: "Tổng công việc",

            value: validTasks.length,

            icon: ClipboardList,

            color: "text-blue-600",

            background: "bg-blue-50"
        },

        {
            title: "Đã hoàn thành",

            value: completedTasks.length,

            icon: CheckCircle2,

            color: "text-green-600",

            background: "bg-green-50"
        },

        {
            title: "Chưa hoàn thành",

            value: pendingTasks.length,

            icon: ListTodo,

            color: "text-slate-600",

            background: "bg-slate-100"
        },

        {
            title: "Sắp đến hạn",

            value: upcomingTasks.length,

            icon: Clock,

            color: "text-orange-600",

            background: "bg-orange-50"
        },

        {
            title: "Đã quá hạn",

            value: overdueTasks.length,

            icon: TriangleAlert,

            color: "text-red-600",

            background: "bg-red-50"
        }

    ];

    // =================================================
    // 11. GIAO DIỆN
    // =================================================

    return (

        <section className="rounded-xl border border-slate-200 bg-white p-6">

            {/* TIÊU ĐỀ */}

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

                <div className="flex items-center gap-3">

                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50">

                        <ClipboardList
                            size={25}
                            className="text-blue-600"
                        />

                    </div>

                    <div>

                        <h3 className="text-lg font-semibold text-slate-800">

                            Công việc học tập

                        </h3>

                        <p className="mt-1 text-sm text-slate-500">

                            Theo dõi nhiệm vụ và thời hạn hoàn thành

                        </p>

                    </div>

                </div>

                <button
                    type="button"
                    disabled={
                        loading ||
                        updatingTaskId !== null
                    }
                    onClick={() => {

                        setSuccessMessage("");

                        setActionError("");

                        setReload(value => value + 1);

                    }}
                    className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >

                    <RefreshCw
                        size={16}
                        className={
                            loading ? "animate-spin" : ""
                        }
                    />

                    Làm mới

                </button>

            </div>

            {/* ======================================= */}
            {/* THÔNG BÁO LỖI */}
            {/* ======================================= */}

            {error && (

                <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-700">

                    <TriangleAlert
                        size={20}
                        className="shrink-0"
                    />

                    <div>

                        <p className="font-semibold">

                            Không thể tải công việc

                        </p>

                        <p className="mt-1 text-sm">

                            {error}

                        </p>

                    </div>

                </div>

            )}

            {actionError && (

                <div
                    role="alert"
                    className="mb-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                >

                    {actionError}

                </div>

            )}

            {successMessage && (

                <div
                    role="status"
                    className="mb-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 p-3 text-sm text-green-700"
                >

                    <CheckCircle2 size={18} />

                    {successMessage}

                </div>

            )}

            {/* ======================================= */}
            {/* THỐNG KÊ CÔNG VIỆC */}
            {/* ======================================= */}

            <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-5">

                {statistics.map(item => {

                    const Icon = item.icon;

                    return (

                        <div
                            key={item.title}
                            className="rounded-xl border border-slate-200 p-4"
                        >

                            <div className={`mb-3 flex h-10 w-10 items-center justify-center rounded-lg ${item.background}`}>

                                <Icon
                                    size={21}
                                    className={item.color}
                                />

                            </div>

                            {loading ? (

                                <div className="h-7 w-12 animate-pulse rounded bg-slate-200" />

                            ) : (

                                <p className={`text-2xl font-bold ${item.color}`}>

                                    {error
                                        ? "--"
                                        : item.value}

                                </p>

                            )}

                            <p className="mt-2 text-xs font-medium text-slate-500">

                                {item.title}

                            </p>

                        </div>

                    );

                })}

            </div>

            {/* ======================================= */}
            {/* CẢNH BÁO DEADLINE */}
            {/* ======================================= */}

            {!loading &&
                !error &&
                overdueTasks.length > 0 && (

                <div className="mt-5 flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">

                    <TriangleAlert
                        size={21}
                        className="shrink-0 text-red-600"
                    />

                    <div>

                        <p className="font-semibold text-red-700">

                            Bạn có {overdueTasks.length} công việc đã quá hạn

                        </p>

                        <p className="mt-1 text-sm text-red-600">

                            Hãy kiểm tra và hoàn thành các nhiệm vụ còn tồn đọng.

                        </p>

                    </div>

                </div>

            )}

            {/* ======================================= */}
            {/* DANH SÁCH CÔNG VIỆC */}
            {/* ======================================= */}

            <div className="mt-6 border-t border-slate-200 pt-5">

                <div className="mb-4 flex flex-wrap items-center justify-between gap-2">

                    <h4 className="font-semibold text-slate-800">

                        Công việc cần thực hiện

                    </h4>

                    {!loading && !error && (

                        <span className="text-xs text-slate-500">

                            {pendingTasks.length} công việc chưa hoàn thành

                        </span>

                    )}

                </div>

                {loading ? (

                    <div className="animate-pulse space-y-3">

                        {[1, 2, 3].map(item => (

                            <div
                                key={item}
                                className="h-24 rounded-xl bg-slate-100"
                            />

                        ))}

                    </div>

                ) : error ? (

                    <p className="text-sm text-slate-500">

                        Vui lòng làm mới để tải lại dữ liệu.

                    </p>

                ) : displayedTasks.length === 0 ? (

                    /* KHÔNG CÓ CÔNG VIỆC */

                    <div className="flex min-h-[180px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">

                        <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-green-50">

                            <CheckCircle2
                                size={30}
                                className="text-green-500"
                            />

                        </div>

                        <p className="font-semibold text-slate-700">

                            Không có công việc cần thực hiện

                        </p>

                        <p className="mt-2 text-sm text-slate-500">

                            Công việc mới sẽ xuất hiện khi được thêm vào kế hoạch học tập.

                        </p>

                    </div>

                ) : (

                    <div className="space-y-3">

                        {displayedTasks.map(task => {

                            const overdue =
                                isOverdueTask(task, now);

                            const upcoming =
                                isUpcomingTask(task, now);

                            const updating =
                                updatingTaskId === task._id;

                            return (

                                <div
                                    key={task._id}
                                    className={`rounded-xl border p-4 ${
                                        overdue
                                            ? "border-red-200 bg-red-50/40"
                                            : upcoming
                                                ? "border-orange-200 bg-orange-50/40"
                                                : "border-slate-200"
                                    }`}
                                >

                                    <div className="flex items-start gap-3">

                                        {/* NÚT HOÀN THÀNH */}

                                        <button
                                            type="button"
                                            disabled={
                                                updatingTaskId !== null
                                            }
                                            onClick={() =>
                                                void completeTask(task)
                                            }
                                            title="Đánh dấu hoàn thành"
                                            aria-label={`Hoàn thành ${task.title}`}
                                            className="mt-1 shrink-0 text-slate-400 hover:text-green-600 disabled:opacity-50"
                                        >

                                            {updating ? (

                                                <RefreshCw
                                                    size={23}
                                                    className="animate-spin text-blue-600"
                                                />

                                            ) : (

                                                <Circle size={23} />

                                            )}

                                        </button>

                                        <div className="min-w-0 flex-1">

                                            <div className="flex flex-wrap items-center justify-between gap-2">

                                                <h5 className="font-semibold text-slate-800">

                                                    {task.title}

                                                </h5>

                                                <span className={`rounded-full px-3 py-1 text-xs font-medium ${
                                                    priorityClasses[
                                                        task.priority
                                                    ] ??
                                                    "bg-slate-100 text-slate-600"
                                                }`}>

                                                    Ưu tiên:{" "}

                                                    {priorityLabels[
                                                        task.priority
                                                    ] ??
                                                        "Chưa xác định"}

                                                </span>

                                            </div>

                                            <p className="mt-1 text-xs text-slate-500">

                                                {task.planName}

                                            </p>

                                            {task.description && (

                                                <p className="mt-2 text-sm text-slate-600">

                                                    {task.description}

                                                </p>

                                            )}

                                            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">

                                                <span className={`flex items-center gap-1 ${
                                                    overdue
                                                        ? "text-red-600"
                                                        : upcoming
                                                            ? "text-orange-600"
                                                            : "text-slate-500"
                                                }`}>

                                                    <CalendarDays size={14} />

                                                    Deadline:{" "}

                                                    {formatDate(task.dueDate)}

                                                </span>

                                                {overdue ? (

                                                    <span className="rounded-full bg-red-100 px-2 py-1 font-medium text-red-700">

                                                        Đã quá hạn

                                                    </span>

                                                ) : upcoming ? (

                                                    <span className="rounded-full bg-orange-100 px-2 py-1 font-medium text-orange-700">

                                                        Sắp đến hạn

                                                    </span>

                                                ) : (

                                                    <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">

                                                        {statusLabels[
                                                            task.status
                                                        ]}

                                                    </span>

                                                )}

                                            </div>

                                        </div>

                                    </div>

                                </div>

                            );

                        })}

                    </div>

                )}

                {!loading &&
                    !error &&
                    pendingTasks.length >
                        displayedTasks.length && (

                    <p className="mt-4 text-xs text-slate-500">

                        Đang hiển thị {displayedTasks.length} / {pendingTasks.length} công việc.

                    </p>

                )}

            </div>

            {/* ======================================= */}
            {/* ĐIỀU HƯỚNG KẾ HOẠCH HỌC TẬP */}
            {/* ======================================= */}

            <div className="mt-5 flex justify-end">

                <button
                    type="button"
                    onClick={() =>
                        onNavigate("Kế hoạch học tập")
                    }
                    className="flex items-center gap-2 text-sm font-medium text-blue-600 hover:text-blue-800"
                >

                    Xem kế hoạch học tập

                    <ArrowRight size={16} />

                </button>

            </div>

        </section>

    );

}
