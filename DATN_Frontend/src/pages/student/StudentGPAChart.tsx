
import { useEffect, useState } from "react";

import {
    ChartColumn,
    GraduationCap,
    TrendingUp,
    TrendingDown,
    RefreshCw
} from "lucide-react";

import api from "../../services/api";
import type { ApiResponse } from "../../types";
import { getError } from "../../utils/error";

// =====================================================
// 1. KIỂU DỮ LIỆU TỪ BACKEND
// =====================================================

interface SemesterGPA {
    semesterId: string;
    semesterName: string | null;
    semesterGPA: number | null;
    totalCredits: number;
}

interface GPATrendResponse {
    studentId: string;
    studentCode: string;
    cumulativeGPA: number | null;
    trend: SemesterGPA[];
}

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

const isValidGPA = (
    value: number | null | undefined
): value is number => {
    return (
        typeof value === "number" &&
        Number.isFinite(value) &&
        value >= 0 &&
        value <= 4
    );
};

const formatGPA = (
    value: number | null | undefined
) => {
    return isValidGPA(value)
        ? value.toFixed(2)
        : "--";
};

// =====================================================
// 3. COMPONENT BIỂU ĐỒ GPA
// =====================================================

export default function StudentGPAChart() {

    const [data, setData] =
        useState<GPATrendResponse | null>(null);

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState("");

    const [reload, setReload] =
        useState(0);

    // =================================================
    // 4. LẤY DỮ LIỆU THẬT TỪ BACKEND
    // =================================================

    useEffect(() => {

        const controller = new AbortController();

        async function loadGPA() {

            setLoading(true);
            setError("");
            setData(null);

            try {

                // Lấy ID sinh viên đang đăng nhập

                const studentResponse =
                    await api.get<
                        ApiResponse<{ _id: string }>
                    >(
                        "/students/me",
                        {
                            signal: controller.signal
                        }
                    );

                const studentId =
                    studentResponse.data.data?._id;

                if (!studentId) {

                    throw new Error(
                        "Không tìm thấy hồ sơ sinh viên."
                    );

                }

                // Lấy GPA theo từng học kỳ

                const response =
                    await api.get<
                        ApiResponse<GPATrendResponse>
                    >(
                        `/analytics/students/${studentId}/gpa-trend`,
                        {
                            signal: controller.signal
                        }
                    );

                if (controller.signal.aborted) {
                    return;
                }

                const result = response.data.data;

                if (
                    !result ||
                    !Array.isArray(result.trend)
                ) {

                    throw new Error(
                        "Dữ liệu GPA theo học kỳ không hợp lệ."
                    );

                }

                setData(result);

            } catch (requestError) {

                if (!controller.signal.aborted) {

                    setError(
                        getError(requestError)
                    );

                }

            } finally {

                if (!controller.signal.aborted) {

                    setLoading(false);

                }

            }

        }

        void loadGPA();

        return () => {
            controller.abort();
        };

    }, [reload]);

    // =================================================
    // 5. XỬ LÝ DỮ LIỆU BIỂU ĐỒ
    // =================================================

    const trend = data?.trend ?? [];

    // Chỉ sử dụng GPA hợp lệ để tính cao nhất,
    // thấp nhất. Không chuyển null thành 0.

    const validGPAs = trend
        .map(item => item.semesterGPA)
        .filter(isValidGPA);

    const highestGPA =
        validGPAs.length > 0
            ? Math.max(...validGPAs)
            : null;

    const lowestGPA =
        validGPAs.length > 0
            ? Math.min(...validGPAs)
            : null;

    // =================================================
    // 6. CẤU HÌNH BIỂU ĐỒ SVG
    // =================================================

    const chartWidth = Math.max(
        600,
        trend.length * 150 + 100
    );

    const chartHeight = 320;

    const paddingLeft = 55;
    const paddingRight = 30;
    const paddingTop = 35;
    const paddingBottom = 70;

    const plotWidth =
        chartWidth -
        paddingLeft -
        paddingRight;

    const plotHeight =
        chartHeight -
        paddingTop -
        paddingBottom;

    const baseline =
        paddingTop + plotHeight;

    const columnWidth =
        plotWidth / Math.max(trend.length, 1);

    const barWidth =
        Math.min(70, columnWidth * 0.48);

    const getY = (value: number) => {
        return (
            paddingTop +
            plotHeight -
            (value / 4) * plotHeight
        );
    };

    // =================================================
    // 7. THỐNG KÊ GPA
    // =================================================

    const statistics = [

        {
            label: "GPA tích lũy",

            value: formatGPA(
                data?.cumulativeGPA
            ),

            icon: GraduationCap,

            color: "text-blue-600",

            background: "bg-blue-50"
        },

        {
            label: "GPA học kỳ cao nhất",

            value: formatGPA(highestGPA),

            icon: TrendingUp,

            color: "text-green-600",

            background: "bg-green-50"
        },

        {
            label: "GPA học kỳ thấp nhất",

            value: formatGPA(lowestGPA),

            icon: TrendingDown,

            color: "text-orange-600",

            background: "bg-orange-50"
        }

    ];

    // =================================================
    // 8. GIAO DIỆN
    // =================================================

    return (

        <section className="rounded-xl border border-slate-200 bg-white p-6">

            {/* TIÊU ĐỀ */}

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">

                <div className="flex items-center gap-3">

                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50">

                        <ChartColumn
                            size={25}
                            className="text-blue-600"
                        />

                    </div>

                    <div>

                        <h3 className="text-lg font-semibold text-slate-800">

                            Kết quả học tập theo học kỳ

                        </h3>

                        <p className="mt-1 text-sm text-slate-500">

                            Theo dõi GPA hệ 4 qua các học kỳ

                        </p>

                    </div>

                </div>

                <button
                    type="button"
                    disabled={loading}
                    onClick={() =>
                        setReload(value => value + 1)
                    }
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

            {/* TRẠNG THÁI ĐANG TẢI */}

            {loading ? (

                <div className="space-y-4">

                    <div className="h-64 animate-pulse rounded-xl bg-slate-100" />

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">

                        {[1, 2, 3].map(item => (

                            <div
                                key={item}
                                className="h-24 animate-pulse rounded-xl bg-slate-100"
                            />

                        ))}

                    </div>

                </div>

            ) : error ? (

                /* LỖI API */

                <div className="rounded-xl border border-red-200 bg-red-50 p-5">

                    <p className="font-medium text-red-700">

                        Không thể tải biểu đồ GPA

                    </p>

                    <p className="mt-2 text-sm text-red-600">

                        {error}

                    </p>

                </div>

            ) : trend.length === 0 ? (

                /* CHƯA CÓ KẾT QUẢ HỌC TẬP */

                <div className="flex flex-col items-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center">

                    <ChartColumn
                        size={45}
                        className="mb-4 text-slate-400"
                    />

                    <h4 className="font-medium text-slate-700">

                        Chưa có dữ liệu GPA theo học kỳ

                    </h4>

                    <p className="mt-2 text-sm text-slate-500">

                        Biểu đồ sẽ được hiển thị khi có kết quả học tập đã xác nhận.

                    </p>

                </div>

            ) : (

                <>

                    {/* BIỂU ĐỒ GPA */}

                    {validGPAs.length === 0 && (

                        <div className="mb-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">

                            Các học kỳ hiện có chưa đủ dữ liệu để tính GPA.

                        </div>

                    )}

                    <div className="w-full overflow-x-auto">

                        <svg
                            viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                            className="mx-auto block"
                            style={{
                                width: "100%",
                                height: "300px",
                                minWidth: chartWidth
                            }}
                            role="img"
                            aria-label="Biểu đồ GPA theo từng học kỳ"
                        >

                            {/* ĐƯỜNG LƯỚI VÀ TRỤC GPA */}

                            {[0, 1, 2, 3, 4].map(value => (

                                <g key={value}>

                                    <line
                                        x1={paddingLeft}
                                        x2={
                                            chartWidth -
                                            paddingRight
                                        }
                                        y1={getY(value)}
                                        y2={getY(value)}
                                        stroke="#E2E8F0"
                                        strokeDasharray="5 5"
                                    />

                                    <text
                                        x={paddingLeft - 15}
                                        y={getY(value) + 4}
                                        textAnchor="end"
                                        fontSize="12"
                                        fill="#64748B"
                                    >

                                        {value.toFixed(1)}

                                    </text>

                                </g>

                            ))}

                            {/* TRỤC NGANG */}

                            <line
                                x1={paddingLeft}
                                x2={
                                    chartWidth -
                                    paddingRight
                                }
                                y1={baseline}
                                y2={baseline}
                                stroke="#CBD5E1"
                            />

                            {/* DỮ LIỆU TỪ BACKEND */}

                            {trend.map((item, index) => {

                                const centerX =
                                    paddingLeft +
                                    index * columnWidth +
                                    columnWidth / 2;

                                const gpa =
                                    item.semesterGPA;

                                const valid =
                                    isValidGPA(gpa);

                                const y = valid
                                    ? getY(gpa)
                                    : baseline;

                                const height =
                                    valid
                                        ? baseline - y
                                        : 0;

                                const semesterName =
                                    item.semesterName ||
                                    "Chưa rõ tên học kỳ";

                                return (

                                    <g key={item.semesterId}>

                                        <title>
                                            {`${semesterName}: GPA ${formatGPA(gpa)} — ${item.totalCredits} tín chỉ tính GPA`}
                                        </title>

                                        {/* CỘT GPA */}

                                        {valid && gpa > 0 && (

                                            <rect
                                                x={
                                                    centerX -
                                                    barWidth / 2
                                                }
                                                y={y}
                                                width={barWidth}
                                                height={height}
                                                rx="7"
                                                fill="#2563EB"
                                            />

                                        )}

                                        {/* GPA BẰNG 0 LÀ DỮ LIỆU HỢP LỆ */}

                                        {valid && gpa === 0 && (

                                            <circle
                                                cx={centerX}
                                                cy={baseline}
                                                r="4"
                                                fill="#2563EB"
                                            />

                                        )}

                                        {/* GIÁ TRỊ GPA */}

                                        <text
                                            x={centerX}
                                            y={
                                                valid
                                                    ? y - 12
                                                    : baseline - 15
                                            }
                                            textAnchor="middle"
                                            fontSize="16"
                                            fontWeight="600"
                                            fill={
                                                valid
                                                    ? "#2563EB"
                                                    : "#94A3B8"
                                            }
                                        >

                                            {formatGPA(gpa)}

                                        </text>

                                        {/* TÊN HỌC KỲ */}

                                        <text
                                            x={centerX}
                                            y={baseline + 24}
                                            textAnchor="middle"
                                            fontSize="12"
                                            fill="#475569"
                                        >

                                            {semesterName.length > 20
                                                ? semesterName.slice(0, 19) + "…"
                                                : semesterName}

                                        </text>

                                        {/* TÍN CHỈ TÍNH GPA */}

                                        <text
                                            x={centerX}
                                            y={baseline + 44}
                                            textAnchor="middle"
                                            fontSize="11"
                                            fill="#94A3B8"
                                        >

                                            {item.totalCredits} tín chỉ

                                        </text>

                                    </g>

                                );

                            })}

                        </svg>

                    </div>

                    {/* CHÚ THÍCH */}

                    <div className="mb-6 flex items-center justify-center gap-2">

                        <div className="h-3 w-3 rounded bg-blue-600" />

                        <span className="text-sm text-slate-500">

                            GPA học kỳ (hệ 4)

                        </span>

                    </div>

                    {/* THỐNG KÊ GPA */}

                    <div className="grid grid-cols-1 gap-4 border-t border-slate-200 pt-6 sm:grid-cols-3">

                        {statistics.map(item => {

                            const Icon = item.icon;

                            return (

                                <div
                                    key={item.label}
                                    className="flex items-center gap-3 rounded-xl border border-slate-200 p-4"
                                >

                                    <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ${item.background}`}>

                                        <Icon
                                            size={21}
                                            className={item.color}
                                        />

                                    </div>

                                    <div>

                                        <p className="text-xs text-slate-500">

                                            {item.label}

                                        </p>

                                        <p className={`mt-1 text-2xl font-bold ${item.color}`}>

                                            {item.value}

                                        </p>

                                    </div>

                                </div>

                            );

                        })}

                    </div>

                    {/* BẢNG DỮ LIỆU CHI TIẾT */}

                    <div className="mt-6 overflow-x-auto">

                        <table className="w-full text-left text-sm">

                            <thead>

                                <tr className="border-b border-slate-200 bg-slate-50 text-slate-600">

                                    <th className="p-3">

                                        Học kỳ

                                    </th>

                                    <th className="p-3">

                                        Tín chỉ tính GPA

                                    </th>

                                    <th className="p-3">

                                        GPA hệ 4

                                    </th>

                                </tr>

                            </thead>

                            <tbody>

                                {trend.map(item => (

                                    <tr
                                        key={item.semesterId}
                                        className="border-b border-slate-100"
                                    >

                                        <td className="p-3 text-slate-700">

                                            {item.semesterName ||
                                                "Chưa rõ tên học kỳ"}

                                        </td>

                                        <td className="p-3 text-slate-600">

                                            {item.totalCredits}

                                        </td>

                                        <td className="p-3 font-semibold text-blue-600">

                                            {formatGPA(
                                                item.semesterGPA
                                            )}

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                    <p className="mt-4 text-xs text-slate-400">

                        Dữ liệu được tổng hợp từ kết quả học tập đã xác nhận trong hệ thống.

                    </p>

                </>

            )}

        </section>

    );

}
