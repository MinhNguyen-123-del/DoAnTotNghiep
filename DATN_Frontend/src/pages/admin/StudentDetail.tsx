import { useEffect, useState } from "react";
import api from "../../services/api";
import { getError } from "../../utils/error";
import "./StudentDetail.css";
import StudentAdminActions from "./StudentAdminActions";

type StudentDetailData = {
  studentCode: string; fullName: string; dateOfBirth?: string | null; gender?: string; phone?: string | null; address?: string | null;
  faculty?: { _id?: string; code?: string; name?: string }; major?: { _id?: string; code?: string; name?: string }; cohort?: string; admissionYear?: number; academicStatus?: string;
  user?: { email?: string; status?: string } | null;
  administrativeClass?: { _id?: string; classCode?: string; className?: string } | null;
  curriculum?: { _id?: string; curriculumCode?: string; name?: string } | null;
  curriculumVersion?: { versionCode?: string; name?: string; cohort?: string; totalCreditsRequired?: number } | null;
};
const academicStatuses: Record<string, string> = { studying: "Đang học", reserved: "Bảo lưu", graduated: "Đã tốt nghiệp", suspended: "Tạm đình chỉ", withdrawn: "Thôi học" };
const accountStatuses: Record<string, string> = { active: "Đang hoạt động", inactive: "Ngừng hoạt động", locked: "Đã khóa" };
const genders: Record<string, string> = { male: "Nam", female: "Nữ", other: "Khác" };
function display(value: string | number | null | undefined) { return value === null || value === undefined || value === "" ? "Chưa cập nhật" : value; }
function joined(code?: string, name?: string) { return [code, name].filter(Boolean).join(" · ") || "Chưa cập nhật"; }

export default function StudentDetail({ studentId, onBack }: { studentId: string; onBack: () => void }) {
  const [revision, setRevision] = useState(0); const [student, setStudent] = useState<StudentDetailData | null>(null); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { let live = true; void api.get<{ data: StudentDetailData }>(`/students/${studentId}`).then((response) => { if (live) setStudent(response.data.data); }).catch((err) => { if (live) setError(getError(err)); }).finally(() => { if (live) setLoading(false); }); return () => { live = false; }; }, [studentId, revision]);
  const date = student?.dateOfBirth ? new Date(student.dateOfBirth) : null;
  return <section className="academic-panel student-detail"><button className="admin-link student-back" onClick={onBack}>← Quay lại danh sách</button>{loading ? <p>Đang tải hồ sơ…</p> : error ? <p className="form-message" role="alert">{error}</p> : student && <><div className="student-detail-heading"><div><h2>{student.fullName}</h2><p>{student.studentCode}</p></div><span className="student-status">{academicStatuses[student.academicStatus ?? ""] ?? "Chưa cập nhật"}</span></div><StudentAdminActions key={`${studentId}-${revision}`} studentId={studentId} student={student} onUpdated={() => setRevision(value => value + 1)} /><div className="student-detail-sections"><section><h3>Thông tin cá nhân</h3><dl><div><dt>Email</dt><dd>{display(student.user?.email)}</dd></div><div><dt>Ngày sinh</dt><dd>{date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("vi-VN", { timeZone: "UTC" }) : "Chưa cập nhật"}</dd></div><div><dt>Giới tính</dt><dd>{genders[student.gender ?? ""] ?? "Chưa cập nhật"}</dd></div><div><dt>Số điện thoại</dt><dd>{display(student.phone)}</dd></div><div><dt>Địa chỉ</dt><dd>{display(student.address)}</dd></div><div><dt>Trạng thái tài khoản</dt><dd>{accountStatuses[student.user?.status ?? ""] ?? "Chưa cập nhật"}</dd></div></dl></section><section><h3>Thông tin đào tạo</h3><dl><div><dt>Lớp hành chính</dt><dd>{student.administrativeClass ? joined(student.administrativeClass.classCode, student.administrativeClass.className) : "Chưa phân lớp"}</dd></div><div><dt>Khóa</dt><dd>{display(student.cohort)}</dd></div><div><dt>Năm nhập học</dt><dd>{display(student.admissionYear)}</dd></div><div><dt>Khoa</dt><dd>{joined(student.faculty?.code, student.faculty?.name)}</dd></div><div><dt>Ngành</dt><dd>{joined(student.major?.code, student.major?.name)}</dd></div><div><dt>Chương trình đào tạo</dt><dd>{joined(student.curriculum?.curriculumCode, student.curriculum?.name)}</dd></div><div><dt>Phiên bản chương trình</dt><dd>{joined(student.curriculumVersion?.versionCode, student.curriculumVersion?.name)}</dd></div><div><dt>Tín chỉ yêu cầu tốt nghiệp</dt><dd>{display(student.curriculumVersion?.totalCreditsRequired)}</dd></div></dl></section></div></>}</section>;
}
