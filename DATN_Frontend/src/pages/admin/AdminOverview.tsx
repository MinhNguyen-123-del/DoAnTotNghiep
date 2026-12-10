import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import { getError } from "../../utils/error";
import "./AdminPages.css";

type Group = { _id: string | null; count: number };
type DashboardData = {
  users: { total: number; byRole: Record<string, number> };
  education: { students: number; faculties: number; majors: number };
  courseClasses: { total: number; byStatus: Record<string, number> };
  academicRecords: { byStatus: Record<string, number> };
  alerts: { total: number; studentsAtRisk: number };
  charts: { studentsByFaculty: Group[]; studentsByMajor: Group[]; alertsByType: Group[] };
  recentActivities: { _id: string; action: string; resource: string; outcome: string; createdAt: string }[];
};
type Semester = { _id: string; semesterName: string; academicYear?: string };
const labels: Record<string, string> = { planned: "Dự kiến", ongoing: "Đang học", completed: "Hoàn thành", cancelled: "Đã hủy", low_gpa: "GPA thấp", failed_subject: "Trượt môn", insufficient_credits: "Thiếu tín chỉ", academic_risk: "Nguy cơ học vụ", attendance_warning: "Chuyên cần", exam_ineligible: "Không đủ điều kiện thi" };
function Chart({ title, data }: { title: string; data: Group[] }) {
  const rows = data.map((item) => ({ name: item._id ? labels[item._id] ?? item._id : "Chưa xác định", count: item.count }));
  return <section className="academic-panel admin-chart"><h3>{title}</h3>{rows.length ? <div className="admin-chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={rows} layout="vertical" margin={{ left: 15, right: 20 }}><CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} /><YAxis type="category" dataKey="name" width={110} /><Tooltip /><Bar dataKey="count" name="Số lượng" fill="#2563eb" /></BarChart></ResponsiveContainer></div> : <p>Chưa có dữ liệu.</p>}</section>;
}
export default function AdminOverview() {
  const [data, setData] = useState<DashboardData | null>(null); const [semesters, setSemesters] = useState<Semester[]>([]); const [semester, setSemester] = useState(""); const [error, setError] = useState(""); const [semesterError, setSemesterError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { const controller = new AbortController(); api.get<{data: Semester[]}>("/curriculums/semesters", { signal: controller.signal }).then(r => setSemesters(r.data.data)).catch(e => { if (!controller.signal.aborted) setSemesterError(getError(e)); }); return () => controller.abort(); }, []);
  useEffect(() => { const controller = new AbortController(); api.get<{data: DashboardData}>("/admin/dashboard", { params: semester ? { semester } : {}, signal: controller.signal }).then(r => setData(r.data.data)).catch(e => { if (!controller.signal.aborted) { setData(null); setError(getError(e)); } }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, [semester]);
  const stats = data ? [["Sinh viên", data.education.students], ["Giảng viên", data.users.byRole.instructor], ["Cố vấn học tập", data.users.byRole.advisor], ["Tài khoản", data.users.total], ["Khoa", data.education.faculties], ["Ngành", data.education.majors], ["Lớp học phần", data.courseClasses.total], ["Điểm chờ xác nhận", data.academicRecords.byStatus.pending], ["Cảnh báo đang hoạt động", data.alerts.total]] as const : [];
  return <div className="admin-page"><div className="admin-heading"><div><h2>Tổng quan quản trị</h2><p>Số liệu được tổng hợp từ hệ thống</p></div><label>Học kỳ<select value={semester} onChange={e => { setLoading(true); setError(""); setSemester(e.target.value); }}><option value="">Tất cả học kỳ</option>{semesters.map(s => <option key={s._id} value={s._id}>{s.semesterName}{s.academicYear ? ` · ${s.academicYear}` : ""}</option>)}</select></label></div>{semesterError && <p className="form-message" role="alert">Không thể tải học kỳ: {semesterError}</p>}{loading ? <p>Đang tải tổng quan…</p> : error ? <p className="form-message" role="alert">{error}</p> : data && <><p className="admin-help">Bộ lọc học kỳ áp dụng cho lớp học phần, điểm và cảnh báo; các tổng số tài khoản và đào tạo là toàn hệ thống.</p><div className="admin-stats">{stats.map(([label, value]) => <div key={label} className="admin-stat"><span>{label}</span><strong>{value}</strong></div>)}</div><div className="admin-charts"><Chart title="Sinh viên theo khoa" data={data.charts.studentsByFaculty} /><Chart title="Sinh viên theo ngành" data={data.charts.studentsByMajor} /><Chart title="Lớp học phần theo trạng thái" data={Object.entries(data.courseClasses.byStatus).map(([_id, count]) => ({ _id, count }))} /><Chart title="Cảnh báo học vụ theo loại" data={data.charts.alertsByType} /></div><section className="academic-panel"><h3>Hoạt động quản trị gần đây</h3>{data.recentActivities.length ? <div className="table-scroll"><table><thead><tr><th>Thời gian</th><th>Hoạt động</th><th>Đối tượng</th><th>Kết quả</th></tr></thead><tbody>{data.recentActivities.map(a => <tr key={a._id}><td>{new Date(a.createdAt).toLocaleString("vi-VN")}</td><td>{a.action}</td><td>{a.resource}</td><td>{a.outcome === "success" ? "Thành công" : "Thất bại"}</td></tr>)}</tbody></table></div> : <p>Chưa có hoạt động.</p>}</section></>}</div>;
}
