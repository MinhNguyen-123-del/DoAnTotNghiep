import { useEffect, useState } from "react";
import { getAccount } from "../../services/instructor";
import type { InstructorAccount as Account } from "../../types/instructor";
import { getError } from "../../utils/error";

export default function InstructorAccount() {
  const [account, setAccount] = useState<Account | null>(null); const [error, setError] = useState(""); const [loading, setLoading] = useState(true);
  useEffect(() => { const controller = new AbortController(); void getAccount(controller.signal).then(setAccount).catch((e) => { if (!controller.signal.aborted) setError(getError(e)); }).finally(() => { if (!controller.signal.aborted) setLoading(false); }); return () => controller.abort(); }, []);
  return <div className="instructor-page"><div className="instructor-title"><div><h2>Tài khoản của tôi</h2><p>Thông tin tài khoản đang đăng nhập.</p></div></div><section className="instructor-panel">{loading ? <p>Đang tải thông tin…</p> : error ? <p className="instructor-error" role="alert">{error}</p> : account && <dl className="instructor-account"><div><dt>Email</dt><dd>{account.email}</dd></div><div><dt>Vai trò</dt><dd>Giảng viên</dd></div><div><dt>Trạng thái</dt><dd>{account.status === "active" ? "Đang hoạt động" : account.status === "locked" ? "Đã khóa" : account.status === "inactive" ? "Ngừng hoạt động" : "Chưa xác định"}</dd></div><div><dt>Xác minh</dt><dd>{account.isVerified ? "Đã xác minh" : "Chưa xác minh"}</dd></div></dl>}</section></div>;
}
