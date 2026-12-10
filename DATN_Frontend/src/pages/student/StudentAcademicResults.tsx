import { useEffect, useMemo, useRef, useState } from "react";
import { Award, BookOpen, CircleCheck, CircleX } from "lucide-react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import type { ApiResponse } from "../../types";
import { getError } from "../../utils/error";
import "./StudentAcademicResults.css";

type RecordItem = { _id: string; courseClass?: string | { _id: string } | null; subject?: { subjectCode?: string; subjectName?: string }; semester?: { _id?: string; semesterName?: string; academicYear?: string; startDate?: string }; finalScore10?: number | null; creditsSnapshot?: number | null; gradePoint4?: number | null; gradeLetter?: string | null; isPassed?: boolean | null; attemptNumber?: number; componentScores?: { code?: string; name?: string; score?: number | null; weight?: number }[] };
type Summary = { academic: { gpa: number | null; earnedCredits: number; passedSubjects: number; failedSubjects: number } };
type Progress = { curriculum: { name: string; totalCreditsRequired: number; version?: { versionCode?: string; cohort?: string } | null }; progress: { remainingCredits: number; progressPercentage: number; earnedCredits: number; required?: { totalCredits: number; earnedCredits: number }; elective?: { requiredCredits: number; countedCredits: number } } };
type Trend = { semesterId: string; semesterGPA: number | null; totalCredits: number };
type Attendance = { courseClass: { _id: string }; attendanceRequired: boolean; completedSessionCount: number; absentCount: number; lateCount: number; excusedCount: number };
type Data = { summary: Summary | null; progress: Progress | null; records: RecordItem[] | null; trend: Trend[] | null; errors: string[] };
const number = (value: number | null | undefined, decimals = false) => typeof value === "number" && Number.isFinite(value) ? (decimals ? value.toFixed(2) : String(value)) : "—";
const semesterKey = (r: RecordItem) => r.semester?._id ?? `${r.semester?.semesterName ?? "unknown"}-${r.semester?.academicYear ?? ""}`;
const semesterName = (r: RecordItem) => [r.semester?.semesterName, r.semester?.academicYear].filter(Boolean).join(" · ") || "Chưa xác định học kỳ";

