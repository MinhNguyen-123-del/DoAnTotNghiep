
import { useEffect, useState } from "react";

import {
    CalendarDays,
    CalendarCheck,
    ClipboardList,
    Clock,
    MapPin,
    RefreshCw,
    TriangleAlert,
    BookOpen
} from "lucide-react";

import api from "../../services/api";
import { getError } from "../../utils/error";

// =====================================================
// 1. KHAI BÁO KIỂU DỮ LIỆU
// =====================================================

interface CourseClass {
    _id: string;

    classCode?: string;

    name?: string;

    subject?: {
        subjectCode?: string;
        subjectName?: string;
    };

    semester?: {
        semesterCode?: string;
        semesterName?: string;
    };
}

interface ClassSchedule {
    _id: string;

    courseClass?: CourseClass | null;

    sessionNumber?: number;

    sessionDate: string;

    startTime?: string;

    endTime?: string;

    classroom?: {
        roomCode?: string;
        building?: string;
    } | null;

    status: string;

    note?: string;
}

interface ExamSchedule {
    _id: string;

    courseClass?: CourseClass | null;

    startAt: string;

    endAt: string;

    room?: string;

    location?: string;

    examType?: string;

    status: string;

    note?: string;
}

interface ScheduleResponse<T> {
    success: boolean;

    studentId: string;

    total: number;

    data: T[];
}

// =====================================================
// 2. HÀM ĐỊNH DẠNG DỮ LIỆU
// =====================================================

const formatDate = (
    value?: string
): string => {

    if (!value) return "Chưa cập nhật";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Chưa cập nhật";
    }

    return date.toLocaleDateString(
        "vi-VN",
        {
            weekday: "long",
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            timeZone: "Asia/Ho_Chi_Minh"
        }
    );
};

const formatTime = (
    value?: string
): string => {

    if (!value) return "Chưa cập nhật";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "Chưa cập nhật";
    }

    return date.toLocaleTimeString(
        "vi-VN",
        {
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
            timeZone: "Asia/Ho_Chi_Minh"
        }
    );
};

const formatTimeRange = (
    start?: string,
    end?: string
) => {

    if (start && end) {
        return `${start} - ${end}`;
    }

    if (start) {
        return `Bắt đầu: ${start}`;
    }

    if (end) {
        return `Kết thúc: ${end}`;
    }

    return "Chưa cập nhật giờ học";
};

const getSubjectName = (
    courseClass?: CourseClass | null
) => {

    return (
        courseClass?.subject?.subjectName ||
        courseClass?.name ||
        courseClass?.classCode ||
        "Chưa cập nhật tên môn học"
    );
};

const examTypeLabels: Record<string, string> = {
    midterm: "Thi giữa kỳ",
    final: "Thi cuối kỳ"
};

// =====================================================
// 3. COMPONENT LỊCH HỌC VÀ LỊCH THI
// =====================================================

