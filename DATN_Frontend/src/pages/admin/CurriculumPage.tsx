import { useEffect, useState } from "react";
import api from "../../services/api";
import { getError } from "../../utils/error";
import { CurriculumActions, VersionActions, VersionSubjectActions } from "./CurriculumActions";
import CurriculumSubjectPicker from "./CurriculumSubjectPicker";
import "./CurriculumPage.css";

type Curriculum = { _id: string; curriculumCode: string; name: string; major?: { name?: string } | null };
type Version = { _id: string; versionCode: string; name: string; cohort: string; status: string; totalCreditsRequired: number };
type Subject = { _id: string; subjectCode: string; subjectName: string; credits: number; status: string };
type VersionDetail = Version & { subjects: { _id: string; subject: Subject | null; credits: number; isRequired: boolean; recommendedSemester?: number | null }[]; creditSummary: { totalListedCredits: number; requiredCredits: number; electiveCredits: number; totalCreditsRequired: number; creditDifference: number } };
const statusLabels: Record<string, string> = { draft: "Bản nháp", active: "Đang áp dụng", retired: "Ngừng áp dụng", archived: "Lưu trữ" };

export default function CurriculumPage() {
  const [programs, setPrograms] = useState<Curriculum[]>([]); const [versions, setVersions] = useState<Version[]>([]); const [subjects, setSubjects] = useState<Subject[]>([]);
  const [programId, setProgramId] = useState(""); const [versionId, setVersionId] = useState(""); const [detail, setDetail] = useState<VersionDetail | null>(null);
  const [error, setError] = useState(""); const [loading, setLoading] = useState(true); const [message, setMessage] = useState(""); const [semesterOptions, setSemesterOptions] = useState<number[]>([]);
  useEffect(() => { let live = true; void Promise.all([api.get<{ data: Curriculum[] }>("/curriculums"), api.get<{ data: Subject[] }>("/curriculums/subjects")]).then(([programResponse, subjectResponse]) => { if (live) { setPrograms(programResponse.data.data); setSubjects(subjectResponse.data.data); } }).catch((e) => { if (live) setError(getError(e)); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, []);
  useEffect(() => { if (!programId) return; let live = true; void api.get<{ data: Version[] }>("/curriculums/versions", { params: { curriculum: programId } }).then((r) => { if (live) setVersions(r.data.data); }).catch((e) => { if (live) setError(getError(e)); }); return () => { live = false; }; }, [programId]);
  useEffect(() => { if (!versionId) return; let live = true; void api.get<{ data: VersionDetail }>(`/curriculums/versions/${versionId}`).then((r) => { if (live) setDetail(r.data.data); }).catch((e) => { if (live) setError(getError(e)); }); return () => { live = false; }; }, [versionId]);
  useEffect(() => { if (!versionId) return; let live = true; void api.get<{ data: { semesterNumber: number }[] }>(`/curriculum-semester-plans/${versionId}`).then((r) => { if (live) setSemesterOptions(r.data.data.map((item) => item.semesterNumber)); }).catch((e) => { if (live) setError(getError(e)); }); return () => { live = false; }; }, [versionId]);
  async function refresh() { const list = await api.get<{ data: Curriculum[] }>("/curriculums"); setPrograms(list.data.data); if (programId) { const v = await api.get<{ data: Version[] }>("/curriculums/versions", { params: { curriculum: programId } }); setVersions(v.data.data); } if (versionId) { const d = await api.get<{ data: VersionDetail }>(`/curriculums/versions/${versionId}`); setDetail(d.data.data); } }
  const issues = !detail ? [] : [
    ...(detail.totalCreditsRequired <= 0 ? ["Tín chỉ yêu cầu tốt nghiệp phải lớn hơn 0."] : []),
    ...(!detail.subjects.length ? ["Chưa có môn học."] : []),
    ...(detail.subjects.some((item) => !item.subject || item.subject.status !== "active") ? ["Có môn đã ngừng hoạt động hoặc không còn tồn tại."] : []),
    ...(detail.creditSummary.totalListedCredits < detail.totalCreditsRequired ? ["Tổng tín chỉ môn học chưa đủ yêu cầu tốt nghiệp."] : []),
    ...(detail.creditSummary.requiredCredits > detail.totalCreditsRequired ? ["Tín chỉ bắt buộc vượt yêu cầu tốt nghiệp."] : []),
  ];
  const progress = detail && detail.totalCreditsRequired > 0 ? Math.min(100, Math.max(0, detail.creditSummary.totalListedCredits / detail.totalCreditsRequired * 100)) : 0;
  return (
    <section className="curriculum-dashboard">
      <div className="curriculum-toolbar">
        <div><h2>Chương trình đào tạo</h2><p>Quản lý chương trình, phiên bản và học phần.</p></div>
        <CurriculumActions programId={programId} programName={programs.find((p) => p._id === programId)?.name ?? ""} onRefresh={refresh} />
      </div>
      {error && <p className="form-message" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {loading ? <p>Đang tải…</p> : (
        <>
          <div className="curriculum-filters">
            <label>Chương trình
              <select value={programId} onChange={(e) => { setProgramId(e.target.value); setVersions([]); setVersionId(""); setDetail(null); setError(""); }}>
                <option value="">Chọn chương trình</option>
                {programs.map((p) => <option key={p._id} value={p._id}>{p.curriculumCode} · {p.name}{p.major?.name ? ` · ${p.major.name}` : ""}</option>)}
              </select>
            </label>
            {programId && <label>Phiên bản
              <select value={versionId} onChange={(e) => { setVersionId(e.target.value); setDetail(null); setError(""); setMessage(""); }}>
                <option value="">Chọn phiên bản</option>
                {versions.map((v) => <option key={v._id} value={v._id}>{v.versionCode} · {v.cohort} · {statusLabels[v.status] ?? v.status}</option>)}
              </select>
            </label>}
          </div>
          {programId && versions.length === 0 && <p className="curriculum-muted">Chưa có phiên bản cho chương trình này.</p>}
          {detail && (
            <>
              <div className="curriculum-version-header">
                <div><h3>{detail.name}</h3><p>{detail.versionCode} · {detail.cohort}</p></div>
                <span className={`curriculum-status curriculum-status--${detail.status}`}>{statusLabels[detail.status] ?? detail.status}</span>
              </div>
              <div className="curriculum-metrics">
                <div><span>Yêu cầu tốt nghiệp</span><strong>{detail.totalCreditsRequired} <small>tín chỉ</small></strong></div>
                <div><span>Tín chỉ môn học</span><strong>{detail.creditSummary.totalListedCredits} <small>tín chỉ</small></strong></div>
                <div><span>Học phần</span><strong>{detail.subjects.length} <small>môn</small></strong></div>
                <div><span>Chênh lệch</span><strong>{detail.creditSummary.creditDifference > 0 ? "+" : ""}{detail.creditSummary.creditDifference} <small>tín chỉ</small></strong></div>
              </div>
              <div className="curriculum-progress">
                <div className="curriculum-progress-heading"><span>Tiến độ xây dựng chương trình</span><strong>{Math.round(progress)}%</strong></div>
                <progress max="100" value={progress} aria-label="Tín chỉ môn học so với yêu cầu tốt nghiệp" />
                <p>Bắt buộc: {detail.creditSummary.requiredCredits} tín chỉ · Tự chọn: {detail.creditSummary.electiveCredits} tín chỉ. Tổng môn học có thể vượt yêu cầu do có môn tự chọn.</p>
              </div>
              <VersionActions key={`${detail._id}-${detail.totalCreditsRequired}`} version={detail} onRefresh={refresh} issues={issues} />
              {detail.status === "draft" ? <CurriculumSubjectPicker key={versionId} versionId={versionId} subjects={subjects} assignedIds={detail.subjects.flatMap((item) => item.subject ? [item.subject._id] : [])} onRefresh={refresh} /> : <p className="curriculum-muted">Chỉ phiên bản bản nháp có thể thêm môn học.</p>}
              <section className="curriculum-section">
                <div className="curriculum-section-heading"><div><h3>Học phần trong chương trình</h3><p>Danh sách học phần đã lưu trong phiên bản.</p></div><span className="curriculum-count">{detail.subjects.length} học phần</span></div>
                {detail.subjects.length ? <div className="table-scroll curriculum-table-wrap"><table className="curriculum-table"><thead><tr><th>Mã môn</th><th>Tên môn</th><th>Tín chỉ</th><th>Loại môn</th><th>Học kỳ khuyến nghị</th>{detail.status === "draft" && <th>Thao tác</th>}</tr></thead><tbody>{detail.subjects.map((item) => <tr key={item._id}><td className="curriculum-code">{item.subject?.subjectCode ?? "—"}</td><td>{item.subject?.subjectName ?? "Không tìm thấy môn"}</td><td>{item.credits}</td><td><span className="curriculum-type">{item.isRequired ? "Bắt buộc" : "Tự chọn"}</span></td><td>{item.recommendedSemester ? `Học kỳ ${item.recommendedSemester}` : "Chưa chọn"}</td>{detail.status === "draft" && <td><VersionSubjectActions versionId={versionId} entry={item} onRefresh={refresh} semesterOptions={semesterOptions} /></td>}</tr>)}</tbody></table></div> : <p className="curriculum-empty">Phiên bản chưa có môn học.</p>}
              </section>
            </>
          )}
        </>
      )}
    </section>
  );
}
