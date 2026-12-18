
import { useState } from "react";
import type { FormEvent } from "react";
import { GraduationCap } from "lucide-react";
import { signin } from "../../services/auth";
import type { User } from "../../types";
import { getError } from "../../utils/error";

export default function Authentication({
  onDone,
}: {
  onDone: (user: User) => void;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setMessage("");
    setLoading(true);

    try {
      onDone(await signin(email, password));
    } catch (error) {
      setMessage(getError(error));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="auth-page">
      <section className="auth-intro">
        <div className="brand-mark">
          <GraduationCap size={30} />
        </div>

        <p className="eyebrow">CỔNG ĐÀO TẠO</p>

        <h1>Học tập có định hướng, tiến bộ mỗi ngày.</h1>

        <p>
          Theo dõi kết quả, kế hoạch và các thông báo học vụ ở một nơi.
        </p>
      </section>

      <section className="auth-card">
        <h2>Chào mừng trở lại</h2>

        <p className="muted">
          Đăng nhập để tiếp tục vào hệ thống.
        </p>

        <form onSubmit={submit}>
          <label>
            Email
            <input
              required
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="name@example.com"
            />
          </label>

          <label>
            Mật khẩu
            <input
              required
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Nhập mật khẩu"
            />
          </label>

          {message && (
            <p className="form-message">{message}</p>
          )}

          <button className="primary" disabled={loading}>
            {loading ? "Đang xử lý…" : "Đăng nhập"}
          </button>
        </form>
      </section>
    </main>
  );
}
