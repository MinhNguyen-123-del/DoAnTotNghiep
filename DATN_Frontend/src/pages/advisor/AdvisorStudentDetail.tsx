import AdvisorAcademic from './AdvisorAcademic';
import AdvisorCurriculum from './AdvisorCurriculum';
import AdvisorAlerts from './AdvisorAlerts';
import AdvisorPlans from './AdvisorPlans';
import Consultation from '../../components/consultation/Consultation';
import type { AdvisorStudent } from './advisor.types';
import { statuses } from './advisor.types';

type Props={student:AdvisorStudent;section:'profile'|'academic'|'curriculum'|'alerts'|'plans'|'review'|'consult';onSection:(section:'profile'|'academic'|'curriculum'|'alerts'|'plans'|'review'|'consult')=>void;onClose:()=>void};
export default function AdvisorStudentDetail({student,section,onSection,onClose}:Props){
 return <section className="advisor-panel advisor-detail"><div className="advisor-toolbar"><div><h3>{student.fullName}</h3><p>{student.studentCode} · {student.classCode??'Chưa xác định lớp'}</p></div><button onClick={onClose}>Quay lại danh sách</button></div><div className="advisor-tabs">{([['profile','Hồ sơ'],['academic','Kết quả học tập'],['curriculum','Chương trình đào tạo'],['alerts','Cảnh báo'],['plans','Kế hoạch học tập'],['review','Duyệt học phần'],['consult','Tư vấn']] as const).map(([id,label])=><button className={section===id?'active':''} onClick={()=>onSection(id)} key={id}>{label}</button>)}</div>
 {section==='profile'&&<dl className="advisor-profile">{[['Mã sinh viên',student.studentCode],['Họ và tên',student.fullName],['Khoa',student.faculty?.name],['Ngành',student.major?.name],['Lớp hành chính',student.className||student.classCode],['Khóa tuyển sinh',student.cohort],['Năm nhập học',student.admissionYear],['Trạng thái',statuses[student.academicStatus??'']]].map(([key,value])=><div key={key}><dt>{key}</dt><dd>{value??'Chưa cập nhật'}</dd></div>)}</dl>}
 {section==='academic'&&<AdvisorAcademic key={student._id} studentId={student._id} onSection={onSection}/>}
 {section==='curriculum'&&<AdvisorCurriculum key={student._id} studentId={student._id}/>}
 {section==='alerts'&&<AdvisorAlerts key={student._id} studentId={student._id}/>}
 {(section==='plans'||section==='review')&&<AdvisorPlans key={`${student._id}-${section}`} studentId={student._id} mode={section}/>} 
 {section==='consult'&&<Consultation studentId={student._id} role="advisor"/>}
 </section>;
}
