import { useEffect, useMemo, useState } from "react";
import { Award, BookOpen, Bot, CheckCircle2, ChevronRight, GraduationCap, RefreshCw, TriangleAlert } from "lucide-react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import type { ApiResponse } from "../../types";
import { getError } from "../../utils/error";
import StudentUpcomingSchedule from "./StudentUpcomingSchedule";
import StudentUpcomingTasks from "./StudentUpcomingTasks";
import "./StudentOverview.css";

type Summary = { academic: { gpa: number | null; passedSubjects: number } };
type Progress = { curriculum: { name: string; totalCreditsRequired: number }; progress: { earnedCredits: number; remainingCredits: number; progressPercentage: number } };
type Trend = { semesterId: string; semesterName: string | null; semesterGPA: number | null };
type RecordItem = { semester?: { _id?: string; startDate?: string; semesterName?: string; academicYear?: string } };
type Alert = { _id: string; title: string; message: string; status: string; severity: "low" | "medium" | "high" };
type OverviewData = { summary: Summary | null; progress: Progress | null; trend: Trend[] | null; records: RecordItem[] | null; alerts: Alert[] | null; errors: string[] };
const format = (value: number | null | undefined, digits = 0) => typeof value === "number" && Number.isFinite(value) ? value.toFixed(digits) : "—";

