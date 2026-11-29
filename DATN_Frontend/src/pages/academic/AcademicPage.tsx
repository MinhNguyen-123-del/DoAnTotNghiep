import { useEffect, useState } from "react";
import type { AxiosError } from "axios";
import api from "../../services/api";

type RecordItem = { _id: string; subject?: { subjectCode?: string; subjectName?: string; credits?: number }; semester?: { semesterName?: string; academicYear?: string }; finalScore10?: number; creditsSnapshot?: number; gradePoint4?: number; isPassed?: boolean; attemptNumber?: number };
type Summary = { academic: { gpa: number | null; earnedCredits: number; passedSubjects: number; failedSubjects: number } };
type Progress = { curriculum: { name: string; totalCreditsRequired: number }; progress: { remainingCredits: number; progressPercentage: number; earnedCredits: number } };
type Response<T> = { data: T };

export default function AcademicPage({ studentId }: { studentId?: string }) {
  const [records, setRecords] = useState<RecordItem[]>([]); const [summary, setSummary] = useState<Summary | null>(null); const [progress, setProgress] = useState<Progress | null>(null); const [error, setError] = useState(""); const [progressError, setProgressError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { let cancelled = false; async function load() { try {
    const id = studentId ?? (await api.get<Response<{ _id: string }>>("/students/me")).data.data._id;
    const results = await Promise.allSettled([api.get<Response<Summary>>(`/academic/students/${id}/summary`), api.get<Response<RecordItem[]>>(`/academic/students/${id}/records`), api.get<Response<Progress>>(`/academic/students/${id}/progress`)]);
    if (cancelled) return;
    if (results[0].status === "fulfilled") setSummary(results[0].value.data.data); else setError("Không thể tải tổng quan học tập.");
    if (results[1].status === "fulfilled") setRecords(results[1].value.data.data); else setError("Không thể tải kết quả học tập. Vui lòng kiểm tra quyền truy cập hoặc thử lại.");
    if (results[2].status === "fulfilled") setProgress(results[2].value.data.data); else setProgressError("Chưa có đủ dữ liệu chương trình đào tạo để tính tiến độ.");
  } catch (e) { if (!cancelled) setError((e as AxiosError<{ message?: string }>).response?.data?.message ?? "Không thể kết nối máy chủ."); } finally { if (!cancelled) setLoading(false); } } void load(); return () => { cancelled = true; }; }, [studentId]);
  if (loading) return <div className="empty">Đang tải dữ liệu học tập…</div>;
  return <div className="academic-page"><h2>Kết quả & tiến độ học tập</h2><p className="muted">Dữ liệu học tập chính thức đã được xác nhận.</p>{error && <div className="notice">{error}</div>}{summary && <div className="academic-stats"><div>GPA hệ 4<strong>{summary.academic.gpa ?? "—"}</strong></div><div>Tín chỉ tích lũy<strong>{summary.academic.earnedCredits}</strong></div><div>Môn đạt<strong>{summary.academic.passedSubjects}</strong></div><div>Môn chưa đạt<strong>{summary.academic.failedSubjects}</strong></div></div>}<section className="academic-panel"><h2>Tiến độ đào tạo</h2>{progress ? <><p>{progress.curriculum.name}</p><p>{progress.progress.earnedCredits} / {progress.curriculum.totalCreditsRequired} tín chỉ · Còn {progress.progress.remainingCredits} tín chỉ</p><progress max="100" value={progress.progress.progressPercentage} /> <strong>{progress.progress.progressPercentage}%</strong></> : <p>{progressError}</p>}</section><section className="academic-panel"><h2>Kết quả học tập</h2><p>Các lần học đã xác nhận</p><div className="table-scroll"><table><thead><tr><th>Học kỳ</th><th>Mã môn</th><th>Môn học</th><th>Tín chỉ</th><th>Điểm 10</th><th>Điểm 4</th><th>Lần học</th><th>Kết quả</th></tr></thead><tbody>{records.map((record) => <tr key={record._id}><td>{record.semester?.semesterName ?? "—"}</td><td>{record.subject?.subjectCode ?? "—"}</td><td>{record.subject?.subjectName ?? "—"}</td><td>{record.creditsSnapshot ?? "—"}</td><td>{record.finalScore10 ?? "—"}</td><td>{record.gradePoint4 ?? "—"}</td><td>{record.attemptNumber ?? "—"}</td><td>{record.isPassed == null ? "—" : record.isPassed ? "Đạt" : "Chưa đạt"}</td></tr>)}</tbody></table></div>{records.length === 0 && !error && <p>Chưa có kết quả học tập được xác nhận.</p>}</section></div>;
}
