import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import api from "../../services/api";
import { curriculumError as getError } from "./curriculumError";

type Subject = { _id: string; subjectCode: string; subjectName: string; credits: number; status: string };
type Selection = { isRequired: boolean; semester: string };

export default function CurriculumSubjectPicker({ versionId, subjects, assignedIds, onRefresh }: { versionId: string; subjects: Subject[]; assignedIds: string[]; onRefresh: () => Promise<void> }) {
  const [query, setQuery] = useState(""); const [selected, setSelected] = useState<Record<string, Selection>>({}); const [plans, setPlans] = useState<number[]>([]); const [planError, setPlanError] = useState(""); const [error, setError] = useState(""); const [message, setMessage] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { let live = true; void api.get<{ data: { semesterNumber: number }[] }>(`/curriculum-semester-plans/${versionId}`).then((response) => { if (live) setPlans(response.data.data.map((item) => item.semesterNumber)); }).catch((e) => { if (live) setPlanError(getError(e)); }); return () => { live = false; }; }, [versionId]);
  const available = subjects.filter((s) => s.status === "active" && !assignedIds.includes(s._id));
  const visible = available.filter((s) => `${s.subjectCode} ${s.subjectName}`.toLocaleLowerCase("vi").includes(query.trim().toLocaleLowerCase("vi")));
  const chosen = available.filter((s) => selected[s._id]);
  function toggle(id: string) { setSelected((current) => { const next = { ...current }; if (next[id]) delete next[id]; else next[id] = { isRequired: true, semester: "" }; return next; }); }
  async function add(event: FormEvent) { event.preventDefault(); if (!chosen.length) return; setBusy(true); setError(""); setMessage(""); const succeeded: string[] = []; const failed: string[] = []; for (const subject of chosen) { try { const selection = selected[subject._id]; await api.post(`/curriculums/versions/${versionId}/subjects`, { subject: subject._id, isRequired: selection.isRequired, recommendedSemester: selection.semester ? Number(selection.semester) : null }); succeeded.push(subject._id); } catch (e) { failed.push(`${subject.subjectCode}: ${getError(e)}`); } } setSelected((current) => { const next = { ...current }; succeeded.forEach((id) => delete next[id]); return next; }); if (succeeded.length) setMessage(`Đã thêm ${succeeded.length} môn học.`); if (failed.length) setError(`Không thể thêm ${failed.length} môn: ${failed.join("; ")}`); try { await onRefresh(); } catch (e) { setError((previous) => `${previous} Không thể tải lại danh sách: ${getError(e)}`.trim()); } finally { setBusy(false); } }
  return (
    <form className="curriculum-section curriculum-picker" onSubmit={add}>
      <div className="curriculum-section-heading"><div><h3>Thêm học phần</h3><p>Chọn một hoặc nhiều môn học để thêm vào phiên bản.</p></div></div>
      <label className="curriculum-search">Tìm kiếm học phần
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Nhập mã hoặc tên học phần" />
      </label>
      {planError && <p className="form-message">Không tải được kế hoạch học kỳ: {planError}</p>}
      {!plans.length && !planError && <p className="curriculum-muted">Chưa có kế hoạch học kỳ; bạn có thể để trống học kỳ khuyến nghị.</p>}
      <div className="table-scroll curriculum-table-wrap">
        <table className="curriculum-table curriculum-picker-table">
          <thead><tr><th><span className="sr-only">Chọn</span></th><th>Mã môn</th><th>Tên môn</th><th>Tín chỉ</th><th>Loại môn</th><th>Học kỳ khuyến nghị</th></tr></thead>
          <tbody>{visible.map((subject) => <tr key={subject._id}>
            <td><input className="curriculum-checkbox" type="checkbox" aria-label={`Chọn ${subject.subjectCode} ${subject.subjectName}`} checked={Boolean(selected[subject._id])} onChange={() => toggle(subject._id)} disabled={busy} /></td>
            <td className="curriculum-code">{subject.subjectCode}</td><td>{subject.subjectName}</td><td>{subject.credits}</td>
            <td>{selected[subject._id] ? <select aria-label={`Loại môn ${subject.subjectCode}`} value={selected[subject._id].isRequired ? "required" : "elective"} onChange={(e) => setSelected({ ...selected, [subject._id]: { ...selected[subject._id], isRequired: e.target.value === "required" } })}><option value="required">Bắt buộc</option><option value="elective">Tự chọn</option></select> : "—"}</td>
            <td>{selected[subject._id] ? <select aria-label={`Học kỳ khuyến nghị ${subject.subjectCode}`} value={selected[subject._id].semester} onChange={(e) => setSelected({ ...selected, [subject._id]: { ...selected[subject._id], semester: e.target.value } })}><option value="">Chưa chọn</option>{plans.map((plan) => <option key={plan} value={plan}>Học kỳ {plan}</option>)}</select> : "—"}</td>
          </tr>)}</tbody>
        </table>
        {!visible.length && <p className="curriculum-empty">Không có môn học phù hợp.</p>}
      </div>
      <div className="curriculum-picker-footer"><p>Đã chọn <strong>{chosen.length}</strong> môn · <strong>{chosen.reduce((sum, subject) => sum + subject.credits, 0)}</strong> tín chỉ <span>(chưa lưu)</span></p><button className="primary" disabled={busy || !chosen.length}>{busy ? "Đang lưu…" : "Thêm các môn đã chọn"}</button></div>
      {error && <p className="form-message" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    </form>
  );
}