export default function StudentOverview({ onNavigate }: { onNavigate: (label: string) => void }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const profile = await api.get<ApiResponse<{ _id: string }>>("/students/me", { signal: controller.signal });
        const id = profile.data.data?._id;
        if (!id) throw new Error("Không tìm thấy hồ sơ sinh viên.");
        const response = await Promise.allSettled([
          api.get<ApiResponse<Summary>>(`/academic/students/${id}/summary`, { signal: controller.signal }),
          api.get<ApiResponse<Progress>>(`/academic/students/${id}/progress`, { signal: controller.signal }),
          api.get<ApiResponse<{ trend: Trend[] }>>(`/analytics/students/${id}/gpa-trend`, { signal: controller.signal }),
          api.get<ApiResponse<RecordItem[]>>(`/academic/students/${id}/records`, { signal: controller.signal }),
          api.get<ApiResponse<{ alerts: Alert[] }>>(`/analytics/students/${id}/alerts`, { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const labels = ["tổng quan học tập", "tiến độ đào tạo", "GPA học kỳ", "thời gian học kỳ", "cảnh báo học vụ"];
        const errors = response.flatMap((item, index) => item.status === "rejected" ? [`Không thể tải ${labels[index]}: ${getError(item.reason)}`] : []);
        setData({ summary: response[0].status === "fulfilled" ? response[0].value.data.data : null, progress: response[1].status === "fulfilled" ? response[1].value.data.data : null, trend: response[2].status === "fulfilled" ? response[2].value.data.data.trend : null, records: response[3].status === "fulfilled" ? response[3].value.data.data : null, alerts: response[4].status === "fulfilled" ? response[4].value.data.data.alerts : null, errors });
      } catch (reason) { if (!controller.signal.aborted) setError(reason instanceof Error && !("response" in reason) ? reason.message : getError(reason)); }
    }
    void load();
    return () => controller.abort();
  }, [reload]);
  const chart = useMemo(() => {
    if (!data?.trend || !data.records) return [];
    const semesters = new Map<string, { date: string; name: string }>();
    for (const record of data.records) {
      const semester = record.semester;
      if (semester?._id && semester.startDate && !Number.isNaN(Date.parse(semester.startDate))) semesters.set(semester._id, { date: semester.startDate, name: [semester.semesterName, semester.academicYear].filter(Boolean).join(" · ") });
    }
    return data.trend.flatMap(item => {
      const semester = semesters.get(item.semesterId);
      return semester && typeof item.semesterGPA === "number" && Number.isFinite(item.semesterGPA) && item.semesterGPA >= 0 && item.semesterGPA <= 4 ? [{ name: semester.name || item.semesterName || "Học kỳ", date: semester.date, gpa: item.semesterGPA }] : [];
    }).sort((a, b) => a.date.localeCompare(b.date));
  }, [data]);
  const retry = () => { setError(""); setData(null); setReload(value => value + 1); };
  const p = data?.progress?.progress;
  const percent = p?.progressPercentage;
  const stats = [
    { title: "GPA tích lũy", value: format(data?.summary?.academic?.gpa, 2), detail: "Điểm chính thức hệ 4", Icon: GraduationCap, tone: "blue" },
    { title: "Tín chỉ tích lũy", value: `${format(p?.earnedCredits)} / ${format(data?.progress?.curriculum?.totalCreditsRequired)}`, detail: "Tín chỉ theo chương trình", Icon: BookOpen, tone: "blue" },
    { title: "Tiến độ tích lũy", value: typeof percent === "number" && Number.isFinite(percent) ? `${format(percent, 1)}%` : "—", detail: "Theo tín chỉ yêu cầu", Icon: Award, tone: "blue" },
    { title: "Môn học đã đạt", value: format(data?.summary?.academic?.passedSubjects), detail: "Theo kết quả đã xác nhận", Icon: CheckCircle2, tone: "green" },
  ];
  const alerts = data?.alerts?.filter(item => item.status === "active");
  const chartOmitted = data?.trend?.some(item => item.semesterGPA != null && !chart.some(point => point.name && data.records?.some(record => record.semester?._id === item.semesterId && record.semester.startDate === point.date)));
  return <div className="student-overview">
    <div className="so-heading"><div><h2>Tổng quan học tập</h2><p>Theo dõi kết quả, kế hoạch và những việc sắp tới.</p></div><div className="so-dashboard-actions"><button type="button" className="so-link" onClick={() => onNavigate("Kế hoạch học tập")}>Kế hoạch học tập <ChevronRight size={16}/></button><button type="button" className="so-link" onClick={retry}><RefreshCw size={16} /> Làm mới</button></div></div>
    {error && <div className="so-error">{error} <button type="button" onClick={retry}>Thử lại</button></div>}
    {data?.errors.map(message => <div className="so-error" key={message}>{message}</div>)}
    <div className="so-stats">{stats.map(({ title, value, detail, Icon, tone }) => <div className="so-stat" key={title}><span className={`so-icon ${tone}`}><Icon size={21} /></span><span>{title}</span><strong>{data || error ? value : "…"}</strong><small>{detail}</small></div>)}</div>
    <div className="so-academic-grid"><section className="so-panel"><div className="so-panel-heading"><div><h3>GPA theo học kỳ</h3><p>Xu hướng kết quả đã xác nhận · hệ 4</p></div><button type="button" className="so-link" onClick={() => onNavigate("Phân tích học tập")}>Phân tích chi tiết <ChevronRight size={16} /></button></div>{!data && !error ? <p className="so-empty">Đang tải biểu đồ…</p> : chart.length ? <div className="so-chart"><ResponsiveContainer width="100%" height="100%">{chart.length === 1 ? <BarChart data={chart}><CartesianGrid vertical={false} strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} width={30} /><Tooltip formatter={value => typeof value === "number" ? value.toFixed(2) : "—"} /><Bar dataKey="gpa" name="GPA học kỳ" fill="#2563eb" maxBarSize={58} radius={[5, 5, 0, 0]} /></BarChart> : <LineChart data={chart}><CartesianGrid vertical={false} strokeDasharray="3 3" /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} width={30} /><Tooltip formatter={value => typeof value === "number" ? value.toFixed(2) : "—"} /><Line dataKey="gpa" name="GPA học kỳ" stroke="#2563eb" strokeWidth={3} dot={{ r: 4 }} /></LineChart>}</ResponsiveContainer></div> : <p className="so-empty">{data?.trend && data.trend.length === 0 ? "Chưa có GPA theo học kỳ." : "Chưa có đủ dữ liệu để hiển thị biểu đồ."}</p>}{chartOmitted && <p className="so-note">Một số học kỳ chưa có ngày bắt đầu nên không được đưa vào biểu đồ.</p>}</section>
      <section className="so-panel so-progress"><h3>Tiến độ đào tạo</h3><p>{data?.progress?.curriculum?.name ?? "Chương trình đào tạo"}</p>{p ? <><div className="so-progress-number">{format(percent, 1)}<small>%</small></div><div className="so-track" role="progressbar" aria-label="Tiến độ tín chỉ" aria-valuemin={0} aria-valuemax={100} aria-valuenow={typeof percent === "number" ? Math.max(0, Math.min(100, percent)) : undefined}><span style={{ width: `${typeof percent === "number" ? Math.max(0, Math.min(100, percent)) : 0}%` }} /></div><dl><div><dt>Đã tích lũy</dt><dd>{format(p.earnedCredits)} tín chỉ</dd></div><div><dt>Còn thiếu</dt><dd>{format(p.remainingCredits)} tín chỉ</dd></div><div><dt>Yêu cầu</dt><dd>{format(data?.progress?.curriculum.totalCreditsRequired)} tín chỉ</dd></div></dl><p className="so-note">Tiến độ tín chỉ không thay thế các điều kiện tốt nghiệp khác.</p></> : <p className="so-empty">{data || error ? "Chưa có dữ liệu tiến độ." : "Đang tải tiến độ…"}</p>}<button type="button" className="so-link" onClick={() => onNavigate("Kết quả & tiến độ")}>Xem kết quả & tiến độ <ChevronRight size={16} /></button></section></div>
    <div className="so-support-grid"><div className="so-embedded"><StudentUpcomingSchedule key={`schedule-${reload}`} /></div><div className="so-embedded"><StudentUpcomingTasks key={`tasks-${reload}`} onNavigate={onNavigate} /></div><section className="so-panel so-ai"><span className="so-icon blue"><Bot size={22} /></span><h3>Trợ lý học tập AI</h3><p>Đặt câu hỏi về việc học và tra cứu thông tin đào tạo với trợ lý UniMate AI.</p><button type="button" className="so-primary" onClick={() => window.dispatchEvent(new Event("edutrack:open-student-chat"))}>Mở trợ lý AI <ChevronRight size={16} /></button></section></div>
    <section className="so-panel"><div className="so-panel-heading"><div><h3>Cảnh báo học vụ</h3><p>Các cảnh báo đang có hiệu lực</p></div><TriangleAlert size={22} color="#ea580c" /></div>{!data && !error ? <p className="so-empty">Đang tải cảnh báo…</p> : !alerts ? <p className="so-empty">Chưa tải được cảnh báo học vụ.</p> : alerts.length === 0 ? <p className="so-success"><CheckCircle2 size={18} /> Không có cảnh báo đang hiệu lực.</p> : <div className="so-alerts">{alerts.map(alert => <article className={`so-alert ${alert.severity}`} key={alert._id}><strong>{alert.title}</strong><span>{alert.severity === "high" ? "Mức cao" : alert.severity === "medium" ? "Mức trung bình" : "Mức thấp"}</span><p>{alert.message}</p></article>)}</div>}</section>
  </div>;
}