export default function StudentUpcomingSchedule() {

    const [classes, setClasses] =
        useState<ClassSchedule[]>([]);

    const [exams, setExams] =
        useState<ExamSchedule[]>([]);

    const [classTotal, setClassTotal] =
        useState<number | null>(null);

    const [examTotal, setExamTotal] =
        useState<number | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [classError, setClassError] =
        useState("");

    const [examError, setExamError] =
        useState("");

    const [reload, setReload] =
        useState(0);

    // =================================================
    // 4. LẤY DỮ LIỆU THẬT TỪ BACKEND
    // =================================================

    useEffect(() => {

        const controller = new AbortController();

        async function loadSchedules() {

            setLoading(true);

            setClassError("");
            setExamError("");

            setClasses([]);
            setExams([]);

            setClassTotal(null);
            setExamTotal(null);

            try {

                const results = await Promise.allSettled([

                    // API lịch học

                    api.get<ScheduleResponse<ClassSchedule>>(
                        "/students/me/schedule/classes",
                        {
                            params: {
                                limit: 5
                            },
                            signal: controller.signal
                        }
                    ),

                    // API lịch thi

                    api.get<ScheduleResponse<ExamSchedule>>(
                        "/students/me/schedule/exams",
                        {
                            params: {
                                limit: 5
                            },
                            signal: controller.signal
                        }
                    )

                ]);

                if (controller.signal.aborted) return;

                // =====================================
                // XỬ LÝ LỊCH HỌC
                // =====================================

                if (results[0].status === "fulfilled") {

                    const result =
                        results[0].value.data;

                    if (
                        result.success &&
                        Array.isArray(result.data) &&
                        typeof result.total === "number"
                    ) {

                        setClasses(result.data);

                        setClassTotal(result.total);

                    } else {

                        setClassError(
                            "Dữ liệu lịch học không hợp lệ."
                        );

                    }

                } else {

                    setClassError(
                        getError(results[0].reason)
                    );

                }

                // =====================================
                // XỬ LÝ LỊCH THI
                // =====================================

                if (results[1].status === "fulfilled") {

                    const result =
                        results[1].value.data;

                    if (
                        result.success &&
                        Array.isArray(result.data) &&
                        typeof result.total === "number"
                    ) {

                        setExams(result.data);

                        setExamTotal(result.total);

                    } else {

                        setExamError(
                            "Dữ liệu lịch thi không hợp lệ."
                        );

                    }

                } else {

                    setExamError(
                        getError(results[1].reason)
                    );

                }

            } catch (error) {

                if (!controller.signal.aborted) {

                    const message = getError(error);

                    setClassError(message);
                    setExamError(message);

                }

            } finally {

                if (!controller.signal.aborted) {

                    setLoading(false);

                }

            }

        }

        void loadSchedules();

        return () => {

            controller.abort();

        };

    }, [reload]);

    // =================================================
    // 5. GIAO DIỆN ĐANG TẢI
    // =================================================

    const renderLoading = () => (

        <div className="animate-pulse space-y-3">

            <div className="h-24 rounded-xl bg-slate-100" />

            <div className="h-24 rounded-xl bg-slate-100" />

        </div>

    );

    // =================================================
    // 6. GIAO DIỆN THÔNG BÁO LỖI
    // =================================================

    const renderError = (message: string) => (

        <div className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50 p-4">

            <TriangleAlert
                size={20}
                className="shrink-0 text-red-600"
            />

            <div>

                <p className="font-medium text-red-700">

                    Không thể tải dữ liệu

                </p>

                <p className="mt-1 text-sm text-red-600">

                    {message}

                </p>

            </div>

        </div>

    );

    // =================================================
    // 7. GIAO DIỆN KHÔNG CÓ LỊCH
    // =================================================

    const renderEmpty = (
        type: "class" | "exam"
    ) => (

        <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-6 text-center">

            <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-white">

                <CalendarCheck
                    size={32}
                    className="text-slate-400"
                />

            </div>

            <h4 className="font-semibold text-slate-700">

                {type === "class"
                    ? "Không có lịch học sắp tới"
                    : "Không có lịch thi sắp tới"}

            </h4>

            <p className="mt-2 max-w-xs text-sm text-slate-500">

                {type === "class"
                    ? "Lịch học mới sẽ được cập nhật khi có thông tin từ hệ thống."
                    : "Lịch thi mới sẽ được cập nhật khi có thông tin từ hệ thống."}

            </p>

        </div>

    );

    // =================================================
    // 8. GIAO DIỆN CHÍNH
    // =================================================

    return (

        <div className="space-y-4">

            {/* TIÊU ĐỀ */}

            <div className="flex flex-wrap items-center justify-between gap-3">

                <div>

                    <h2 className="text-xl font-semibold text-slate-800">

                        Lịch học và lịch thi

                    </h2>

                    <p className="mt-1 text-sm text-slate-500">

                        Theo dõi các lịch học và kỳ thi sắp diễn ra

                    </p>

                </div>

                <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                        setReload(value => value + 1)
                    }
                    className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-600 hover:bg-slate-50 disabled:opacity-50"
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

            <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">

                {/* ===================================== */}
                {/* LỊCH HỌC SẮP TỚI */}
                {/* ===================================== */}

                <section className="rounded-xl border border-slate-200 bg-white p-5">

                    <div className="mb-5 flex items-center gap-3">

                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50">

                            <CalendarDays
                                size={24}
                                className="text-blue-600"
                            />

                        </div>

                        <div>

                            <h3 className="text-lg font-semibold text-slate-800">

                                Lịch học sắp tới

                            </h3>

                            <p className="mt-1 text-sm text-slate-500">

                                {loading
                                    ? "Đang tải dữ liệu..."
                                    : classTotal === null
                                        ? "Chưa tải được lịch học"
                                        : `${classTotal} buổi học sắp tới`}

                            </p>

                        </div>

                    </div>

                    {loading ? (

                        renderLoading()

                    ) : classError ? (

                        renderError(classError)

                    ) : classes.length === 0 ? (

                        renderEmpty("class")

                    ) : (

                        <div className="space-y-3">

                            {classes.map(schedule => (

                                <div
                                    key={schedule._id}
                                    className="rounded-xl border border-slate-200 p-4 transition-colors hover:border-blue-200 hover:bg-blue-50/30"
                                >

                                    <div className="flex items-start justify-between gap-3">

                                        <div className="flex items-center gap-2">

                                            <BookOpen
                                                size={18}
                                                className="shrink-0 text-blue-600"
                                            />

                                            <h4 className="font-semibold text-slate-800">

                                                {getSubjectName(
                                                    schedule.courseClass
                                                )}

                                            </h4>

                                        </div>

                                        {schedule.sessionNumber != null && (

                                            <span className="shrink-0 rounded-full bg-blue-50 px-2 py-1 text-xs text-blue-600">

                                                Buổi {schedule.sessionNumber}

                                            </span>

                                        )}

                                    </div>

                                    <div className="mt-3 space-y-2 text-sm text-slate-600">

                                        <p className="flex items-center gap-2">

                                            <CalendarDays
                                                size={16}
                                                className="text-slate-400"
                                            />

                                            {formatDate(
                                                schedule.sessionDate
                                            )}

                                        </p>

                                        <p className="flex items-center gap-2">

                                            <Clock
                                                size={16}
                                                className="text-slate-400"
                                            />

                                            {formatTimeRange(
                                                schedule.startTime,
                                                schedule.endTime
                                            )}

                                        </p>

                                        <p className="flex items-center gap-2">

                                            <MapPin
                                                size={16}
                                                className="text-slate-400"
                                            />

                                            {schedule.classroom?.roomCode
                                                ? `Phòng ${schedule.classroom.roomCode}`
                                                : "Chưa cập nhật phòng học"}

                                            {schedule.classroom?.building
                                                ? ` - ${schedule.classroom.building}`
                                                : ""}

                                        </p>

                                        {schedule.courseClass?.classCode && (

                                            <p className="text-xs text-slate-400">

                                                Lớp học phần:{" "}

                                                {schedule.courseClass.classCode}

                                            </p>

                                        )}

                                    </div>

                                </div>

                            ))}

                        </div>

                    )}

                    {!loading &&
                        !classError &&
                        classTotal !== null &&
                        classTotal > classes.length && (

                        <p className="mt-4 text-xs text-slate-500">

                            Đang hiển thị {classes.length} / {classTotal} buổi học sắp tới.

                        </p>

                    )}

                </section>

                {/* ===================================== */}
                {/* LỊCH THI SẮP TỚI */}
                {/* ===================================== */}

                <section className="rounded-xl border border-slate-200 bg-white p-5">

                    <div className="mb-5 flex items-center gap-3">

                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-orange-50">

                            <ClipboardList
                                size={24}
                                className="text-orange-600"
                            />

                        </div>

                        <div>

                            <h3 className="text-lg font-semibold text-slate-800">

                                Lịch thi sắp tới

                            </h3>

                            <p className="mt-1 text-sm text-slate-500">

                                {loading
                                    ? "Đang tải dữ liệu..."
                                    : examTotal === null
                                        ? "Chưa tải được lịch thi"
                                        : `${examTotal} lịch thi sắp tới`}

                            </p>

                        </div>

                    </div>

                    {loading ? (

                        renderLoading()

                    ) : examError ? (

                        renderError(examError)

                    ) : exams.length === 0 ? (

                        renderEmpty("exam")

                    ) : (

                        <div className="space-y-3">

                            {exams.map(exam => (

                                <div
                                    key={exam._id}
                                    className="rounded-xl border border-orange-200 bg-orange-50/40 p-4"
                                >

                                    <div className="flex flex-wrap items-start justify-between gap-2">

                                        <h4 className="font-semibold text-slate-800">

                                            {getSubjectName(
                                                exam.courseClass
                                            )}

                                        </h4>

                                        {exam.examType &&
                                            examTypeLabels[exam.examType] && (

                                            <span className="rounded-full bg-orange-100 px-2 py-1 text-xs text-orange-700">

                                                {examTypeLabels[exam.examType]}

                                            </span>

                                        )}

                                    </div>

                                    <div className="mt-3 space-y-2 text-sm text-slate-600">

                                        <p className="flex items-center gap-2">

                                            <CalendarDays
                                                size={16}
                                                className="text-orange-500"
                                            />

                                            {formatDate(exam.startAt)}

                                        </p>

                                        <p className="flex items-center gap-2">

                                            <Clock
                                                size={16}
                                                className="text-orange-500"
                                            />

                                            {formatTime(exam.startAt)}

                                            {" - "}

                                            {formatTime(exam.endAt)}

                                        </p>

                                        <p className="flex items-center gap-2">

                                            <MapPin
                                                size={16}
                                                className="text-orange-500"
                                            />

                                            {exam.room
                                                ? `Phòng ${exam.room}`
                                                : "Chưa cập nhật phòng thi"}

                                        </p>

                                        {exam.location && (

                                            <p className="text-xs text-slate-500">

                                                Địa điểm: {exam.location}

                                            </p>

                                        )}

                                        {exam.note && (

                                            <p className="mt-2 rounded-lg bg-white p-2 text-xs text-slate-600">

                                                Ghi chú: {exam.note}

                                            </p>

                                        )}

                                    </div>

                                </div>

                            ))}

                        </div>

                    )}

                    {!loading &&
                        !examError &&
                        examTotal !== null &&
                        examTotal > exams.length && (

                        <p className="mt-4 text-xs text-slate-500">

                            Đang hiển thị {exams.length} / {examTotal} lịch thi sắp tới.

                        </p>

                    )}

                </section>

            </div>

        </div>

    );

}
