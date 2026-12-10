import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import api from "../../services/api";
import { getError } from "../../utils/error";
import AcademicPage from "../academic/AcademicPage";
import AdminStudentPicker from "./AdminStudentPicker";
import type { StudentOption } from "./AdminStudentPicker";

type Profile={studentCode:string;fullName:string;cohort?:string;faculty?:{name?:string};major?:{name?:string};administrativeClass?:{classCode?:string;className?:string}|null;user?:{email?:string}|null};
type Trend={trend:{semesterId:string;semesterName:string|null;semesterGPA:number|null}[]};
function StudentInformation({id}:{id:string}){const [profile,setProfile]=useState<Profile|null>(null);const [trend,setTrend]=useState<Trend|null>(null);const [profileError,setProfileError]=useState("");const [trendError,setTrendError]=useState("");const [loading,setLoading]=useState(true);
 useEffect(()=>{const controller=new AbortController();Promise.allSettled([api.get<{data:Profile}>(`/students/${id}`,{signal:controller.signal}),api.get<{data:Trend}>(`/analytics/students/${id}/gpa-trend`,{signal:controller.signal})]).then(([p,t])=>{if(controller.signal.aborted)return;if(p.status==="fulfilled")setProfile(p.value.data.data);else setProfileError(getError(p.reason));if(t.status==="fulfilled")setTrend(t.value.data.data);else setTrendError(getError(t.reason));setLoading(false);});return()=>controller.abort();},[id]);
 return <>{loading?<p>Đang tải hồ sơ và biểu đồ…</p>:<>{profileError&&<p className="form-message" role="alert">Không tải được hồ sơ: {profileError}</p>}{profile&&<section className="academic-panel"><h3>Hồ sơ sinh viên</h3><p>{profile.studentCode} · {profile.fullName} · {profile.user?.email??"Chưa có email"}</p><p>Khoa: {profile.faculty?.name??"Chưa cập nhật"} · Ngành: {profile.major?.name??"Chưa cập nhật"} · Lớp: {profile.administrativeClass?.classCode??"Chưa phân lớp"} · Khóa: {profile.cohort??"—"}</p></section>}{trendError&&<p className="form-message" role="alert">Không tải được biểu đồ GPA: {trendError}</p>}{trend&&<section className="academic-panel"><h3>GPA theo học kỳ</h3>{trend.trend.some(x=>x.semesterGPA!==null)?<div className="admin-chart-body"><ResponsiveContainer width="100%" height="100%"><BarChart data={trend.trend}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="semesterName"/><YAxis domain={[0,4]}/><Tooltip/><Bar dataKey="semesterGPA" name="GPA hệ 4" fill="#2563eb"/></BarChart></ResponsiveContainer></div>:<p>Chưa có GPA học kỳ để hiển thị.</p>}</section>}</>}<AcademicPage studentId={id}/></>;
}
export default function AdminAcademicLookup(){const [selected,setSelected]=useState<StudentOption|null>(null);return <div className="admin-page"><section className="academic-panel"><h2>Tra cứu học tập sinh viên</h2><AdminStudentPicker onSelect={setSelected}/></section>{selected&&<StudentInformation key={selected._id} id={selected._id}/>}</div>;}
