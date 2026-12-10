import api from "./api";
export type AssignmentFile={fileId:string;originalName:string;size:number};
export async function downloadAssignmentFile(taskId:string,file:AssignmentFile){const r=await api.get(`/study-plans/assignments/${taskId}/files/${file.fileId}`,{responseType:"blob"});const url=URL.createObjectURL(r.data as Blob);const a=document.createElement("a");a.href=url;a.download=file.originalName;a.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
export function filesForm(files:File[],note?:string){const form=new FormData();files.forEach(file=>form.append("files",file));if(note!==undefined)form.append("note",note);return form;}
