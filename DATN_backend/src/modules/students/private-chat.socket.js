const { Server } = require("socket.io");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const ENV = require("../../config/environment");
const User = require("../users/user.model");
const Student = require("./student-profile.model");
const Class = require("../administrative-class/administrative-class.model");
const { checkAdvisorScope } = require("../../middlewares/student-access.middleware");

function attachPrivateChat(server) {
 const io = new Server(server, { cors: { origin: ENV.CLIENT_URL, credentials: true }, maxHttpBufferSize: 8192 });
 const active = new Map();
 async function validIdentity(identity) {
  if (Date.now() >= identity.exp * 1000) return false;
  const user = await User.findById(identity.userId).select("role status +authVersion").lean();
  return !!user && user.status === "active" && user.role === identity.role && (user.authVersion ?? 0) === identity.authVersion;
 }
 async function pair(identity, studentId) {
  if (!mongoose.isValidObjectId(studentId) || !await validIdentity(identity)) return null;
  const student = await Student.findById(studentId).select("user administrativeClass faculty major cohort").lean();
  if (!student?.user || !student.administrativeClass) return null;
  const cls = await Class.findById(student.administrativeClass).select("homeroomTeacher").lean();
  const advisorId = String(cls?.homeroomTeacher || "");
  if (!advisorId || !await checkAdvisorScope(advisorId, student)) return null;
  const studentUser = await User.findById(student.user).select("role status").lean();
  if (!studentUser || studentUser.role !== "student" || studentUser.status !== "active") return null;
  const studentUserId = String(student.user);
  if (identity.role === "student" ? identity.userId !== studentUserId : identity.role !== "advisor" || identity.userId !== advisorId) return null;
  return { room: `private:${studentUserId}:${advisorId}`, peer: identity.role === "student" ? advisorId : studentUserId };
 }
 io.use(async (socket, next) => {
  try {
   const decoded = jwt.verify(socket.handshake.auth?.token, ENV.JWT_ACCESS_SECRET, { algorithms: ["HS256"] });
   if (!mongoose.isValidObjectId(decoded.userId) || !["student", "advisor"].includes(decoded.role) || !Number.isInteger(decoded.exp) || !Number.isInteger(decoded.authVersion ?? 0)) return next(new Error("Phiên đăng nhập không hợp lệ"));
   socket.data.identity = { userId: String(decoded.userId), role: decoded.role, authVersion: decoded.authVersion ?? 0, exp: decoded.exp };
   if (!await validIdentity(socket.data.identity)) return next(new Error("Phiên đăng nhập không còn hợp lệ"));
   next();
  } catch { next(new Error("Phiên đăng nhập không hợp lệ")); }
 });
 io.on("connection", socket => {
  const identity = socket.data.identity; let current = null; let stamps = []; let typingAt = 0;
  async function checked(studentId) { const p = await pair(identity, studentId); return p && current && p.room === current.room ? p : null; }
  function leave() { if (!current) return; const old = current; current = null; const users = active.get(old.room); users?.get(identity.userId)?.delete(socket.id); if (!users?.get(identity.userId)?.size) { users?.delete(identity.userId); socket.to(old.room).emit("presence", { online: false }); } if (!users?.size) active.delete(old.room); socket.leave(old.room); }
  socket.on("join-private", async (payload, ack = () => {}) => { try { if (typeof ack !== "function") ack = () => {}; const p = await pair(identity, payload?.studentId); if (!p) return ack({ ok: false, error: "Không có quyền trò chuyện với người này." }); leave(); current = p; socket.join(p.room); let users = active.get(p.room); if (!users) active.set(p.room, users = new Map()); if (!users.has(identity.userId)) users.set(identity.userId, new Set()); users.get(identity.userId).add(socket.id); socket.to(p.room).emit("presence", { online: true }); ack({ ok: true, online: !!users.get(p.peer)?.size }); } catch { ack({ ok: false, error: "Không thể mở cuộc trò chuyện." }); } });
  socket.on("private-message", async (payload, ack = () => {}) => { try { if (typeof ack !== "function") ack = () => {}; const p = await checked(payload?.studentId); if (!p) return ack({ ok: false, error: "Không có quyền gửi tin nhắn." }); const content = typeof payload?.content === "string" ? payload.content.trim() : ""; if (!content || content.length > 2000) return ack({ ok: false, error: "Tin nhắn phải có từ 1 đến 2000 ký tự." }); const now = Date.now(); stamps = stamps.filter(x => now - x < 10000); if (stamps.length >= 10) return ack({ ok: false, error: "Bạn gửi quá nhanh, vui lòng thử lại." }); stamps.push(now); let online = false; for (const id of active.get(p.room)?.get(p.peer) || []) { const peerSocket = io.sockets.sockets.get(id); if (peerSocket && await validIdentity(peerSocket.data.identity)) { peerSocket.emit("private-message", { content, at: new Date(now).toISOString() }); online = true; } else peerSocket?.disconnect(true); } ack({ ok: true, online, at: new Date(now).toISOString() }); } catch { ack({ ok: false, error: "Không thể gửi tin nhắn." }); } });
  socket.on("typing", async payload => { try { if (Date.now() - typingAt < 700) return; typingAt = Date.now(); const p = await checked(payload?.studentId); if (p) socket.to(p.room).emit("typing", { typing: payload?.typing === true }); } catch { /* no message content is logged */ } });
  socket.on("disconnecting", leave);
 });
 return io;
}
module.exports = attachPrivateChat;