export default function StudentAcademicResults({ onNavigate }: { onNavigate: (label: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [semester, setSemester] = useState("");
  const [result, setResult] = useState("");
  const [attempt, setAttempt] = useState("");
  const [selected, setSelected] = useState<RecordItem | null>(null);
  const [reload, setReload] = useState(0);
  const [studentId, setStudentId] = useState("");
  const [attendance, setAttendance] = useState<Attendance[] | null>(null);
  const [attendanceError, setAttendanceError] = useState("");
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      try {
        const student = await api.get<ApiResponse<{ _id: string }>>("/students/me", { signal: controller.signal });
        const id = student.data.data?._id;
        if (!id) throw new Error("Không tìm thấy hồ sơ sinh viên.");
        if (!controller.signal.aborted) setStudentId(id);
        const requests = await Promise.allSettled([
          api.get<ApiResponse<Summary>>(`/academic/students/${id}/summary`, { signal: controller.signal }),
          api.get<ApiResponse<Progress>>(`/academic/students/${id}/progress`, { signal: controller.signal }),
          api.get<ApiResponse<RecordItem[]>>(`/academic/students/${id}/records`, { signal: controller.signal }),
          api.get<ApiResponse<{ trend: Trend[] }>>(`/analytics/students/${id}/gpa-trend`, { signal: controller.signal }),
        ]);
        if (controller.signal.aborted) return;
        const errors: string[] = [];
        const labels = ["tổng quan học tập", "tiến độ tốt nghiệp", "bảng điểm", "GPA học kỳ"];
        requests.forEach((request, index) => { if (request.status === "rejected") errors.push(`Không thể tải ${labels[index]}: ${getError(request.reason)}`); });
        setData({ summary: requests[0].status === "fulfilled" ? requests[0].value.data.data : null, progress: requests[1].status === "fulfilled" ? requests[1].value.data.data : null, records: requests[2].status === "fulfilled" ? requests[2].value.data.data : null, trend: requests[3].status === "fulfilled" ? requests[3].value.data.data.trend : null, errors });
      } catch (err) { if (!controller.signal.aborted) setError(err instanceof Error && !('response' in err) ? err.message : getError(err)); }
    }
    void load();
    return () => controller.abort();
  }, [reload]);

  useEffect(() => {
    if (!selected || !studentId) return;
    closeRef.current?.focus();
    if (!selected.courseClass) return;
    const controller = new AbortController();
    api.get<ApiResponse<{ classes: Attendance[] }>>(`/attendance/students/${studentId}`, { signal: controller.signal })
      .then(response => { if (!controller.signal.aborted) setAttendance(response.data.data.classes); })
      .catch(reason => { if (!controller.signal.aborted) setAttendanceError(getError(reason)); });
    return () => controller.abort();
  }, [selected, studentId]);

  const groups = useMemo(() => {
    const map = new Map<string, { key: string; name: string; date: string; records: RecordItem[] }>();
    for (const record of data?.records ?? []) {
      const key = semesterKey(record);
      if (!map.has(key)) map.set(key, { key, name: semesterName(record), date: record.semester?.startDate ?? "", records: [] });
      map.get(key)!.records.push(record);
    }
    return [...map.values()].sort((a, b) => b.date.localeCompare(a.date));
  }, [data]);
  const visible = groups.map(group => ({ ...group, records: group.records.filter(record => {
    const query = search.trim().toLocaleLowerCase("vi");
    return (!semester || semester === group.key) && (!query || `${record.subject?.subjectCode ?? ""} ${record.subject?.subjectName ?? ""}`.toLocaleLowerCase("vi").includes(query)) && (!result || (result === "passed" ? record.isPassed === true : record.isPassed === false)) && (!attempt || String(record.attemptNumber) === attempt);
  }) })).filter(group => group.records.length);
  if (error) return <div className="notice">{error} <button type="button" onClick={() => { setError(""); setReload(value => value + 1); }}>Thử lại</button></div>;
  if (!data) return <div className="empty">Đang tải dữ liệu học tập…</div>;
  const academic = data.summary?.academic;
  const progress = data.progress?.progress;
  const percent = progress?.progressPercentage;
  const selectedClassId = typeof selected?.courseClass === "string" ? selected.courseClass : selected?.courseClass?._id;
  const attendanceSummary = attendance?.find(item => item.courseClass?._id === selectedClassId);
  const stats = [
    { label: "GPA tích lũy", value: number(academic?.gpa, true), suffix: "/ 4.00", Icon: Award, color: "blue" },
    { label: "Tín chỉ tích lũy", value: number(progress?.earnedCredits), suffix: `/ ${number(data.progress?.curriculum.totalCreditsRequired)} tín chỉ`, Icon: BookOpen, color: "blue" },
    { label: "Môn đã đạt", value: number(academic?.passedSubjects), suffix: "môn", Icon: CircleCheck, color: "green" },
    { label: "Môn chưa đạt", value: number(academic?.failedSubjects), suffix: "môn", Icon: CircleX, color: "red" },
  ];
  return <div className="student-results">
    <header><h2>Kết quả & tiến độ học tập</h2>{data.progress?.curriculum.name && <strong>{data.progress.curriculum.name}</strong>}<p>Theo dõi kết quả chính thức và tiến độ tốt nghiệp của bạn.</p></header>
    {data.errors.map(message => <div className="notice" key={message}>{message}</div>)}
    {data.errors.length > 0 && <button type="button" onClick={() => { setData(null); setReload(value => value + 1); }}>Tải lại dữ liệu</button>}
    <div className="student-results-stats">{stats.map(({ label, value, suffix, Icon, color }) => <div className="student-results-stat" key={label}><span className={`student-results-icon ${color}`}><Icon size={20} /></span><span className="student-results-label">{label}</span><strong>{value} <small>{suffix}</small></strong><span className="student-results-caption">{label === "GPA tích lũy" ? "Từ điểm đã xác nhận" : label === "Tín chỉ tích lũy" ? "Theo chương trình đào tạo" : "Theo kết quả chính thức"}</span></div>)}</div>
    <section className="student-results-panel"><h3>Tiến độ tốt nghiệp</h3>{data.progress && progress ? <div className="student-results-progress"><div className="student-results-progress-head"><div><strong>{data.progress.curriculum.name}</strong>{data.progress.curriculum.version && <p>Phiên bản: {[data.progress.curriculum.version.versionCode, data.progress.curriculum.version.cohort].filter(Boolean).join(" · ") || "Chưa xác định"}</p>}<p>{number(progress.earnedCredits)} / {number(data.progress.curriculum.totalCreditsRequired)} tín chỉ yêu cầu</p></div><strong className="student-results-percent">{number(percent)}%</strong></div><div className="student-results-progress-track" role="progressbar" aria-label="Tiến độ tốt nghiệp" aria-valuemin={0} aria-valuemax={100} aria-valuenow={typeof percent === "number" ? Math.max(0, Math.min(100, percent)) : undefined}><span style={{ width: `${typeof percent === "number" ? Math.max(0, Math.min(100, percent)) : 0}%` }} /></div><p>Còn lại {number(progress.remainingCredits)} tín chỉ</p>{progress.required && <p>Bắt buộc: {number(progress.required.earnedCredits)} / {number(progress.required.totalCredits)} tín chỉ</p>}{progress.elective && <p>Tự chọn được tính: {number(progress.elective.countedCredits)} / {number(progress.elective.requiredCredits)} tín chỉ</p>}<p>Tiến độ tín chỉ không thay thế các điều kiện tốt nghiệp khác.</p></div> : <p>Chưa có dữ liệu tiến độ tốt nghiệp.</p>}</section>
    <section className="student-results-panel"><h3>GPA theo học kỳ</h3><p>GPA hệ 4 từ các kết quả đã xác nhận.</p>{(() => { const points = [...groups].reverse().map(group => ({ name: group.name, gpa: data.trend?.find(item => item.semesterId === group.key)?.semesterGPA })).filter(item => typeof item.gpa === "number" && Number.isFinite(item.gpa)); return points.length ? <div className="student-results-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={points}><CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" tick={{ fontSize: 11 }} /><YAxis domain={[0, 4]} ticks={[0, 1, 2, 3, 4]} /><Tooltip formatter={value => typeof value === "number" ? value.toFixed(2) : "—"} /><Bar dataKey="gpa" name="GPA học kỳ" fill="#2563eb" maxBarSize={55} /></BarChart></ResponsiveContainer></div> : <div className="student-results-empty">Chưa có dữ liệu GPA theo học kỳ.</div>; })()}</section>
    <section className="student-results-panel"><h3>Kết quả học tập</h3><p>Chỉ hiển thị các lần học đã xác nhận; GPA chính thức được tính từ kết quả đã xác nhận.</p><div className="student-results-filters"><label><span>Tìm môn học</span><input value={search} onChange={event => setSearch(event.target.value)} placeholder="Nhập mã hoặc tên môn học" /></label><label><span>Học kỳ</span><select value={semester} onChange={event => setSemester(event.target.value)}><option value="">Tất cả học kỳ</option>{groups.map(group => <option value={group.key} key={group.key}>{group.name}</option>)}</select></label><label><span>Kết quả</span><select value={result} onChange={event => setResult(event.target.value)}><option value="">Tất cả kết quả</option><option value="passed">Đạt</option><option value="failed">Chưa đạt</option></select></label><label><span>Lần học</span><select value={attempt} onChange={event => setAttempt(event.target.value)}><option value="">Tất cả lần học</option>{[...new Set((data.records ?? []).map(item => item.attemptNumber).filter((value): value is number => typeof value === "number"))].sort((a, b) => a - b).map(value => <option key={value} value={value}>Lần {value}</option>)}</select></label><button type="button" onClick={() => { setSearch(""); setSemester(""); setResult(""); setAttempt(""); }}>Đặt lại bộ lọc</button></div>
    {visible.map(group => { const gpa = data.trend?.find(item => item.semesterId === group.key); return <div className="student-results-semester" key={group.key}><div className="student-results-semester-head"><strong>{group.name}</strong><div><span>GPA học kỳ: <b>{number(gpa?.semesterGPA, true)}</b></span><span>Tín chỉ tính GPA: <b>{number(gpa?.totalCredits)}</b></span></div></div><div className="table-scroll"><table><thead><tr><th>Mã môn</th><th>Môn học</th><th>Tín chỉ</th><th>Điểm thành phần</th><th>Hệ 10</th><th>Hệ 4</th><th>Điểm chữ</th><th>Lần học</th><th>Kết quả</th><th>Chi tiết</th></tr></thead><tbody>{group.records.map(record => <tr key={record._id}><td>{record.subject?.subjectCode ?? "—"}</td><td>{record.subject?.subjectName ?? "—"}</td><td>{number(record.creditsSnapshot)}</td><td>{record.componentScores?.length ? record.componentScores.map((item, index) => <div key={`${item.code ?? item.name ?? "score"}-${index}`}>{item.name ?? item.code ?? "Điểm"}: {number(item.score)}</div>) : "—"}</td><td>{number(record.finalScore10)}</td><td>{number(record.gradePoint4)}</td><td>{record.gradeLetter ?? "—"}</td><td>{number(record.attemptNumber)}</td><td>{record.isPassed == null ? "—" : <span className={`student-results-badge ${record.isPassed ? "passed" : "failed"}`}>{record.isPassed ? "Đạt" : "Chưa đạt"}</span>}</td><td><button type="button" onClick={() => { setAttendance(null); setAttendanceError(""); setSelected(record); }}>Xem chi tiết</button></td></tr>)}</tbody></table></div></div>})}
    {data.records && visible.length === 0 && <div className="student-results-empty">{data.records.length ? "Không tìm thấy kết quả phù hợp với bộ lọc." : "Chưa có kết quả học tập được xác nhận."}</div>}</section>
    <section className="student-results-panel student-results-support"><h3>Hỗ trợ học tập</h3><button type="button" onClick={() => onNavigate("Phân tích học tập")}>Phân tích học tập</button> <button type="button" onClick={() => onNavigate("Kế hoạch học tập")}>Kế hoạch học tập</button></section>
    {selected && <div className="student-results-overlay" onClick={() => setSelected(null)}><div className="student-results-dialog" role="dialog" aria-modal="true" aria-labelledby="student-result-detail" onClick={event => event.stopPropagation()} onKeyDown={event => { if (event.key === "Escape") setSelected(null); }}><h3 id="student-result-detail">Chi tiết kết quả môn học</h3><dl><dt>Môn học</dt><dd>{selected.subject?.subjectCode ?? "—"} · {selected.subject?.subjectName ?? "—"}</dd><dt>Học kỳ</dt><dd>{semesterName(selected)}</dd><dt>Tín chỉ / lần học</dt><dd>{number(selected.creditsSnapshot)} / {number(selected.attemptNumber)}</dd><dt>Điểm hệ 10 / hệ 4 / chữ</dt><dd>{number(selected.finalScore10)} / {number(selected.gradePoint4)} / {selected.gradeLetter ?? "—"}</dd><dt>Kết quả</dt><dd>{selected.isPassed == null ? "Chưa xác định" : selected.isPassed ? "Đạt" : "Chưa đạt"}</dd><dt>Trạng thái</dt><dd>Đã xác nhận</dd><dt>Chuyên cần</dt><dd>{!selectedClassId ? "Chưa có dữ liệu lớp học phần" : attendanceError ? `Không thể tải: ${attendanceError}` : !attendance ? "Đang tải…" : !attendanceSummary ? "Chưa có dữ liệu chuyên cần" : !attendanceSummary.attendanceRequired ? "Không yêu cầu điểm danh" : `Đã hoàn thành ${attendanceSummary.completedSessionCount} buổi · Vắng ${attendanceSummary.absentCount} · Muộn ${attendanceSummary.lateCount} · Có phép ${attendanceSummary.excusedCount}`}</dd><dt>Điểm thành phần</dt><dd>{selected.componentScores?.length ? selected.componentScores.map((item, index) => <div key={index}>{item.name ?? item.code ?? "Điểm"}: {number(item.score)}{item.weight != null ? " · Trọng số " + item.weight + "%" : ""}</div>) : "Chưa có dữ liệu"}</dd></dl><button ref={closeRef} type="button" onClick={() => setSelected(null)}>Đóng</button></div></div>}
  </div>;
}
