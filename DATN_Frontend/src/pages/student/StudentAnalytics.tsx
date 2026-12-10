
import { useEffect, useState } from "react";
import StudentImprovementPlan from "./StudentImprovementPlan";
import {
    Activity,
    AlertTriangle,
    BookOpen,
    Calculator,
    CheckCircle2,
    ChevronDown,
    CircleHelp,
    Clock3,
    GraduationCap,
    RefreshCw,
    ShieldCheck,
    Target,
    TrendingUp,
    XCircle
} from "lucide-react";

import api from "../../services/api";

import type { ApiResponse } from "../../types";
import type { AxiosError } from "axios";

import "./StudentAnalytics.css";

// =====================================================
// 1. KHAI BÁO KIỂU DỮ LIỆU
// =====================================================

interface StudentProfile {
    _id: string;
    studentCode?: string;
    fullName?: string;
}

interface GPATrendItem {
    semesterId: string;
    semesterName: string | null;
    semesterGPA: number | null;
    totalCredits: number;
}

interface GPATrend {
    studentId: string;
    studentCode: string;
    cumulativeGPA: number | null;
    trend: GPATrendItem[];
}

interface SubjectItem {
    subjectId: string;
    subjectCode: string | null;
    subjectName: string | null;
    credits: number;
    gradePoint4: number | null;
    isPassed: boolean | null;
    attemptNumber: number;
}

interface SubjectAnalysis {
    studentId: string;
    totalSubjects: number;
    passedSubjects: number;
    failedSubjects: number;
    subjects: SubjectItem[];
}

interface AcademicRisk {
    studentId: string;
    currentGPA: number | null;
    failedSubjects: number;
    riskLevel: "low" | "medium" | "high";
    hasRisk: boolean;
    reasons: string[];
}

interface CreditWarning {
    studentId: string;
    earnedCredits: number;
    totalCreditsRequired: number;
    remainingCredits: number;
    expectedCredits: number | null;
    missingCredits: number | null;
    hasWarning: boolean;
    assessmentStatus: string;
    completedSemesterCount?: number;
    note?: string;
}

interface AcademicAlert {
    _id: string;
    student: string;
    semester?: string | null;
    courseClass?: string | null;
    type: string;
    severity: "low" | "medium" | "high";
    title: string;
    message: string;
    status: "active" | "resolved" | "dismissed";
    detectedAt: string;
    resolvedAt?: string | null;
}

interface AlertResponse {
    studentId: string;
    total: number;
    alerts: AcademicAlert[];
}

interface GPAForecast {
    currentGPA: number | null;
    currentGPACredits: number;
    targetGPA: number;
    futureCredits: number;
    requiredAverageGPA: number;
    maximumPossibleGPA: number;
    achievable: boolean;
    assumptions: string[];
}

interface ImprovementStrength {
    type: string;
    title: string;
    description: string;
}

interface ImprovementConcern {
    type: string;
    severity: "low" | "medium" | "high";
    title: string;
    description: string;
}

interface ImprovementAction {
    type: string;
    priority: "low" | "medium" | "high";
    title: string;
    description: string;
    relatedCount?: number;

    subjects?: {
        subjectId: string;
        subjectCode: string | null;
        subjectName: string | null;
        credits: number;
        gradePoint4: number | null;
    }[];
}

interface ImprovementPlan {
    studentId: string;

    currentGPA: number | null;

    targetGPA: number;

    improvementAmount: number | null;

    goalType:
        | "initial"
        | "improve"
        | "maintain"
        | "minimum";

    remainingCredits: number;

    forecast: GPAForecast | null;

    academicSummary: {
        totalSubjects: number;
        passedSubjects: number;
        failedSubjects: number;
        passedRate: number | null;
        earnedCredits: number;
        totalCreditsRequired: number;
        remainingCredits: number;
        activeAlerts: number;
        highSeverityAlerts: number;
        attendanceAlerts: number;
        examAlerts: number;
    };

    strengths: ImprovementStrength[];

    concerns: ImprovementConcern[];

    weakCourses: SubjectItem[];

    actionPlan: ImprovementAction[];

    recommendations: string[];

    generatedAt: string;
}

interface AnalyticsData {
    gpa: GPATrend | null;
    subjects: SubjectAnalysis | null;
    risk: AcademicRisk | null;
    credits: CreditWarning | null;
    alerts: AlertResponse | null;
}

type AlertStatusFilter =
    | "all"
    | "active"
    | "resolved"
    | "dismissed";

type SubjectStatusFilter =
    | "all"
    | "passed"
    | "failed";

// =====================================================
// 2. CẤU HÌNH
// =====================================================

const ANALYTICS_URL = "/analytics/students";

const initialData: AnalyticsData = {
    gpa: null,
    subjects: null,
    risk: null,
    credits: null,
    alerts: null
};

const severityLabels: Record<string, string> = {
    low: "Thấp",
    medium: "Trung bình",
    high: "Cao"
};

const alertStatusLabels: Record<string, string> = {
    active: "Đang hiệu lực",
    resolved: "Đã giải quyết",
    dismissed: "Đã bỏ qua"
};

const alertTypeLabels: Record<string, string> = {
    low_gpa: "GPA thấp",
    failed_subject: "Học phần chưa đạt",
    insufficient_credits: "Thiếu tín chỉ",
    academic_risk: "Rủi ro học vụ",
    attendance_warning: "Cảnh báo chuyên cần",
    exam_ineligible: "Không đủ điều kiện thi"
};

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
        (
            error instanceof Error
                ? error.message
                : fallback
        )
    );

};

const formatNumber = (
    value: number | null | undefined,
    digits = 0
): string => {

    if (
        value == null ||
        !Number.isFinite(value)
    ) {
        return "—";
    }

    return value.toFixed(digits);

};

const formatDate = (
    value: string | null | undefined
): string => {

    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return "—";
    }

    return date.toLocaleDateString("vi-VN", {
        timeZone: "Asia/Ho_Chi_Minh"
    });

};

const getApiData = async <T,>(
    url: string,
    params?: Record<string, string | number>
): Promise<T> => {

    const response = await api.get<ApiResponse<T>>(
        url,
        { params }
    );

    if (
        !response.data.success ||
        response.data.data == null
    ) {

        throw new Error(
            response.data.message ||
            "Dữ liệu API không hợp lệ."
        );

    }

    return response.data.data;

};

