import { useEffect, useState } from "react";
import api from "../../services/api";
import { getError } from "../../utils/error";
import AdminGradeManagement from "./AdminGradeManagement";
import AdminAcademicLookup from "./AdminAcademicLookup";
import AdminAcademicAlerts from "./AdminAcademicAlerts";
import "./AdminPages.css";
type Dashboard={academicRecords:{byStatus:Record<string,number>};alerts:{studentsAtRisk:number}};
type Tab="grades"|"lookup"|"alerts";
const tabs:Record<Tab,string>={grades:"Quản lý điểm",lookup:"Tra cứu sinh viên",alerts:"Cảnh báo học vụ"};
export default function AdminAcademicPage(){const [tab,setTab]=useState<Tab>("grades");const [data,setData]=useState<Dashboard|null>(null);const [error,setError]=useState("");const [loading,setLoading]=useState(true);const [revision,setRevision]=useState(0);
 useEffect(()=>{const controller=new AbortController();api.get<{data:Dashboard}>("/admin/dashboard",{signal:controller.signal}).then(r=>{setData(r.data.data);setError("");}).catch(e=>{if(!controller.signal.aborted){setData(null);setError(getError(e));}}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});return()=>controller.abort();},[revision]);
 return <div className="admin-page"><section className="academic-panel"><h2>Quản lý học tập</h2><p>Theo dõi kết quả học tập và quản lý điểm sinh viên</p>{error&&<p className="form-message" role="alert">Không tải được thống kê: {error}</p>}<div className="admin-stats">{([["Điểm chờ xác nhận",data?.academicRecords.byStatus.pending],["Điểm đã xác nhận",data?.academicRecords.byStatus.confirmed],["Điểm bị từ chối",data?.academicRecords.byStatus.rejected],["Sinh viên có cảnh báo",data?.alerts.studentsAtRisk]] as const).map(([label,value])=><div key={label} className="admin-stat"><span>{label}</span><strong>{loading?"…":value??"—"}</strong></div>)}</div><div className="admin-tabs">{(Object.entries(tabs) as [Tab,string][]).map(([key,label])=><button key={key} className={tab===key?"secondary":"admin-link"} onClick={()=>setTab(key)}>{label}</button>)}</div></section>{tab==="grades"?<AdminGradeManagement onUpdated={()=>setRevision(n=>n+1)}/>:tab==="lookup"?<AdminAcademicLookup/>:<AdminAcademicAlerts/>}</div>;
}
