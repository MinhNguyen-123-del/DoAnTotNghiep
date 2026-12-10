// Kiểm thử với dữ liệu riêng trên cùng máy chủ MongoDB đã cấu hình.
require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");

async function main() {
    const dbName = `codex_users_${randomUUID().replaceAll("-", "")}`;
    await mongoose.connect(process.env.MONGODB_URI, { dbName, autoIndex: true, serverSelectionTimeoutMS: 5000 });
    const app = require("../src/app");
    const User = require("../src/modules/users/user.model");
    const Faculty = require("../src/modules/curriculums/faculty.model");
    const Major = require("../src/modules/curriculums/major.model");
    const AdministrativeClass = require("../src/modules/administrative-class/administrative-class.model");
    const CourseClass = require("../src/modules/attendance/models/course-class.model");
    const Role = require("../src/modules/system/models/role.model");
    const Permission = require("../src/modules/system/models/permission.model");
    const AuditLog = require("../src/modules/system/models/audit-log.model");
    const StudentProfile = require("../src/modules/students/student-profile.model");
    let server; let failure; const owned = { users: [], faculties: [], majors: [], classes: [], courseClasses: [], roles: [], permissions: [] };
    const password = `Test-${randomUUID()}`;
    try {
        await Promise.all([User.init(), Faculty.init(), Major.init(), Role.init(), Permission.init()]);
        const permission = await Permission.create({ code: "users:manage", name: "Quản lý tài khoản", module: "users", action: "manage" }); owned.permissions.push(permission._id);
        const role = await Role.create({ code: "admin", name: "Admin", permissions: [permission._id] }); owned.roles.push(role._id);
        const faculties = await Faculty.create([{ facultyCode: "TEST-A", name: "Khoa A" }, { facultyCode: "TEST-B", name: "Khoa B" }, { facultyCode: "TEST-C", name: "Khoa C", status: "inactive" }]); owned.faculties.push(...faculties.map((x) => x._id));
        const admin = await User.create({ email: "admin@example.test", password, role: "admin", status: "active", isVerified: true }); owned.users.push(admin._id);
        const otherAdmin = await User.create({ email: "admin2@example.test", password, role: "admin", status: "active", isVerified: true }); owned.users.push(otherAdmin._id);
        for (const name of ["instructor", "advisor", "student"]) { const user = await User.create({ email: `${name}@example.test`, password, role: name, status: "active", faculty: faculties[0]._id }); owned.users.push(user._id); }
        const studentUser = await User.findOne({ role: "student" });
        await StudentProfile.create({ user: studentUser._id, studentCode: "TEST001", fullName: "Sinh viên thử nghiệm", cohort: "K20", admissionYear: 2020 });
        server = await new Promise((resolve, reject) => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); instance.on("error", reject); });
        async function request(url, options = {}) { const { token, status = 200, ...init } = options; const response = await fetch(`http://127.0.0.1:${server.address().port}/api${url}`, { ...init, headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) } }); const body = await response.json(); assert.equal(response.status, status, `${url}: ${response.status} ${body.message || ""}`); return body; }
        async function login(email, pass = password) { return (await request("/auth/signin", { method: "POST", body: JSON.stringify({ email, password: pass }) })).data.accessToken; }
        const token = await login("admin@example.test");
        const me = (await request("/auth/me", { token })).data; assert.equal(me.password, undefined); assert.equal(me.authVersion, undefined); assert.equal(me.adminGuardVersion, undefined);
        await Role.updateOne({ _id: role._id }, { $set: { permissions: [] } });
        await request("/users", { token, status: 403 });
        await Role.updateOne({ _id: role._id }, { $set: { permissions: [permission._id] } });
        for (const name of ["instructor", "advisor", "student"]) { const other = await login(`${name}@example.test`); await request("/users", { token: other, status: 403 }); await request("/users/staff", { token: other, method: "POST", status: 403, body: "{}" }); }
        await request("/users", { status: 401 });
        const payload = { email: " New.Staff@Example.Test ", password, role: "instructor", facultyId: String(faculties[0]._id) };
        const created = (await request("/users/staff", { token, method: "POST", status: 201, body: JSON.stringify(payload) })).data; owned.users.push(created._id);
        assert.equal(created.email, "new.staff@example.test"); assert.equal(created.isVerified, false); assert.equal(created.faculty.facultyCode, "TEST-A");
        const createdAdvisor = (await request("/users/staff", { token, method: "POST", status: 201, body: JSON.stringify({ ...payload, email: "new.advisor@example.test", role: "advisor", isVerified: true }) })).data; owned.users.push(createdAdvisor._id); assert.equal(createdAdvisor.isVerified, false);
        for (const forbidden of ["password", "authVersion", "adminGuardVersion", "accessToken", "token"]) assert.equal(created[forbidden], undefined);
        await request("/users/staff", { token, method: "POST", status: 409, body: JSON.stringify(payload) });
        await request("/users/staff", { token, method: "POST", status: 400, body: JSON.stringify({ ...payload, email: "other@example.test", role: "admin" }) });
        await request("/users/staff", { token, method: "POST", status: 404, body: JSON.stringify({ ...payload, email: "other@example.test", facultyId: String(faculties[2]._id) }) });
        await request("/users/staff", { token, method: "POST", status: 400, body: JSON.stringify({ ...payload, email: "other@example.test", facultyId: "invalid" }) });
        const list = (await request(`/users?email=NEW.STAFF&role=instructor&status=active&isVerified=false&faculty=${faculties[0]._id}&page=1&limit=1`, { token })).data;
        assert.equal(list.total, 1); assert.equal(list.items[0]._id, created._id); assert.equal(list.items[0].password, undefined);
        await request("/users?isVerified=maybe", { token, status: 400 });
        const detail = (await request(`/users/${created._id}`, { token })).data; assert.equal(detail.authVersion, undefined);
        await request("/users/not-an-id", { token, status: 400 });
        await request(`/users/${new mongoose.Types.ObjectId()}`, { token, status: 404 });
        const instructorToken = await login("new.staff@example.test");
        const legacyToken = jwt.sign({ userId: created._id, role: "instructor" }, process.env.JWT_ACCESS_SECRET, { algorithm: "HS256", expiresIn: "5m" });
        await request("/auth/me", { token: legacyToken });
        await request(`/users/${admin._id.toString().toUpperCase()}/status`, { token, method: "PATCH", status: 409, body: JSON.stringify({ status: "locked" }) });
        await request(`/users/${created._id}/status`, { token, method: "PATCH", body: JSON.stringify({ status: "locked" }) });
        await request("/auth/me", { token: instructorToken, status: 401 });
        await request(`/users/${created._id}/status`, { token, method: "PATCH", body: JSON.stringify({ status: "active" }) });
        await request("/auth/me", { token: instructorToken, status: 401 });
        await request("/auth/me", { token: legacyToken, status: 401 });
        const fresh = await login("new.staff@example.test");
        const current = await User.findById(created._id).select("+password"); current.password = `${password}-new`; await current.save();
        await request("/auth/me", { token: fresh, status: 401 });
        const changed = await User.findById(created._id).select("+password +authVersion"); assert.equal(await changed.comparePassword(`${password}-new`), true); assert.ok(changed.authVersion >= 3);
        const instructor = await User.findOne({ email: "instructor@example.test" }); instructor.isVerified = true; await instructor.save();
        const major = await Major.create({ majorCode: "TEST-M", name: "Ngành", faculty: faculties[0]._id }); owned.majors.push(major._id);
        const administrativeClass = await AdministrativeClass.create({ classCode: "TEST-L", className: "Lớp", major: major._id, cohort: "TEST" }); owned.classes.push(administrativeClass._id);
        const course = await CourseClass.create({ classCode: "TEST-COURSE", name: "Lớp học phần", subject: new mongoose.Types.ObjectId(), semester: new mongoose.Types.ObjectId(), administrativeClass: administrativeClass._id, instructor: instructor._id, totalSessions: 1, maxAllowedAbsences: 1 }); owned.courseClasses.push(course._id);
        await request(`/users/instructors/${instructor._id}/faculty`, { token, method: "PATCH", status: 409, body: JSON.stringify({ facultyId: String(faculties[1]._id) }) });
        await request(`/users/instructors/${created._id}/faculty`, { token, method: "PATCH", body: JSON.stringify({ facultyId: String(faculties[1]._id) }) });
        const advisor = await User.findOne({ email: "advisor@example.test" }); advisor.isVerified = true; await advisor.save();
        await request(`/advisors/${advisor._id}/faculty`, { token, method: "PATCH", body: JSON.stringify({ facultyId: String(faculties[1]._id) }) });
        const attendancePermission = await Permission.create({ code: "attendance:write", name: "Điểm danh", module: "attendance", action: "write" }); owned.permissions.push(attendancePermission._id);
        await Role.updateOne({ _id: role._id }, { $addToSet: { permissions: attendancePermission._id } });
        const unassigned = await CourseClass.create({ classCode: "TEST-EMPTY", name: "Chưa phân công", subject: new mongoose.Types.ObjectId(), semester: new mongoose.Types.ObjectId(), administrativeClass: administrativeClass._id, totalSessions: 1, maxAllowedAbsences: 1 }); owned.courseClasses.push(unassigned._id);
        const assignmentBody = JSON.stringify({ instructorId: String(instructor._id) });
        const studentToken = await login("student@example.test");
        await request(`/attendance/classes/${unassigned._id}/instructor`, { token: studentToken, method: "PATCH", status: 403, body: assignmentBody });
        await request(`/attendance/classes/${unassigned._id}/instructor`, { token, method: "PATCH", status: 422, body: JSON.stringify({ instructorId: created._id }) });
        await User.updateOne({ _id: created._id }, { $set: { staffVerified: true } });
        await request(`/attendance/classes/${unassigned._id}/instructor`, { token, method: "PATCH", status: 422, body: JSON.stringify({ instructorId: created._id }) });
        await request(`/attendance/classes/${unassigned._id}/instructor`, { token, method: "PATCH", body: assignmentBody });
        await request(`/attendance/classes/${unassigned._id}/instructor`, { token, method: "PATCH", status: 409, body: assignmentBody });
        const ended = await CourseClass.create({ classCode: "TEST-ENDED", name: "Đã kết thúc", subject: new mongoose.Types.ObjectId(), semester: new mongoose.Types.ObjectId(), administrativeClass: administrativeClass._id, status: "completed", totalSessions: 1, maxAllowedAbsences: 1 }); owned.courseClasses.push(ended._id);
        await request(`/attendance/classes/${ended._id}/instructor`, { token, method: "PATCH", status: 409, body: assignmentBody });
        await request(`/administrative-classes/${administrativeClass._id}`, { token, method: "PATCH", status: 403, body: JSON.stringify({ homeroomTeacher: String(advisor._id) }) });
        await request(`/advisors/${advisor._id}/faculty`, { token, method: "PATCH", body: JSON.stringify({ facultyId: String(faculties[0]._id) }) });
        await request(`/administrative-classes/${administrativeClass._id}`, { token, method: "PATCH", body: JSON.stringify({ homeroomTeacher: String(advisor._id) }) });
        const instructorList = (await request("/users?role=instructor", { token })).data;
        assert.equal(instructorList.items.find(item => item._id === String(instructor._id)).courseClassCount, 2);
        const advisorList = (await request("/users?role=advisor", { token })).data;
        assert.ok(advisorList.items.find(item => item._id === String(advisor._id)).administrativeClasses.some(item => item._id === String(administrativeClass._id)));
        const studentList = (await request("/users?role=student", { token })).data;
        assert.equal(studentList.items[0].studentProfile.studentCode, "TEST001");
        assert.ok(await AuditLog.exists({ action: "course_class:instructor_assign", actor: admin._id, outcome: "success" }));
        assert.equal((await request("/users/instructors?limit=100", { token })).data.items.every((item) => item.role === "instructor"), true);
        const hello = await mongoose.connection.db.admin().command({ hello: 1 });
        if (!hello.setName && hello.msg !== "isdbgrid") await request(`/users/${otherAdmin._id}/status`, { token, method: "PATCH", status: 503, body: JSON.stringify({ status: "inactive" }) });
        const logs = await AuditLog.find({ actor: admin._id }).lean();
        assert.ok(logs.some((x) => x.action === "user:create" && x.outcome === "success"));
        assert.ok(logs.some((x) => x.action === "user:status_change" && x.outcome === "success"));
        assert.ok(logs.some((x) => x.action === "user:faculty_assign" && x.outcome === "success"));
        assert.ok(logs.some((x) => x.action === "user:faculty_assign" && String(x.resourceId) === String(advisor._id) && x.outcome === "success"));
        const logText = JSON.stringify(logs); assert.equal(logText.includes(password), false); assert.equal(logText.includes(token), false);
        console.log("PASS: đăng nhập, phân quyền, danh sách/lọc, tạo, trùng email, khoa, khóa/thu hồi token, bảo vệ admin, audit");
    } catch (err) { failure = err; console.error("FAIL:", err.message); }
    finally {
        try {
            if (mongoose.connection.name !== dbName || !/^codex_users_[a-f0-9]{32}$/.test(dbName)) throw new Error("Tên database kiểm thử không khớp");
            await AuditLog.deleteMany({ actor: { $in: owned.users } });
            await CourseClass.deleteMany({ _id: { $in: owned.courseClasses } });
            await AdministrativeClass.deleteMany({ _id: { $in: owned.classes } });
            await Major.deleteMany({ _id: { $in: owned.majors } });
            await StudentProfile.deleteMany({ user: { $in: owned.users } });
            await User.deleteMany({ _id: { $in: owned.users } });
            await Faculty.deleteMany({ _id: { $in: owned.faculties } });
            await Role.deleteMany({ _id: { $in: owned.roles } });
            await Permission.deleteMany({ _id: { $in: owned.permissions } });
            console.log(`Đã dọn các bản ghi kiểm thử trong ${dbName}.`);
        } catch (err) { failure ||= err; console.error("Không thể dọn bản ghi kiểm thử:", dbName, err.message); }
        if (server) await new Promise((resolve) => server.close(resolve));
        await mongoose.disconnect();
    }
    if (failure) process.exitCode = 1;
}
main().catch((err) => { console.error("Không thể chạy kiểm thử:", err.message); process.exitCode = 1; });
