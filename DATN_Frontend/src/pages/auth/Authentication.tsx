import { useState } from "react";
import type { FormEvent } from "react";
import { GraduationCap } from "lucide-react";
import { signin, signup } from "../../services/auth";
import type { User } from "../../types";
import { getError } from "../../utils/error";

export default function Authentication({ onDone }: { onDone: (user: User) => void }) {
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState(""); const [password, setPassword] = useState(""); const [confirm, setConfirm] = useState("");
  const [message, setMessage] = useState(""); const [loading, setLoading] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setMessage("");
    if (mode === "signup" && password !== confirm) { setMessage("Xác nhận mật khẩu chưa khớp."); return; }
    setLoading(true);
    try {
      if (mode === "signup") { await signup(email, password); setMode("signin"); setPassword(""); setConfirm(""); setMessage("Đăng ký thành công. Hãy đăng nhập để tiếp tục."); }
      else { onDone(await signin(email, password)); }
    } catch (error) { setMessage(getError(error)); } finally { setLoading(false); }
  }
  return <main className="auth-page"><section className="auth-intro"><div className="brand-mark"><GraduationCap size={30} /></div><p className="eyebrow">CỔNG ĐÀO TẠO</p><h1>Học tập có định hướng, tiến bộ mỗi ngày.</h1><p>Theo dõi kết quả, kế hoạch và các thông báo học vụ ở một nơi.</p></section><section className="auth-card"><div className="auth-tabs"><button className={mode === "signin" ? "active" : ""} onClick={() => { setMode("signin"); setMessage(""); }}>Đăng nhập</button><button className={mode === "signup" ? "active" : ""} onClick={() => { setMode("signup"); setMessage(""); }}>Đăng ký</button></div><h2>{mode === "signin" ? "Chào mừng trở lại" : "Tạo tài khoản sinh viên"}</h2><p className="muted">{mode === "signin" ? "Đăng nhập để tiếp tục vào hệ thống." : "Tài khoản mới mặc định là Sinh viên."}</p><form onSubmit={submit}><label>Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></label><label>Mật khẩu<input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Tối thiểu 8 ký tự" /></label>{mode === "signup" && <label>Xác nhận mật khẩu<input required minLength={8} type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} placeholder="Nhập lại mật khẩu" /></label>}{message && <p className="form-message">{message}</p>}<button className="primary" disabled={loading}>{loading ? "Đang xử lý…" : mode === "signin" ? "Đăng nhập" : "Đăng ký"}</button></form></section></main>;
}
