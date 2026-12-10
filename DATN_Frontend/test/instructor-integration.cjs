// Uses a uniquely named database on the configured MongoDB server.
const path = require("node:path");
const { createRequire } = require("node:module");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const backend = path.resolve(__dirname, "../../DATN_backend");
const fromBackend = createRequire(path.join(backend, "package.json"));
fromBackend("dotenv").config({ path: path.join(backend, ".env"), quiet: true });
const mongoose = fromBackend("mongoose");

async function main() {
  const dbName = `codex_instructor_${randomUUID().replaceAll("-", "")}`;
  await mongoose.connect(process.env.MONGODB_URI, { dbName, autoIndex: false, serverSelectionTimeoutMS: 5000 });
  const app = fromBackend("./src/app");
  const models = {
    User: fromBackend("./src/modules/users/user.model"), Faculty: fromBackend("./src/modules/curriculums/faculty.model"), Major: fromBackend("./src/modules/curriculums/major.model"),
    AdministrativeClass: fromBackend("./src/modules/administrative-class/administrative-class.model"), Semester: fromBackend("./src/modules/academic/models/semester.model"),
    Curriculum: fromBackend("./src/modules/curriculums/curriculum.model"), Version: fromBackend("./src/modules/curriculums/curriculum-version.model"), Subject: fromBackend("./src/modules/academic/models/subject.model"), CurriculumSubject: fromBackend("./src/modules/curriculums/curriculum-subject.model"),
    Student: fromBackend("./src/modules/students/student-profile.model"), CourseClass: fromBackend("./src/modules/attendance/models/course-class.model"), Enrollment: fromBackend("./src/modules/attendance/models/course-enrollment.model"), Session: fromBackend("./src/modules/attendance/models/course-session.model"), Attendance: fromBackend("./src/modules/attendance/models/attendance-record.model"), Record: fromBackend("./src/modules/academic/models/academic-record.model"),
    Role: fromBackend("./src/modules/system/models/role.model"), Permission: fromBackend("./src/modules/system/models/permission.model"),
    Alert: fromBackend("./src/modules/analytics/academic-alert.model"), Notification: fromBackend("./src/modules/notifications/notification.model"),
  };
  const ids = Object.fromEntries(Object.keys(models).map((key) => [key, new mongoose.Types.ObjectId()]));
  let server; let failure; let permissionIds = [];
  try {
    const permissions = await models.Permission.insertMany(["attendance:read", "attendance:write", "academic:read", "academic:write"].map((code) => ({ code, name: code, module: code.split(":")[0], action: code.split(":")[1] })));
    permissionIds = permissions.map((permission) => permission._id);
    await models.Role.create({ _id: ids.Role, code: "instructor", name: "Giảng viên", permissions: permissions.map((p) => p._id) });
    await models.Faculty.create({ _id: ids.Faculty, facultyCode: "TEST", name: "Khoa thử" });
    await models.Major.create({ _id: ids.Major, majorCode: "TEST", name: "Ngành thử", faculty: ids.Faculty });
    await models.User.create({ _id: ids.User, email: "instructor@example.test", password: "test-password-123", role: "instructor", isVerified: true, status: "active", faculty: ids.Faculty });
    const studentUser = new mongoose.Types.ObjectId(); ids.StudentUser = studentUser;
    await models.User.create({ _id: studentUser, email: "student@example.test", password: "test-password-123", role: "student", isVerified: true, status: "active" });
    await models.AdministrativeClass.create({ _id: ids.AdministrativeClass, classCode: "TEST", className: "Lớp thử", major: ids.Major, cohort: "KTEST" });
    await models.Semester.create({ _id: ids.Semester, semesterCode: "HKTEST", semesterName: "Học kỳ thử", academicYear: "2026-2027", startDate: "2026-01-01", endDate: "2026-12-31" });
    await models.Curriculum.create({ _id: ids.Curriculum, curriculumCode: "TEST", name: "CTĐT thử", major: ids.Major });
    await models.Version.create({ _id: ids.Version, curriculum: ids.Curriculum, versionCode: "TEST", name: "Phiên bản thử", cohort: "KTEST", totalCreditsRequired: 3 });
    await models.Subject.create({ _id: ids.Subject, subjectCode: "TEST", subjectName: "Môn thử", credits: 3 });
    await models.CurriculumSubject.create({ _id: ids.CurriculumSubject, curriculum: ids.Curriculum, curriculumVersion: ids.Version, subject: ids.Subject, credits: 3 });
    await models.Student.create({ _id: ids.Student, user: studentUser, studentCode: "TEST", fullName: "Sinh viên thử", cohort: "KTEST", admissionYear: 2026, curriculum: ids.Curriculum, curriculumVersion: ids.Version });
    await models.CourseClass.create({ _id: ids.CourseClass, classCode: "TEST", name: "Học phần thử", subject: ids.Subject, semester: ids.Semester, administrativeClass: ids.AdministrativeClass, instructor: ids.User, totalSessions: 2, maxAllowedAbsences: 1, gradingComponents: models.CourseClass.getDefaultGradingComponents() });
    await models.Enrollment.create({ _id: ids.Enrollment, courseClass: ids.CourseClass, student: ids.Student });
    await models.Session.create({ _id: ids.Session, courseClass: ids.CourseClass, sessionNumber: 1, sessionDate: "2026-10-01" });
    server = await new Promise((resolve, reject) => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); instance.on("error", reject); });
    async function request(url, { token, status = 200, ...options } = {}) { const response = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { ...options, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } }); const body = await response.json(); assert.equal(response.status, status, `${url}: ${response.status} ${body.message ?? ""}`); return body.data; }
    const login = await request("/auth/signin", { method: "POST", body: JSON.stringify({ email: "instructor@example.test", password: "test-password-123" }) });
    const token = login.accessToken;
    const classes = await request("/attendance/classes", { token }); assert.equal(classes.length, 1);
    let management = await request(`/attendance/classes/${ids.CourseClass}/management`, { token }); assert.equal(management.students.length, 1); assert.equal(management.students[0].attendance[0].attendanceStatus, "not_recorded");
    await request(`/attendance/classes/${ids.CourseClass}/sessions`, { token, method: "POST", status: 201, body: JSON.stringify({ sessionNumber: 2, sessionDate: "2026-10-08", note: "" }) });
    await request(`/attendance/sessions/${ids.Session}/records`, { token, method: "PUT", body: JSON.stringify({ records: [{ student: ids.Student, status: "present", note: "" }] }) });
    await request(`/academic/classes/${ids.CourseClass}/students/${ids.Student}/grades`, { token, method: "PUT", body: JSON.stringify({ componentScores: [{ code: "attendance", score: 9 }, { code: "midterm", score: 7 }, { code: "final", score: 8 }] }) });
    management = await request(`/attendance/classes/${ids.CourseClass}/management`, { token }); assert.equal(management.students[0].attendance[0].attendanceStatus, "present"); assert.equal(management.students[0].grades.status, "pending"); assert.equal(management.students[0].grades.finalScore10, 7.8); assert.equal(management.sessions.length, 2);
    const studentLogin = await request("/auth/signin", { method: "POST", body: JSON.stringify({ email: "student@example.test", password: "test-password-123" }) });
    await request(`/attendance/classes/${ids.CourseClass}/management`, { token: studentLogin.accessToken, status: 403 });
    await request(`/academic/classes/${ids.CourseClass}/students/${ids.Student}/grades`, { token: studentLogin.accessToken, method: "PUT", status: 403, body: JSON.stringify({ componentScores: [{ code: "final", score: 10 }] }) });
    console.log("PASS: đăng nhập Instructor, danh sách lớp, bảng quản lý, tạo buổi, điểm danh, nhập điểm, đọc lại, từ chối Student");
  } catch (error) { failure = error; console.error("FAIL:", error.message); }
  finally {
    try {
      if (mongoose.connection.name !== dbName || !/^codex_instructor_[a-f0-9]{32}$/.test(dbName)) throw new Error("Tên cơ sở kiểm thử không khớp");
      await models.Attendance.deleteMany({ student: ids.Student });
      await models.Alert.deleteMany({ student: ids.Student, courseClass: ids.CourseClass });
      await models.Notification.deleteMany({ recipient: { $in: [ids.User, ids.StudentUser].filter(Boolean) } });
      await models.Record.deleteMany({ courseClass: ids.CourseClass });
      await models.Session.deleteMany({ courseClass: ids.CourseClass });
      await models.Enrollment.deleteOne({ _id: ids.Enrollment });
      await models.CourseClass.deleteOne({ _id: ids.CourseClass });
      await models.Student.deleteOne({ _id: ids.Student });
      await models.CurriculumSubject.deleteOne({ _id: ids.CurriculumSubject });
      await models.Version.deleteOne({ _id: ids.Version });
      await models.Curriculum.deleteOne({ _id: ids.Curriculum });
      await models.Subject.deleteOne({ _id: ids.Subject });
      await models.Semester.deleteOne({ _id: ids.Semester });
      await models.AdministrativeClass.deleteOne({ _id: ids.AdministrativeClass });
      await models.User.deleteMany({ _id: { $in: [ids.User, ids.StudentUser].filter(Boolean) } });
      await models.Major.deleteOne({ _id: ids.Major });
      await models.Faculty.deleteOne({ _id: ids.Faculty });
      await models.Role.deleteOne({ _id: ids.Role });
      await models.Permission.deleteMany({ _id: { $in: permissionIds } });
      console.log(`Đã dọn các bản ghi kiểm thử đã xác định trong ${dbName}.`);
    } catch (error) { failure ||= error; console.error("Không thể dọn dữ liệu kiểm thử:", dbName, error.message); }
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
  }
  if (failure) process.exitCode = 1;
}
main().catch((error) => { console.error("Không thể kiểm thử:", error.message); process.exitCode = 1; });
