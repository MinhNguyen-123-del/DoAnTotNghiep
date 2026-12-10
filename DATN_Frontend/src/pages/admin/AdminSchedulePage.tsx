import { useState } from "react";
import AdminRoomsPage from "./AdminRoomsPage";
import AdminExamPage from "./AdminExamPage";
import "./AdminPages.css";
export default function AdminSchedulePage(){const [tab,setTab]=useState<"rooms"|"exams">("rooms");return <div className="admin-page"><section className="academic-panel"><h2>Lịch & phòng học</h2><p>Quản lý cơ sở vật chất và tổ chức lịch thi</p><div className="admin-tabs"><button className={tab==="rooms"?"secondary":"admin-link"} onClick={()=>setTab("rooms")}>Phòng học</button><button className={tab==="exams"?"secondary":"admin-link"} onClick={()=>setTab("exams")}>Lịch thi</button></div></section>{tab==="rooms"?<AdminRoomsPage/>:<AdminExamPage/>}</div>;}
