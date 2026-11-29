import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import api from "../../services/api";
import { getError } from "../../utils/error";
import CreateStudentForm from "./CreateStudentForm";
import StudentDetail from "./StudentDetail";

type Student = { _id: string; studentCode: string; fullName: string; user?: { email?: string } | null; major?: { name?: string }; administrativeClass?: { classCode?: string; className?: string } | null; cohort?: string; admissionYear?: number; academicStatus?: string };
type StudentResponse = { data: Student[]; total: number; page: number; limit: number };
const statuses: Record<string, string> = { studying: "Đang học", reserved: "Bảo lưu", graduated: "Đã tốt nghiệp", suspended: "Tạm đình chỉ", withdrawn: "Thôi học" };

export default function StudentsPage() {
  const [students, setStudents] = useState<Student[]>([]);
  const [input, setInput] = useState(""); const [search, setSearch] = useState(""); const [page, setPage] = useState(1); const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true); const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false); const [revision, setRevision] = useState(0); const [message, setMessage] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState<string | null>(null);
  useEffect(() => { let active = true; void api.get<StudentResponse>("/students", { params: { page, limit: 20, search } }).then((response) => { if (active) { setStudents(response.data.data); setTotal(response.data.total); setError(""); } }).catch((e) => { if (active) setError(getError(e)); }).finally(() => { if (active) setLoading(false); }); return () => { active = false; }; }, [page, search, revision]);
  function submit(event: FormEvent) { event.preventDefault(); if (search !== input.trim() || page !== 1) { setLoading(true); setPage(1); setSearch(input.trim()); } }
  function changePage(next: number) { setLoading(true); setPage(next); }
  if (selectedStudentId) return <StudentDetail key={selectedStudentId} studentId={selectedStudentId} onBack={() => setSelectedStudentId(null)} />;
  return <section className="academic-panel"><div className="admin-heading"><div><h2>Danh sách sinh viên</h2><p>Hồ sơ sinh viên trong hệ thống · {total} hồ sơ</p></div><button className="primary" onClick={() => { setMessage(""); setShowForm(true); }}>Thêm sinh viên</button></div>{showForm && <CreateStudentForm onClose={() => setShowForm(false)} onCreated={() => { setShowForm(false); setMessage("Đã tạo hồ sơ sinh viên."); setLoading(true); setRevision((value) => value + 1); }} />}{message && <p role="status">{message}</p>}<form onSubmit={submit} className="student-search"><label htmlFor="student-search">Tìm theo mã hoặc họ tên</label><div><input id="student-search" value={input} onChange={(event) => setInput(event.target.value)} placeholder="Nhập mã hoặc họ tên" /><button className="secondary">Tìm kiếm</button></div></form>{loading ? <p>Đang tải dữ liệu…</p> : error ? <p className="form-message" role="alert">{error}</p> : students.length === 0 ? <p>{search ? "Không tìm thấy sinh viên phù hợp." : "Chưa có hồ sơ sinh viên."}</p> : <><div className="table-scroll"><table><thead><tr><th>Mã sinh viên</th><th>Họ tên</th><th>Email</th><th>Lớp hành chính</th><th>Ngành</th><th>Khóa</th><th>Năm nhập học</th><th>Trạng thái</th><th>Thao tác</th></tr></thead><tbody>{students.map((student) => <tr key={student._id}><td>{student.studentCode}</td><td>{student.fullName}</td><td>{student.user?.email ?? "—"}</td><td>{student.administrativeClass?.classCode ?? "Chưa phân lớp"}</td><td>{student.major?.name ?? "—"}</td><td>{student.cohort ?? "—"}</td><td>{student.admissionYear ?? "—"}</td><td>{statuses[student.academicStatus ?? ""] ?? "—"}</td><td><button className="admin-link" onClick={() => setSelectedStudentId(student._id)} aria-label={`Xem thông tin ${student.fullName}`}>Xem thông tin</button></td></tr>)}</tbody></table></div><div className="student-pagination"><button className="secondary" disabled={page <= 1} onClick={() => changePage(page - 1)}>Trang trước</button><span>Trang {page} / {Math.max(1, Math.ceil(total / 20))}</span><button className="secondary" disabled={page * 20 >= total} onClick={() => changePage(page + 1)}>Trang sau</button></div></>}</section>;
}