// =====================================================
// 4. COMPONENT DỮ LIỆU RỖNG
// =====================================================

function EmptyState({
    message
}: {
    message: string;
}) {

    return (

        <div className="sa-empty">

            <CircleHelp size={32} />

            <p>{message}</p>

        </div>

    );

}

// =====================================================
// 5. COMPONENT BIỂU ĐỒ GPA
// =====================================================

function GPAChart({
    trend
}: {
    trend: GPATrendItem[];
}) {

    const validItems = trend.filter(
        item =>
            item.semesterGPA != null &&
            Number.isFinite(item.semesterGPA)
    );

    if (validItems.length === 0) {

        return (
            <EmptyState
                message="Chưa có dữ liệu GPA theo học kỳ."
            />
        );

    }

    const chartWidth = Math.max(
        600,
        validItems.length * 125 + 85
    );

    const chartHeight = 280;

    const top = 28;

    const bottom = 210;

    const plotHeight = bottom - top;

    const plotWidth = chartWidth - 80;

    const slotWidth =
        plotWidth / validItems.length;

    const barWidth = Math.min(
        65,
        slotWidth * 0.5
    );

    return (

        <div className="sa-chart-scroll">

            <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                style={{
                    minWidth: chartWidth
                }}
                className="sa-gpa-chart"
                role="img"
                aria-label="Biểu đồ GPA theo học kỳ"
            >

                {/* TRỤC GPA */}

                {[0, 1, 2, 3, 4].map(value => {

                    const y =
                        bottom -
                        (value / 4) * plotHeight;

                    return (

                        <g key={value}>

                            <line
                                x1={42}
                                y1={y}
                                x2={chartWidth - 25}
                                y2={y}
                                stroke="#e2e8f0"
                                strokeDasharray="5 5"
                            />

                            <text
                                x={30}
                                y={y + 4}
                                textAnchor="end"
                                fill="#64748b"
                                fontSize="11"
                            >
                                {value.toFixed(1)}
                            </text>

                        </g>

                    );

                })}

                {/* CỘT GPA */}

                {validItems.map((item, index) => {

                    const gpa =
                        item.semesterGPA ?? 0;

                    const height =
                        Math.max(
                            0,
                            Math.min(gpa, 4)
                        ) / 4 * plotHeight;

                    const centerX =
                        50 +
                        slotWidth * index +
                        slotWidth / 2;

                    const y = bottom - height;

                    return (

                        <g key={item.semesterId}>

                            <rect
                                x={centerX - barWidth / 2}
                                y={y}
                                width={barWidth}
                                height={height}
                                rx={7}
                                fill="#2563eb"
                            >

                                <title>
                                    {item.semesterName ||
                                        "Học kỳ chưa xác định"}
                                    {" - GPA: "}
                                    {gpa.toFixed(2)}
                                </title>

                            </rect>

                            <text
                                x={centerX}
                                y={Math.max(15, y - 10)}
                                textAnchor="middle"
                                fill="#2563eb"
                                fontSize="13"
                                fontWeight="600"
                            >
                                {gpa.toFixed(2)}
                            </text>

                            <text
                                x={centerX}
                                y={bottom + 23}
                                textAnchor="middle"
                                fill="#475569"
                                fontSize="11"
                            >
                                {
                                    item.semesterName ||
                                    `Học kỳ ${index + 1}`
                                }
                            </text>

                            <text
                                x={centerX}
                                y={bottom + 43}
                                textAnchor="middle"
                                fill="#94a3b8"
                                fontSize="10"
                            >
                                {item.totalCredits} tín chỉ GPA
                            </text>

                        </g>

                    );

                })}

            </svg>

        </div>

    );

}

// =====================================================
// 6. BIỂU ĐỒ PHÂN BỐ HỌC PHẦN
// =====================================================

function SubjectDistribution({
    data
}: {
    data: SubjectAnalysis;
}) {

    const total = data.totalSubjects;

    const passed = data.passedSubjects;

    const failed = data.failedSubjects;

    const other = Math.max(
        0,
        total - passed - failed
    );

    if (total <= 0) {

        return (
            <EmptyState
                message="Chưa có kết quả học phần."
            />
        );

    }

    const passedPercent =
        passed / total * 100;

    const failedPercent =
        failed / total * 100;

    const radius = 65;

    const circumference =
        2 * Math.PI * radius;

    const passedLength =
        circumference * passed / total;

    const failedLength =
        circumference * failed / total;

    return (

        <div className="sa-distribution">

            <svg
                viewBox="0 0 200 200"
                className="sa-donut"
                role="img"
                aria-label="Biểu đồ tỷ lệ học phần đạt"
            >

                {/* PHẦN CHƯA XÁC ĐỊNH */}

                <circle
                    cx={100}
                    cy={100}
                    r={radius}
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth={22}
                />

                {/* PHẦN ĐẠT */}

                <circle
                    cx={100}
                    cy={100}
                    r={radius}
                    fill="none"
                    stroke="#16a34a"
                    strokeWidth={22}
                    strokeDasharray={
                        `${passedLength} ${circumference - passedLength}`
                    }
                    transform="rotate(-90 100 100)"
                />

                {/* PHẦN CHƯA ĐẠT */}

                <circle
                    cx={100}
                    cy={100}
                    r={radius}
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth={22}
                    strokeDasharray={
                        `${failedLength} ${circumference - failedLength}`
                    }
                    strokeDashoffset={-passedLength}
                    transform="rotate(-90 100 100)"
                />

                <text
                    x={100}
                    y={98}
                    textAnchor="middle"
                    fontSize={27}
                    fontWeight={700}
                    fill="#17395c"
                >
                    {passedPercent.toFixed(0)}%
                </text>

                <text
                    x={100}
                    y={119}
                    textAnchor="middle"
                    fontSize={12}
                    fill="#64748b"
                >
                    Tỷ lệ đạt
                </text>

            </svg>

            <div className="sa-chart-legend">

                <div>

                    <span className="sa-dot green" />

                    <span>Đã đạt</span>

                    <strong>
                        {passed}
                    </strong>

                    <small>
                        {passedPercent.toFixed(1)}%
                    </small>

                </div>

                <div>

                    <span className="sa-dot red" />

                    <span>Chưa đạt</span>

                    <strong>
                        {failed}
                    </strong>

                    <small>
                        {failedPercent.toFixed(1)}%
                    </small>

                </div>

                {other > 0 && (

                    <div>

                        <span className="sa-dot gray" />

                        <span>Chưa xác định</span>

                        <strong>
                            {other}
                        </strong>

                    </div>

                )}

            </div>

        </div>

    );

}

