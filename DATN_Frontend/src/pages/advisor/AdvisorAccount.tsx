import {useEffect,useState} from 'react';
import api from '../../services/api';
import type {ApiResponse} from '../../types';
import {advisorApi} from './advisor.api';
import type {AdvisorClass,AdvisorProfile} from './advisor.types';
import {getError} from '../../utils/error';
import './Advisor.css';
type Auth={email:string;role:string;status:string;isVerified?:boolean;staffVerified?:boolean};
export default function AdvisorAccount(){
 const [auth,setAuth]=useState<Auth|null>(null);const [profile,setProfile]=useState<AdvisorProfile|null>(null);const [classes,setClasses]=useState<AdvisorClass[]|null>(null);const [errors,setErrors]=useState<string[]>([]);const [reload,setReload]=useState(0);const [loading,setLoading]=useState(true);
 useEffect(()=>{let active=true;Promise.allSettled([api.get<ApiResponse<Auth>>('/auth/me'),advisorApi.profile(),advisorApi.classes()]).then(r=>{if(!active)return;setAuth(r[0].status==='fulfilled'?r[0].value.data.data:null);setProfile(r[1].status==='fulfilled'?r[1].value:null);setClasses(r[2].status==='fulfilled'?r[2].value:null);setErrors(r.flatMap((x,i)=>x.status==='rejected'?[`${['Tài khoản','Khoa phụ trách','Lớp phụ trách'][i]}: ${getError(x.reason)}`]:[]));setLoading(false);});return()=>{active=false;};},[reload]);
 const verified=(x:boolean|undefined)=>x===undefined?'Chưa có dữ liệu':x?'Đã xác minh':'Chưa xác minh';
 return <div className="advisor-page"><div className="advisor-toolbar"><h2>Tài khoản cố vấn</h2><button onClick={()=>{setLoading(true);setReload(x=>x+1);}}>Tải lại</button></div>{errors.map(e=><p key={e} className="advisor-error">{e}</p>)}{loading?<p>Đang tải tài khoản…</p>:<><section className="advisor-panel"><dl className="advisor-profile">{[['Email',auth?.email],['Vai trò',auth?.role==='advisor'?'Cố vấn học tập':auth?.role],['Khoa phụ trách',profile?.faculty?.name],['Xác minh nhân sự',verified(auth?.staffVerified)],['Xác thực email',verified(auth?.isVerified)],['Trạng thái',({active:'Đang hoạt động',inactive:'Ngừng hoạt động',locked:'Đã khóa'} as Record<string,string>)[auth?.status??'']]].map(([key,val])=><div key={key}><dt>{key}</dt><dd>{val??'Chưa có dữ liệu'}</dd></div>)}</dl></section><section className="advisor-panel"><h3>Lớp hành chính phụ trách</h3>{classes===null?<p>Không tải được danh sách lớp.</p>:classes.length?classes.map(c=><div className="advisor-item" key={c._id}><strong>{c.classCode}</strong><p>{c.className} · {c.cohort??'Chưa rõ khóa'}</p></div>):<p>Chưa có lớp được phân công.</p>}</section></>}</div>;
}
