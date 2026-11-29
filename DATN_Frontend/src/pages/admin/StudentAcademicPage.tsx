import { useState } from "react";
import type { FormEvent } from "react";
import api from "../../services/api";
import { getError } from "../../utils/error";
import AcademicPage from "../academic/AcademicPage";

type Student = { _id: string; studentCode: string; fullName: string };
export default function StudentAcademicPage() {
  const [query, setQuery] = useState(""); const [students, setStudents] = useState<Student[]>([]); const [id, setId] = useState(""); const [error, setError] = useState(""); const [searched, setSearched] = useState(false);
  async function search(event: FormEvent) { event.preventDefault(); setError(""); setId(""); try { const result = await api.get<{ data: Student[] }>("/students", { params: { search: query, limit: 20 } }); setStudents(result.data.data); setSearched(true); } catch (e) { setError(getError(e)); } }
  return <><section className="academic-panel"><h2>Tra cứu học tập sinh viên</h2><form className="student-search" onSubmit={search}><label>Mã hoặc họ tên<input value={query} onChange={(e) => setQuery(e.target.value)} required /></label><button className="secondary">Tìm sinh viên</button></form>{error && <p className="form-message">{error}</p>}{searched && students.length === 0 && <p>Không tìm thấy sinh viên.</p>}{students.map((student) => <button className="admin-link" key={student._id} onClick={() => setId(student._id)}>{student.studentCode} · {student.fullName}</button>)}</section>{id && <AcademicPage key={id} studentId={id} />}</>;
}
