import { Bell } from "lucide-react";
import type { Notice } from "../../types";

export default function NoticeList({ notices, loading, error }: { notices: Notice[]; loading: boolean; error: string }) {
  if (loading) return <div className="empty">Đang tải thông báo…</div>;
  if (error) return <div className="empty error">{error}</div>;
  if (!notices.length) return <div className="empty"><Bell size={26} />Chưa có thông báo nào.</div>;
  return <div className="notification-list">{notices.map((notice) => <article className={notice.isRead ? "notification" : "notification unread"} key={notice._id}><Bell size={19} /><div><h3>{notice.title}</h3><p>{notice.message}</p><time>{new Date(notice.createdAt).toLocaleString("vi-VN")}</time></div></article>)}</div>;
}