// =====================================================
// 7. COMPONENT CHÍNH
// =====================================================

export default function StudentAnalytics() {

    // Thông tin sinh viên

    const [studentId, setStudentId] =
        useState<string | null>(null);

    const [data, setData] =
        useState<AnalyticsData>(initialData);

    // Trạng thái tải dữ liệu

    const [loading, setLoading] =
        useState(true);

    const [error, setError] =
        useState("");

    const [sectionErrors, setSectionErrors] =
        useState<string[]>([]);

    const [updatedAt, setUpdatedAt] =
        useState<string | null>(null);

    const [reloadKey, setReloadKey] =
        useState(0);

    // Bộ lọc cảnh báo

    const [alertFilter, setAlertFilter] =
        useState<AlertStatusFilter>("all");

    const [severityFilter, setSeverityFilter] =
        useState("all");

    // Bộ lọc học phần

    const [subjectFilter, setSubjectFilter] =
        useState<SubjectStatusFilter>("all");

    const [subjectSearch, setSubjectSearch] =
        useState("");

    // Dự báo GPA

    const [targetGPA, setTargetGPA] =
        useState("");

    const [futureCredits, setFutureCredits] =
        useState("15");

    const [forecast, setForecast] =
        useState<GPAForecast | null>(null);

    const [forecastLoading, setForecastLoading] =
        useState(false);

    const [forecastError, setForecastError] =
        useState("");

    // Kế hoạch cải thiện

    const [improvement, setImprovement] =
        useState<ImprovementPlan | null>(null);

    const [improvementLoading, setImprovementLoading] =
        useState(false);

    const [improvementError, setImprovementError] =
        useState("");

    // =================================================
    // 8. LẤY DỮ LIỆU ANALYTICS
    // =================================================

    useEffect(() => {

        let cancelled = false;

        const loadAnalytics = async () => {

            setLoading(true);

            setError("");

            setSectionErrors([]);

            setForecast(null);

            setImprovement(null);

            setForecastError("");

            setImprovementError("");

            try {

                // Lấy Student Profile ID thực tế
                // Không dùng User ID từ tài khoản

                const profile =
                    await getApiData<StudentProfile>(
                        "/students/me"
                    );

                if (cancelled) return;

                const id = profile._id;

                if (!id) {

                    throw new Error(
                        "Không tìm thấy mã hồ sơ sinh viên."
                    );

                }

                setStudentId(id);

                const baseUrl =
                    `${ANALYTICS_URL}/${id}`;

                // Gọi song song các API phân tích

                const results =
                    await Promise.allSettled([

                        getApiData<GPATrend>(
                            `${baseUrl}/gpa-trend`
                        ),

                        getApiData<SubjectAnalysis>(
                            `${baseUrl}/subjects`
                        ),

                        getApiData<AcademicRisk>(
                            `${baseUrl}/risk`
                        ),

                        getApiData<CreditWarning>(
                            `${baseUrl}/credit-warning`
                        ),

                        getApiData<AlertResponse>(
                            `${baseUrl}/alerts`
                        )

                    ] as const);

                if (cancelled) return;

                const [
                    gpaResult,
                    subjectResult,
                    riskResult,
                    creditResult,
                    alertResult
                ] = results;

                const errors: string[] = [];

                const labels = [

                    "Xu hướng GPA",

                    "Phân tích học phần",

                    "Đánh giá nguy cơ",

                    "Tiến độ tín chỉ",

                    "Cảnh báo học vụ"

                ];

                results.forEach((result, index) => {

                    if (result.status === "rejected") {

                        errors.push(

                            `${labels[index]}: ` +

                            getErrorMessage(
                                result.reason,
                                "Không tải được dữ liệu."
                            )

                        );

                    }

                });

                setData({

                    gpa:
                        gpaResult.status === "fulfilled"
                            ? gpaResult.value
                            : null,

                    subjects:
                        subjectResult.status === "fulfilled"
                            ? subjectResult.value
                            : null,

                    risk:
                        riskResult.status === "fulfilled"
                            ? riskResult.value
                            : null,

                    credits:
                        creditResult.status === "fulfilled"
                            ? creditResult.value
                            : null,

                    alerts:
                        alertResult.status === "fulfilled"
                            ? alertResult.value
                            : null

                });

                setSectionErrors(errors);
// Gợi ý mục tiêu GPA cao hơn GPA hiện tại 0.2

const currentGPA =

    gpaResult.status === "fulfilled"

        ? gpaResult.value.cumulativeGPA

        : riskResult.status === "fulfilled"

            ? riskResult.value.currentGPA

            : null;

setTargetGPA(previous => {

    // Giữ nguyên mục tiêu do sinh viên đã nhập

    if (previous.trim() !== "") {

        return previous;

    }

    // Chưa có dữ liệu GPA

    if (currentGPA === null) {

        return "3.00";

    }

    // Gợi ý mục tiêu cải thiện

    return Math.min(
        4,
        currentGPA + 0.2
    ).toFixed(2);

});
                if (errors.length < results.length) {

                    setUpdatedAt(
                        new Date().toISOString()
                    );

                }

            } catch (requestError) {

                if (cancelled) return;

                setStudentId(null);

                setData(initialData);

                setUpdatedAt(null);

                setError(

                    getErrorMessage(

                        requestError,

                        "Không thể tải dữ liệu phân tích học tập."

                    )

                );

            } finally {

                if (!cancelled) {

                    setLoading(false);

                }

            }

        };

        void loadAnalytics();

        return () => {

            cancelled = true;

        };

    }, [reloadKey]);

    // =================================================
    // 9. TÍNH TOÁN DỮ LIỆU HIỂN THỊ
    // =================================================

    const cumulativeGPA =
        data.gpa?.cumulativeGPA ??
        data.risk?.currentGPA ??
        null;

    const totalSubjects =
        data.subjects?.totalSubjects ?? null;

    const passedSubjects =
        data.subjects?.passedSubjects ?? null;

    const failedSubjects =
        data.subjects?.failedSubjects ?? null;

    const passedRate =
        totalSubjects != null &&
        totalSubjects > 0 &&
        passedSubjects != null

            ? passedSubjects / totalSubjects * 100

            : null;

    const creditProgress =
        data.credits &&
        data.credits.totalCreditsRequired > 0

            ? data.credits.earnedCredits /
              data.credits.totalCreditsRequired * 100

            : null;

    const activeAlerts =
        data.alerts?.alerts.filter(

            alert => alert.status === "active"

        ) ?? [];

    const activeAlertCount =
        data.alerts
            ? activeAlerts.length
            : null;

    const resolvedAlertCount =
        data.alerts?.alerts.filter(

            alert => alert.status === "resolved"

        ).length ?? null;

    // =================================================
    // 10. LỌC CẢNH BÁO
    // =================================================

    const filteredAlerts =
        data.alerts?.alerts.filter(alert => {

            const matchesStatus =
                alertFilter === "all" ||
                alert.status === alertFilter;

            const matchesSeverity =
                severityFilter === "all" ||
                alert.severity === severityFilter;

            return (
                matchesStatus &&
                matchesSeverity
            );

        }) ?? [];

    // =================================================
    // 11. LỌC DANH SÁCH HỌC PHẦN
    // =================================================

    const searchValue =
        subjectSearch.trim().toLowerCase();

    const filteredSubjects =
        data.subjects?.subjects.filter(subject => {

            const matchesStatus =

                subjectFilter === "all" ||

                (
                    subjectFilter === "passed" &&
                    subject.isPassed === true
                ) ||

                (
                    subjectFilter === "failed" &&
                    subject.isPassed === false
                );

            const matchesSearch =

                !searchValue ||

                (
                    subject.subjectName || ""
                ).toLowerCase().includes(searchValue) ||

                (
                    subject.subjectCode || ""
                ).toLowerCase().includes(searchValue);

            return (
                matchesStatus &&
                matchesSearch
            );

        }) ?? [];

    // =================================================
    // 12. DỰ BÁO GPA
    // =================================================

    const handleForecast = async () => {

        if (
            !studentId ||
            forecastLoading ||
            loading
        ) {
            return;
        }

        const target = Number(targetGPA);

        const credits = Number(futureCredits);

        if (

            targetGPA.trim() === "" ||

            !Number.isFinite(target) ||

            target < 0 ||

            target > 4

        ) {

            setForecastError(
                "GPA mục tiêu phải nằm trong khoảng 0 đến 4."
            );

            return;

        }

        if (

            futureCredits.trim() === "" ||

            !Number.isInteger(credits) ||

            credits <= 0

        ) {

            setForecastError(
                "Số tín chỉ dự kiến phải là số nguyên dương."
            );

            return;

        }

        setForecastLoading(true);

        setForecastError("");

        setForecast(null);

        try {

            const response =
                await api.post<ApiResponse<GPAForecast>>(

                    `${ANALYTICS_URL}/${studentId}/gpa-forecast`,

                    {

                        targetGPA: target,

                        futureCredits: credits

                    }

                );

            if (
                !response.data.success ||
                !response.data.data
            ) {

                throw new Error(
                    "Không nhận được kết quả dự báo GPA."
                );

            }

            setForecast(response.data.data);

        } catch (requestError) {

            setForecastError(

                getErrorMessage(

                    requestError,

                    "Không thể dự báo GPA."

                )

            );

        } finally {

            setForecastLoading(false);

        }

    };

    // =================================================
    // 13. ĐỀ XUẤT CẢI THIỆN GPA
    // =================================================

    const handleImprovement = async () => {

        if (
            !studentId ||
            improvementLoading ||
            loading
        ) {
            return;
        }

        const target = Number(targetGPA);

        if (

            targetGPA.trim() === "" ||

            !Number.isFinite(target) ||

            target < 0 ||

            target > 4

        ) {

            setImprovementError(
                "Vui lòng nhập GPA mục tiêu từ 0 đến 4."
            );

            return;

        }

        setImprovementLoading(true);

        setImprovementError("");

        setImprovement(null);

        try {

            const result =
                await getApiData<ImprovementPlan>(

                    `${ANALYTICS_URL}/${studentId}/improvement-plan`,

                    {
                        targetGPA: target
                    }

                );

            setImprovement(result);

        } catch (requestError) {

            setImprovementError(

                getErrorMessage(

                    requestError,

                    "Không thể lấy kế hoạch cải thiện."

                )

            );

        } finally {

            setImprovementLoading(false);

        }

    };

    // =================================================
    // 14. GIAO DIỆN LOADING
    // =================================================

    if (loading) {

        return (

            <div className="student-analytics">

                <div className="sa-loading">

                    <RefreshCw
                        size={34}
                        className="sa-spin"
                    />

                    <h3>
                        Đang phân tích dữ liệu học tập
                    </h3>

                    <p>
                        Hệ thống đang truy xuất kết quả
                        học tập của bạn...
                    </p>

                </div>

            </div>

        );

    }

    // =================================================
    // 15. GIAO DIỆN LỖI
    // =================================================

    if (error) {

        return (

            <div className="student-analytics">

                <div className="sa-error-state">

                    <AlertTriangle size={36} />

                    <h3>
                        Không thể tải dữ liệu
                    </h3>

                    <p>{error}</p>

                    <button
                        type="button"
                        className="sa-primary-button"
                        onClick={() =>
                            setReloadKey(value => value + 1)
                        }
                    >

                        <RefreshCw size={17} />

                        Thử lại

                    </button>

                </div>

            </div>

        );

    }

    // =================================================
    // 16. GIAO DIỆN CHÍNH
    // =================================================

    return (

        <div className="student-analytics">

            {/* ===================================== */}
            {/* HEADER */}
            {/* ===================================== */}

            <div className="sa-page-header">

                <div>

                    <h2>
                        Phân tích học tập
                    </h2>

                    <p>
                        Theo dõi kết quả học tập,
                        đánh giá nguy cơ và định hướng
                        cải thiện thành tích.
                    </p>

                    {updatedAt && (

                        <small className="sa-updated">

                            <Clock3 size={13} />

                            Cập nhật:{" "}

                            {new Date(updatedAt)
                                .toLocaleString("vi-VN", {
                                    timeZone:
                                        "Asia/Ho_Chi_Minh"
                                })}

                        </small>

                    )}

                </div>

                <button
                    type="button"
                    className="sa-refresh-button"
                    disabled={
                        loading ||
                        forecastLoading ||
                        improvementLoading
                    }
                    onClick={() =>
                        setReloadKey(value => value + 1)
                    }
                >

                    <RefreshCw size={17} />

                    Làm mới

                </button>

            </div>

            {/* LỖI TỪNG API */}

            {sectionErrors.length > 0 && (

                <div
                    className="sa-warning-box"
                    role="alert"
                >

                    <AlertTriangle size={20} />

                    <div>

                        <strong>
                            Một số dữ liệu chưa tải được
                        </strong>

                        {sectionErrors.map(message => (

                            <p key={message}>
                                {message}
                            </p>

                        ))}

                    </div>

                </div>

            )}

            {/* ===================================== */}
            {/* THỐNG KÊ TỔNG QUAN */}
            {/* ===================================== */}

            <div className="sa-stat-grid">

                <div className="sa-stat-card">

                    <div className="sa-stat-icon blue">

                        <GraduationCap size={24} />

                    </div>

                    <p>GPA tích lũy</p>

                    <strong className="sa-blue">

                        {formatNumber(cumulativeGPA, 2)}

                    </strong>

                    <small>
                        Điểm trung bình hệ 4
                    </small>

                </div>

                <div className="sa-stat-card">

                    <div className="sa-stat-icon green">

                        <CheckCircle2 size={24} />

                    </div>

                    <p>Tỷ lệ học phần đạt</p>

                    <strong className="sa-green">

                        {passedRate == null

                            ? "—"

                            : `${passedRate.toFixed(1)}%`}

                    </strong>

                    <small>

                        {formatNumber(passedSubjects)}

                        {" / "}

                        {formatNumber(totalSubjects)}

                        {" học phần"}

                    </small>

                </div>

                <div className="sa-stat-card">

                    <div className="sa-stat-icon purple">

                        <BookOpen size={24} />

                    </div>

                    <p>Tín chỉ còn thiếu</p>

                    <strong className="sa-purple">

                        {formatNumber(
                            data.credits?.remainingCredits
                        )}

                    </strong>

                    <small>
                        Theo chương trình đào tạo
                    </small>

                </div>

                <div className="sa-stat-card">

                    <div className="sa-stat-icon orange">

                        <AlertTriangle size={24} />

                    </div>

                    <p>Cảnh báo học vụ</p>

                    <strong className="sa-orange">

                        {formatNumber(activeAlertCount)}

                    </strong>

                    <small>
                        Cảnh báo đang hiệu lực
                    </small>

                </div>

            </div>

            {/* ===================================== */}
            {/* BIỂU ĐỒ GPA */}
            {/* ===================================== */}

            <section className="sa-card">

                <div className="sa-card-header">

                    <div className="sa-section-icon blue">

                        <TrendingUp size={23} />

                    </div>

                    <div>

                        <h3>
                            Xu hướng GPA theo học kỳ
                        </h3>

                        <p>
                            Kết quả học tập theo thang điểm 4
                        </p>

                    </div>

                </div>

                {data.gpa ? (

                    <GPAChart
                        trend={data.gpa.trend}
                    />

                ) : (

                    <EmptyState
                        message="Chưa tải được dữ liệu GPA."
                    />

                )}

            </section>

            {/* ===================================== */}
            {/* PHÂN BỐ HỌC PHẦN VÀ RỦI RO */}
            {/* ===================================== */}

            <div className="sa-two-column">

                <section className="sa-card">

                    <div className="sa-card-header">

                        <div className="sa-section-icon green">

                            <CheckCircle2 size={22} />

                        </div>

                        <div>

                            <h3>
                                Phân bố kết quả học phần
                            </h3>

                            <p>
                                Thống kê lần học mới nhất
                            </p>

                        </div>

                    </div>

                    {data.subjects ? (

                        <SubjectDistribution
                            data={data.subjects}
                        />

                    ) : (

                        <EmptyState
                            message="Chưa tải được kết quả học phần."
                        />

                    )}

                </section>

                <section className="sa-card">

                    <div className="sa-card-header">

                        <div className="sa-section-icon orange">

                            <ShieldCheck size={23} />

                        </div>

                        <div>

                            <h3>
                                Đánh giá nguy cơ học tập
                            </h3>

                            <p>
                                Phân tích GPA và học phần chưa đạt
                            </p>

                        </div>

                    </div>

                    {data.risk ? (

                        <>

                            {data.risk.currentGPA == null &&
                             totalSubjects === 0 ? (

                                <EmptyState
                                    message="Chưa đủ kết quả học tập để đánh giá."
                                />

                            ) : (

                                <div
                                    className={
                                        `sa-risk-box ${data.risk.riskLevel}`
                                    }
                                >

                                    <ShieldCheck size={36} />

                                    <div>

                                        <small>
                                            Mức độ nguy cơ
                                        </small>

                                        <strong>

                                            {
                                                severityLabels[
                                                    data.risk.riskLevel
                                                ] ||
                                                "Chưa xác định"
                                            }

                                        </strong>

                                    </div>

                                </div>

                            )}

                            <div className="sa-info-list">

                                <div>

                                    <span>
                                        GPA hiện tại
                                    </span>

                                    <strong>

                                        {formatNumber(
                                            data.risk.currentGPA,
                                            2
                                        )}

                                    </strong>

                                </div>

                                <div>

                                    <span>
                                        Học phần chưa đạt
                                    </span>

                                    <strong>

                                        {
                                            data.risk.failedSubjects
                                        }

                                    </strong>

                                </div>

                            </div>

                            {data.risk.reasons.length > 0 ? (

                                <div className="sa-risk-reasons">

                                    <strong>
                                        Nguyên nhân
                                    </strong>

                                    <ul>

                                        {data.risk.reasons.map(reason => (

                                            <li key={reason}>

                                                {reason}

                                            </li>

                                        ))}

                                    </ul>

                                </div>

                            ) : (

                                <p className="sa-muted">

                                    Chưa phát hiện nguy cơ
                                    từ GPA và học phần chưa đạt.

                                </p>

                            )}

                            {activeAlerts.length > 0 && (

                                <div className="sa-inline-warning">

                                    <AlertTriangle size={17} />

                                    <span>

                                        Bạn vẫn có{" "}

                                        {activeAlerts.length}

                                        {" "}cảnh báo học vụ
                                        đang hiệu lực.
                                        Hãy kiểm tra danh sách
                                        cảnh báo bên dưới.

                                    </span>

                                </div>

                            )}

                        </>

                    ) : (

                        <EmptyState
                            message="Chưa tải được đánh giá nguy cơ."
                        />

                    )}

                </section>

            </div>

            {/* ===================================== */}
            {/* TIẾN ĐỘ TÍN CHỈ */}
            {/* ===================================== */}

            <section className="sa-card">

                <div className="sa-card-header">

                    <div className="sa-section-icon purple">

                        <BookOpen size={23} />

                    </div>

                    <div>

                        <h3>
                            Phân tích tiến độ tín chỉ
                        </h3>

                        <p>
                            Đối chiếu với chương trình đào tạo
                        </p>

                    </div>

                </div>

                {data.credits ? (

                    <>

                        <div className="sa-credit-progress">

                            <div>

                                <span>
                                    Tiến độ tích lũy
                                </span>

                                <strong>

                                    {creditProgress == null

                                        ? "—"

                                        : `${creditProgress.toFixed(1)}%`}

                                </strong>

                            </div>

                            <div className="sa-progress-track">

                                <div
                                    className="sa-progress-fill"
                                    style={{

                                        width: `${
                                            Math.max(
                                                0,
                                                Math.min(
                                                    creditProgress ?? 0,
                                                    100
                                                )
                                            )
                                        }%`

                                    }}
                                />

                            </div>

                        </div>

                        <div className="sa-credit-grid">

                            <div>

                                <small>
                                    Đã tích lũy
                                </small>

                                <strong className="sa-green">

                                    {data.credits.earnedCredits}

                                </strong>

                            </div>

                            <div>

                                <small>
                                    Tổng yêu cầu
                                </small>

                                <strong>

                                    {
                                        data.credits.totalCreditsRequired
                                    }

                                </strong>

                            </div>

                            <div>

                                <small>
                                    Còn thiếu
                                </small>

                                <strong className="sa-orange">

                                    {
                                        data.credits.remainingCredits
                                    }

                                </strong>

                            </div>

                            <div>

                                <small>
                                    Dự kiến đến hiện tại
                                </small>

                                <strong>

                                    {formatNumber(
                                        data.credits.expectedCredits
                                    )}

                                </strong>

                            </div>

                        </div>

                        {data.credits.assessmentStatus ===
                            "assessed" ? (

                            <div
                                className={
                                    data.credits.hasWarning
                                        ? "sa-inline-warning"
                                        : "sa-inline-success"
                                }
                            >

                                {data.credits.hasWarning

                                    ? <AlertTriangle size={20} />

                                    : <CheckCircle2 size={20} />}

                                <div>

                                    {data.credits.hasWarning

                                        ? (

                                            <strong>

                                                Chậm tiến độ{" "}

                                                {formatNumber(
                                                    data.credits.missingCredits
                                                )}

                                                {" "}tín chỉ

                                            </strong>

                                        )

                                        : (

                                            <strong>

                                                Đáp ứng tiến độ tín chỉ dự kiến

                                            </strong>

                                        )}

                                </div>

                            </div>

                        ) : (

                            <div className="sa-inline-info">

                                <CircleHelp size={21} />

                                <div>

                                    <strong>

                                        Chưa đủ dữ liệu
                                        đánh giá tiến độ

                                    </strong>

                                    <p>

                                        Hệ thống chưa thể kết luận
                                        bạn có bị chậm tiến độ
                                        tín chỉ hay không.

                                    </p>

                                    {data.credits.note && (

                                        <small>

                                            {data.credits.note}

                                        </small>

                                    )}

                                </div>

                            </div>

                        )}

                    </>

                ) : (

                    <EmptyState
                        message="Chưa tải được tiến độ tín chỉ."
                    />

                )}

            </section>

            {/* ===================================== */}
            {/* PHÂN TÍCH TỪNG HỌC PHẦN */}
            {/* ===================================== */}

            <section className="sa-card">

                <div className="sa-card-header">

                    <div className="sa-section-icon blue">

                        <Activity size={23} />

                    </div>

                    <div>

                        <h3>
                            Phân tích kết quả từng học phần
                        </h3>

                        <p>

                            Đã đạt:{" "}

                            {formatNumber(passedSubjects)}

                            {" · Chưa đạt: "}

                            {formatNumber(failedSubjects)}

                        </p>

                    </div>

                </div>

                {data.subjects ? (

                    <>

                        <div className="sa-filter-bar">

                            <input
                                type="search"
                                placeholder="Tìm tên hoặc mã học phần..."
                                aria-label="Tìm học phần"
                                value={subjectSearch}
                                onChange={event =>
                                    setSubjectSearch(
                                        event.target.value
                                    )
                                }
                            />

                            <div className="sa-select">

                                <select
                                    aria-label="Lọc kết quả học phần"
                                    value={subjectFilter}
                                    onChange={event =>
                                        setSubjectFilter(
                                            event.target.value as SubjectStatusFilter
                                        )
                                    }
                                >

                                    <option value="all">
                                        Tất cả học phần
                                    </option>

                                    <option value="passed">
                                        Đã đạt
                                    </option>

                                    <option value="failed">
                                        Chưa đạt
                                    </option>

                                </select>

                                <ChevronDown size={15} />

                            </div>

                        </div>

                        {filteredSubjects.length > 0 ? (

                            <div className="sa-table-scroll">

                                <table className="sa-table">

                                    <thead>

                                        <tr>

                                            <th>STT</th>

                                            <th>Mã học phần</th>

                                            <th>Tên học phần</th>

                                            <th>Tín chỉ</th>

                                            <th>Điểm hệ 4</th>

                                            <th>Lần học</th>

                                            <th>Kết quả</th>

                                        </tr>

                                    </thead>

                                    <tbody>

                                        {filteredSubjects.map(
                                            (subject, index) => (

                                            <tr key={subject.subjectId}>

                                                <td>

                                                    {index + 1}

                                                </td>

                                                <td>

                                                    {subject.subjectCode || "—"}

                                                </td>

                                                <td className="sa-subject-name">

                                                    {subject.subjectName || "—"}

                                                </td>

                                                <td>

                                                    {subject.credits}

                                                </td>

                                                <td>

                                                    <strong>

                                                        {formatNumber(
                                                            subject.gradePoint4,
                                                            2
                                                        )}

                                                    </strong>

                                                </td>

                                                <td>

                                                    {
                                                        subject.attemptNumber ??
                                                        "—"
                                                    }

                                                </td>

                                                <td>

                                                    {subject.isPassed === true ? (

                                                        <span className="sa-status passed">

                                                            <CheckCircle2 size={13} />

                                                            Đạt

                                                        </span>

                                                    ) : subject.isPassed === false ? (

                                                        <span className="sa-status failed">

                                                            <XCircle size={13} />

                                                            Chưa đạt

                                                        </span>

                                                    ) : (

                                                        <span className="sa-status unknown">

                                                            Chưa xác định

                                                        </span>

                                                    )}

                                                </td>

                                            </tr>

                                        ))}

                                    </tbody>

                                </table>

                            </div>

                        ) : (

                            <EmptyState
                                message="Không tìm thấy học phần phù hợp."
                            />

                        )}

                        <p className="sa-table-note">

                            Hiển thị {filteredSubjects.length}

                            {" / "}

                            {data.subjects.totalSubjects}

                            {" học phần"}

                        </p>

                    </>

                ) : (

                    <EmptyState
                        message="Chưa tải được danh sách học phần."
                    />

                )}

            </section>

            {/* ===================================== */}
            {/* CẢNH BÁO HỌC VỤ */}
            {/* ===================================== */}

            <section className="sa-card">

                <div className="sa-card-header">

                    <div className="sa-section-icon orange">

                        <AlertTriangle size={23} />

                    </div>

                    <div>

                        <h3>
                            Cảnh báo học vụ
                        </h3>

                        <p>
                            Theo dõi các cảnh báo
                            và tình trạng xử lý
                        </p>

                    </div>

                </div>

                {data.alerts ? (

                    <>

                        <div className="sa-alert-summary">

                            <div>

                                <span>Tổng cảnh báo</span>

                                <strong>

                                    {data.alerts.total}

                                </strong>

                            </div>

                            <div>

                                <span>Đang hiệu lực</span>

                                <strong className="sa-orange">

                                    {activeAlertCount}

                                </strong>

                            </div>

                            <div>

                                <span>Đã giải quyết</span>

                                <strong className="sa-green">

                                    {resolvedAlertCount}

                                </strong>

                            </div>

                        </div>

                        <div className="sa-filter-bar">

                            <div className="sa-select">

                                <select
                                    value={alertFilter}
                                    aria-label="Lọc trạng thái cảnh báo"
                                    onChange={event =>
                                        setAlertFilter(
                                            event.target.value as AlertStatusFilter
                                        )
                                    }
                                >

                                    <option value="all">
                                        Tất cả trạng thái
                                    </option>

                                    <option value="active">
                                        Đang hiệu lực
                                    </option>

                                    <option value="resolved">
                                        Đã giải quyết
                                    </option>

                                    <option value="dismissed">
                                        Đã bỏ qua
                                    </option>

                                </select>

                                <ChevronDown size={15} />

                            </div>

                            <div className="sa-select">

                                <select
                                    value={severityFilter}
                                    aria-label="Lọc mức độ cảnh báo"
                                    onChange={event =>
                                        setSeverityFilter(
                                            event.target.value
                                        )
                                    }
                                >

                                    <option value="all">
                                        Tất cả mức độ
                                    </option>

                                    <option value="low">
                                        Thấp
                                    </option>

                                    <option value="medium">
                                        Trung bình
                                    </option>

                                    <option value="high">
                                        Cao
                                    </option>

                                </select>

                                <ChevronDown size={15} />

                            </div>

                        </div>

                        <div className="sa-alert-list">

                            {filteredAlerts.length === 0 ? (

                                <EmptyState
                                    message="Không có cảnh báo phù hợp."
                                />

                            ) : (

                                filteredAlerts.map(alert => (

                                    <article
                                        key={alert._id}
                                        className={
                                            `sa-alert-card ${alert.severity} ${alert.status}`
                                        }
                                    >

                                        <div className="sa-alert-top">

                                            <div className="sa-alert-icon">

                                                {alert.status === "resolved"

                                                    ? <CheckCircle2 size={24} />

                                                    : <AlertTriangle size={24} />}

                                            </div>

                                            <div className="sa-alert-heading">

                                                <h4>

                                                    {alert.title}

                                                </h4>

                                                <small>

                                                    {
                                                        alertTypeLabels[alert.type] ||
                                                        alert.type
                                                    }

                                                </small>

                                            </div>

                                            <span
                                                className={
                                                    `sa-severity ${alert.severity}`
                                                }
                                            >

                                                {
                                                    severityLabels[
                                                        alert.severity
                                                    ] || alert.severity
                                                }

                                            </span>

                                        </div>

                                        <p className="sa-alert-message">

                                            {alert.message}

                                        </p>

                                        <div className="sa-alert-footer">

                                            <span>

                                                <Clock3 size={14} />

                                                Phát hiện:{" "}

                                                {formatDate(
                                                    alert.detectedAt
                                                )}

                                            </span>

                                            <span
                                                className={
                                                    `sa-alert-status ${alert.status}`
                                                }
                                            >

                                                {
                                                    alertStatusLabels[
                                                        alert.status
                                                    ]
                                                }

                                            </span>

                                        </div>

                                        {alert.resolvedAt && (

                                            <small className="sa-muted">

                                                Giải quyết ngày:{" "}

                                                {formatDate(
                                                    alert.resolvedAt
                                                )}

                                            </small>

                                        )}

                                    </article>

                                ))

                            )}

                        </div>

                    </>

                ) : (

                    <EmptyState
                        message="Chưa tải được cảnh báo học vụ."
                    />

                )}

            </section>

            {/* ===================================== */}
            {/* DỰ BÁO GPA */}
            {/* ===================================== */}

            <section className="sa-card">

                <div className="sa-card-header">

                    <div className="sa-section-icon blue">

                        <Calculator size={23} />

                    </div>

                    <div>

                        <h3>
                            Dự báo GPA
                        </h3>

                        <p>
                            Xác định điểm trung bình cần đạt
                            để hoàn thành mục tiêu
                        </p>

                    </div>

                </div>

                <form
                    className="sa-forecast-form"
                    onSubmit={event => {

                        event.preventDefault();

                        void handleForecast();

                    }}
                >

                    <div className="sa-form-grid">

                        <label>

                            <span>
                                GPA mục tiêu (0 - 4)
                            </span>

                            <input
                                type="number"
                                min="0"
                                max="4"
                                step="0.01"
                                required
                                disabled={
                                    forecastLoading ||
                                    improvementLoading
                                }
                                value={targetGPA}
                                onChange={event => {

                                    setTargetGPA(
                                        event.target.value
                                    );

                                    setForecast(null);

                                    setImprovement(null);

                                }}
                            />

                        </label>

                        <label>

                            <span>
                                Số tín chỉ dự kiến
                            </span>

                            <input
                                type="number"
                                min="1"
                                step="1"
                                required
                                disabled={forecastLoading}
                                value={futureCredits}
                                onChange={event => {

                                    setFutureCredits(
                                        event.target.value
                                    );

                                    setForecast(null);

                                }}
                            />

                        </label>

                    </div>

                    <div className="sa-button-group">

                        <button
                            type="submit"
                            className="sa-primary-button"
                            disabled={
                                !studentId ||
                                forecastLoading ||
                                improvementLoading
                            }
                        >

                            {forecastLoading

                                ? (

                                    <RefreshCw
                                        size={18}
                                        className="sa-spin"
                                    />

                                )

                                : <Calculator size={18} />}

                            {forecastLoading

                                ? "Đang dự báo..."

                                : "Dự báo GPA"}

                        </button>

                        <button
                            type="button"
                            className="sa-secondary-button"
                            disabled={
                                !studentId ||
                                improvementLoading ||
                                forecastLoading
                            }
                            onClick={() =>
                                void handleImprovement()
                            }
                        >

                            {improvementLoading

                                ? (

                                    <RefreshCw
                                        size={18}
                                        className="sa-spin"
                                    />

                                )

                                : <Target size={18} />}

                            {improvementLoading

                                ? "Đang phân tích..."

                                : "Đề xuất cải thiện"}

                        </button>

                    </div>

                </form>

                {forecastError && (

                    <div className="sa-inline-error">

                        <AlertTriangle size={17} />

                        {forecastError}

                    </div>

                )}

                {forecast && (

                    <div className="sa-forecast-result">

                        <h4>
                            Kết quả dự báo
                        </h4>

                        <div className="sa-forecast-grid">

                            <div>

                                <small>
                                    GPA hiện tại
                                </small>

                                <strong>

                                    {formatNumber(
                                        forecast.currentGPA,
                                        2
                                    )}

                                </strong>

                            </div>

                            <div>

                                <small>
                                    Tín chỉ tính GPA hiện tại
                                </small>

                                <strong>

                                    {
                                        forecast.currentGPACredits
                                    }

                                </strong>

                            </div>

                            <div>

                                <small>
                                    GPA trung bình cần đạt
                                </small>

                                <strong
                                    className={
                                        forecast.achievable
                                            ? "sa-blue"
                                            : "sa-red"
                                    }
                                >

                                    {Math.max(
                                        0,
                                        forecast.requiredAverageGPA
                                    ).toFixed(2)}

                                </strong>

                            </div>

                            <div>

                                <small>
                                    GPA tối đa có thể đạt
                                </small>

                                <strong className="sa-green">

                                    {
                                        forecast.maximumPossibleGPA
                                            .toFixed(2)
                                    }

                                </strong>

                            </div>

                        </div>

                        <div
                            className={
                                forecast.achievable

                                    ? "sa-inline-success"

                                    : "sa-inline-error"
                            }
                        >

                            {forecast.achievable

                                ? <CheckCircle2 size={22} />

                                : <XCircle size={22} />}

                            <div>

                                <strong>

                                    {forecast.achievable

                                        ? "Mục tiêu có thể đạt được"

                                        : "Mục tiêu không khả thi"}

                                </strong>

                                <p>

                                    {forecast.achievable

                                        ? `Để đạt GPA ${forecast.targetGPA.toFixed(2)}, bạn cần đạt trung bình khoảng ${Math.max(0, forecast.requiredAverageGPA).toFixed(2)} trong ${forecast.futureCredits} tín chỉ tiếp theo.`

                                        : `Với ${forecast.futureCredits} tín chỉ dự kiến, GPA tối đa có thể đạt là ${forecast.maximumPossibleGPA.toFixed(2)}.`}

                                </p>

                            </div>

                        </div>

                        <div className="sa-assumptions">

                            <strong>
                                Điều kiện tính toán
                            </strong>

                            <ul>

                                {forecast.assumptions.map(item => (

                                    <li key={item}>

                                        {item}

                                    </li>

                                ))}

                            </ul>

                        </div>

                    </div>

                )}

                {/* ĐỀ XUẤT CẢI THIỆN */}

                {improvementError && (

                    <div className="sa-inline-error">

                        <AlertTriangle size={17} />

                        {improvementError}

                    </div>

                )}

                {improvement && (

                    <StudentImprovementPlan
                    data={improvement}
/>

                )}

            </section>

            {/* GHI CHÚ CUỐI TRANG */}

            <div className="sa-page-footer">

                <CircleHelp size={16} />

                <span>

                    Kết quả phân tích được tổng hợp
                    từ dữ liệu học tập đã xác nhận.
                    Dự báo GPA chỉ mang tính hỗ trợ
                    lập kế hoạch, không thay thế
                    kết quả xét học vụ chính thức.

                </span>

            </div>

        </div>

    );

}
