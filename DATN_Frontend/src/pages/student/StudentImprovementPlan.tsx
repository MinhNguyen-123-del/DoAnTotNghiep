import {
    Target,
    TrendingUp,
    CheckCircle2,
    AlertTriangle,
    BookOpen,
    ShieldAlert,
    ClipboardList,
    CircleHelp
} from "lucide-react";
import "./StudentImprovementPlan.css";

// =====================================================
// 1. KIỂU DỮ LIỆU
// =====================================================

interface ImprovementSubject {
    subjectId: string;
    subjectCode: string | null;
    subjectName: string | null;
    credits: number;
    gradePoint4: number | null;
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
    subjects?: ImprovementSubject[];
}

interface ImprovementData {
    currentGPA: number | null;

    targetGPA: number;

    improvementAmount: number | null;

    goalType:
        | "initial"
        | "improve"
        | "maintain"
        | "minimum";

    remainingCredits: number;

    forecast: {
        requiredAverageGPA: number;
        maximumPossibleGPA: number;
        achievable: boolean;
        assumptions: string[];
    } | null;

    academicSummary: {
        totalSubjects: number;
        passedSubjects: number;
        failedSubjects: number;
        passedRate: number | null;
        earnedCredits: number;
        totalCreditsRequired: number;
        activeAlerts: number;
    };

    strengths: ImprovementStrength[];

    concerns: ImprovementConcern[];

    actionPlan: ImprovementAction[];

    generatedAt: string;
}

// =====================================================
// 2. HÀM HỖ TRỢ
// =====================================================

const formatGPA = (
    value: number | null | undefined
) => {

    if (
        value == null ||
        !Number.isFinite(value)
    ) {

        return "—";

    }

    return value.toFixed(2);

};

const priorityLabels = {

    high: "Ưu tiên cao",

    medium: "Cần thực hiện",

    low: "Duy trì / theo dõi"

};

const goalLabels = {

    initial:
        "Thiết lập mục tiêu học tập",

    improve:
        "Nâng cao kết quả học tập",

    maintain:
        "Duy trì kết quả hiện tại",

    minimum:
        "Đảm bảo ngưỡng GPA mục tiêu"

};

// =====================================================
// 3. COMPONENT
// =====================================================

