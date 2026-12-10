import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { io } from "socket.io-client";
import { ACCESS_TOKEN_KEY } from "../../services/api";
import "./PrivateChat.css";

type Message = { content: string; at: string; mine: boolean };
type Reply = { ok: boolean; error?: string; online?: boolean; at?: string };
export default function PrivateChat({ studentId }: { studentId: string }) {
 const [open,setOpen]=useState(false),[connected,setConnected]=useState(false),[online,setOnline]=useState(false),[typing,setTyping]=useState(false),[text,setText]=useState(""),[messages,setMessages]=useState<Message[]>([]),[error,setError]=useState(""),[unread,setUnread]=useState(0);
 const socket=useRef<ReturnType<typeof io>|null>(null),opened=useRef(false),typingTimer=useRef<number|undefined>(undefined),history=useRef<HTMLDivElement>(null);
 useEffect(()=>{opened.current=open;},[open]);
 useEffect(()=>{
  const token=localStorage.getItem(ACCESS_TOKEN_KEY);if(!token)return;
  const base=(import.meta.env.VITE_API_URL??"http://localhost:5000/api").replace(/\/api\/?$/,"");
  const client=io(base,{auth:{token},autoConnect:true});socket.current=client;
  client.on("connect",()=>{setError("");client.emit("join-private",{studentId},(reply:Reply)=>{if(reply.ok){setConnected(true);setOnline(!!reply.online);}else{setConnected(false);setError(reply.error??"Không thể mở trò chuyện.");}});});
  client.on("disconnect",()=>{setConnected(false);setOnline(false);setTyping(false);});
  client.on("connect_error",()=>{setConnected(false);setError("Không thể kết nối; hệ thống đang thử lại.");});
  client.on("presence",(value:{online:boolean})=>setOnline(value.online));
  client.on("typing",(value:{typing:boolean})=>{setTyping(value.typing);window.clearTimeout(typingTimer.current);if(value.typing)typingTimer.current=window.setTimeout(()=>setTyping(false),2500);});
  client.on("private-message",(value:{content:string;at:string})=>{setMessages(items=>[...items,{...value,mine:false}]);if(!opened.current)setUnread(n=>n+1);});
  return()=>{window.clearTimeout(typingTimer.current);client.disconnect();socket.current=null;};
 },[studentId]);
 useEffect(()=>{if(open&&history.current)history.current.scrollTop=history.current.scrollHeight;},[messages,open]);
 function send(){const value=text.trim();if(!value||!connected||!socket.current)return;socket.current.timeout(5000).emit("private-message",{studentId,content:value},(err:Error|null,result:Reply)=>{if(err||!result?.ok){setError(result?.error??"Không thể gửi; hãy thử lại.");return;}setMessages(items=>[...items,{content:value,at:result.at??new Date().toISOString(),mine:true}]);setText(current=>current===value?"":current);setError(result.online?"":"Người nhận đang ngoại tuyến; tin nhắn không được lưu hoặc chuyển sau.");});}
 function key(e:KeyboardEvent<HTMLTextAreaElement>){if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send();}}
 return <div className="private-chat"><button type="button" className="secondary" onClick={()=>{setOpen(v=>!v);setUnread(0);}}>Nhắn tin riêng{unread?` (${unread} mới)`:""}</button>{open&&<section className="private-chat-window" aria-label="Nhắn tin riêng"><header><div><strong>Nhắn tin riêng</strong><small>{!connected?"Đang kết nối lại…":online?"Đang trực tuyến":"Ngoại tuyến"}</small></div><button type="button" onClick={()=>setOpen(false)}>Đóng</button></header><p className="private-chat-info">Tin nhắn chỉ tồn tại trong phiên đang kết nối.</p><div className="private-chat-history" ref={history}>{messages.map((m,i)=><div className={m.mine?"private-chat-mine":"private-chat-theirs"} key={i}><span>{m.content}</span><small>{new Date(m.at).toLocaleTimeString("vi-VN",{hour:"2-digit",minute:"2-digit"})}</small></div>)}{typing&&<small>Đang nhập…</small>}</div>{error&&<p role="status" className="private-chat-error">{error}</p>}<div className="private-chat-compose"><textarea maxLength={2000} value={text} onChange={e=>{setText(e.target.value);socket.current?.emit("typing",{studentId,typing:!!e.target.value});}} onKeyDown={key} placeholder="Nhập tin nhắn"/><button type="button" className="primary" disabled={!connected||!text.trim()} onClick={send}>Gửi</button></div><small>Enter để gửi · Shift + Enter để xuống dòng</small></section>}</div>;
}