export default function StudentImprovementPlan({

    data

}: {

    data: ImprovementData;

}) {

    const summary =
        data.academicSummary;

    const difference =
        data.improvementAmount;

    const differenceText =

        difference == null

            ? "—"

            : difference > 0

                ? `+${difference.toFixed(2)}`

                : difference.toFixed(2);

    return (

        <section className="sip-container">

            {/* HEADER */}

            <div className="sip-header">

                <div className="sip-header-icon">

                    <Target size={25} />

                </div>

                <div>

                    <h3>
                        Định hướng cải thiện học tập
                    </h3>

                    <p>

                        Phân tích và đề xuất dựa trên
                        dữ liệu học tập cá nhân.

                    </p>

                </div>

            </div>

            {/* MỤC TIÊU GPA */}

            <div className="sip-goal-label">

                <TrendingUp size={18} />

                {goalLabels[data.goalType]}

            </div>

            <div className="sip-stat-grid">

                <div className="sip-stat">

                    <small>
                        GPA hiện tại
                    </small>

                    <strong>

                        {formatGPA(data.currentGPA)}

                    </strong>

                </div>

                <div className="sip-stat">

                    <small>
                        GPA mục tiêu
                    </small>

                    <strong className="sa-blue">

                        {formatGPA(data.targetGPA)}

                    </strong>

                </div>

                <div className="sip-stat">

                    <small>
                        Chênh lệch GPA
                    </small>

                    <strong
                        className={
                            difference != null &&
                            difference > 0

                                ? "sa-green"

                                : ""
                        }
                    >

                        {differenceText}

                    </strong>

                </div>

            </div>

            {/* MỤC TIÊU ĐIỂM SỐ */}

            {data.forecast && (

                <div
                    className={
                        `sip-forecast ${
                            data.forecast.achievable

                                ? "feasible"

                                : "unfeasible"
                        }`
                    }
                >

                    {data.forecast.achievable

                        ? <CheckCircle2 size={25} />

                        : <AlertTriangle size={25} />}

                    <div>

                        <strong>

                            {data.forecast.achievable

                                ? "Mục tiêu khả thi về mặt tính toán"

                                : "Cần điều chỉnh GPA mục tiêu"}

                        </strong>

                        <p>

                            {data.forecast.achievable

                                ? `Cần đạt GPA trung bình khoảng ${formatGPA(
                                    Math.max(
                                        0,
                                        data.forecast.requiredAverageGPA
                                    )
                                )} trong ${data.remainingCredits} tín chỉ còn lại.`

                                : `GPA tối đa theo giả định dự báo là ${formatGPA(
                                    data.forecast.maximumPossibleGPA
                                )}.`}

                        </p>

                    </div>

                </div>

            )}

            {/* TỔNG QUAN HỌC TẬP */}

            <div className="sip-overview-grid">

                <div>

                    <BookOpen size={20} />

                    <span>
                        Tín chỉ tích lũy
                    </span>

                    <strong>

                        {summary.earnedCredits}

                        {"/"}

                        {summary.totalCreditsRequired}

                    </strong>

                </div>

                <div>

                    <CheckCircle2 size={20} />

                    <span>
                        Học phần đã đạt
                    </span>

                    <strong>

                        {summary.passedSubjects}

                        {"/"}

                        {summary.totalSubjects}

                    </strong>

                </div>

                <div>

                    <ShieldAlert size={20} />

                    <span>
                        Cảnh báo hiệu lực
                    </span>

                    <strong>

                        {summary.activeAlerts}

                    </strong>

                </div>

            </div>

            {/* ĐIỂM MẠNH VÀ VẤN ĐỀ */}

            <div className="sip-analysis-grid">

                <div className="sip-analysis-card">

                    <div className="sip-section-title green">

                        <CheckCircle2 size={21} />

                        <h4>
                            Điểm mạnh hiện tại
                        </h4>

                    </div>

                    {data.strengths.length > 0 ? (

                        data.strengths.map(
                            (item, index) => (

                            <div
                                key={`${item.type}-${index}`}
                                className="sip-analysis-item"
                            >

                                <CheckCircle2
                                    size={18}
                                    className="sa-green"
                                />

                                <div>

                                    <strong>

                                        {item.title}

                                    </strong>

                                    <p>

                                        {item.description}

                                    </p>

                                </div>

                            </div>

                        ))

                    ) : (

                        <p className="sa-muted">

                            Chưa có đủ dữ liệu
                            để xác định điểm mạnh.

                        </p>

                    )}

                </div>

                <div className="sip-analysis-card">

                    <div className="sip-section-title orange">

                        <AlertTriangle size={21} />

                        <h4>
                            Vấn đề cần quan tâm
                        </h4>

                    </div>

                    {data.concerns.length > 0 ? (

                        data.concerns.map(
                            (item, index) => (

                            <div
                                key={`${item.type}-${index}`}
                                className="sip-analysis-item"
                            >

                                <AlertTriangle
                                    size={18}
                                    className={
                                        item.severity === "high"

                                            ? "sa-red"

                                            : item.severity === "medium"

                                                ? "sa-orange"

                                                : "sa-blue"
                                    }
                                />

                                <div>

                                    <strong>

                                        {item.title}

                                    </strong>

                                    <p>

                                        {item.description}

                                    </p>

                                </div>

                            </div>

                        ))

                    ) : (

                        <p className="sa-muted">

                            Chưa phát hiện vấn đề
                            trong phạm vi phân tích.

                        </p>

                    )}

                </div>

            </div>

            {/* KẾ HOẠCH HÀNH ĐỘNG */}

            <div className="sip-action-section">

                <div className="sip-section-title blue">

                    <ClipboardList size={23} />

                    <h4>
                        Kế hoạch hành động đề xuất
                    </h4>

                </div>

                <p className="sip-action-subtitle">

                    Các đề xuất được sắp xếp
                    theo mức độ ưu tiên.

                </p>

                <div className="sip-action-list">

                    {data.actionPlan.map(
                        (item, index) => (

                        <article
                            key={`${item.type}-${index}`}
                            className={
                                `sip-action-card ${item.priority}`
                            }
                        >

                            <div className="sip-action-number">

                                {String(index + 1)
                                    .padStart(2, "0")}

                            </div>

                            <div className="sip-action-content">

                                <div className="sip-action-heading">

                                    <h4>

                                        {item.title}

                                    </h4>

                                    <span
                                        className={
                                            `sip-priority ${item.priority}`
                                        }
                                    >

                                        {
                                            priorityLabels[
                                                item.priority
                                            ]
                                        }

                                    </span>

                                </div>

                                <p>

                                    {item.description}

                                </p>

                                {/* HỌC PHẦN LIÊN QUAN */}

                                {item.subjects &&
                                 item.subjects.length > 0 && (

                                    <div className="sip-subject-list">

                                        {item.subjects.map(
                                            subject => (

                                            <div
                                                key={subject.subjectId}
                                                className="sip-subject"
                                            >

                                                <BookOpen size={17} />

                                                <div>

                                                    <strong>

                                                        {subject.subjectName ||
                                                            "Chưa xác định tên học phần"}

                                                    </strong>

                                                    <small>

                                                        {subject.subjectCode || "—"}

                                                        {" · "}

                                                        {subject.credits}

                                                        {" tín chỉ"}

                                                    </small>

                                                </div>

                                                <span>

                                                    {
                                                        formatGPA(
                                                            subject.gradePoint4
                                                        )
                                                    }

                                                    {"/4.0"}

                                                </span>

                                            </div>

                                        ))}

                                    </div>

                                )}

                            </div>

                        </article>

                    ))}

                </div>

            </div>

            {/* GIẢ ĐỊNH PHÂN TÍCH */}

            {data.forecast && (

                <details className="sip-assumptions">

                    <summary>

                        Giả định tính toán GPA

                    </summary>

                    <ul>

                        {data.forecast.assumptions.map(
                            item => (

                            <li key={item}>

                                {item}

                            </li>

                        ))}

                    </ul>

                </details>

            )}

            {/* GHI CHÚ */}

            <div className="sip-footer">

                <CircleHelp size={18} />

                <p>

                    Các đề xuất được tạo từ dữ liệu
                    học tập đã xác nhận và cảnh báo
                    đang hiệu lực. Sinh viên nên
                    tham khảo ý kiến cố vấn học tập
                    trước khi thay đổi kế hoạch đào tạo.

                </p>

            </div>

        </section>

    );

}
