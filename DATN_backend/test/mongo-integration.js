// Integration test: a dedicated database on the configured MongoDB server.
// Never run against the application's configured database name.
require("dotenv").config({ quiet: true });
const assert = require("node:assert/strict");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const { randomUUID } = require("node:crypto");

const run = async () => {
    const dbName = `codex_integration_${randomUUID().replaceAll("-", "")}`;
    const ids = { faculty: new mongoose.Types.ObjectId(), major: new mongoose.Types.ObjectId(), curriculum: new mongoose.Types.ObjectId(), version: new mongoose.Types.ObjectId(), subject: new mongoose.Types.ObjectId(), semester: new mongoose.Types.ObjectId(), user: new mongoose.Types.ObjectId(), student: new mongoose.Types.ObjectId(), administrativeClass: new mongoose.Types.ObjectId() };
    let server;
    let failed = false;
    await mongoose.connect(process.env.MONGODB_URI, { dbName, autoIndex: false, serverSelectionTimeoutMS: 5000 });
    const app = require("../src/app");
    const Faculty = require("../src/modules/curriculums/faculty.model");
    const Major = require("../src/modules/curriculums/major.model");
    const Curriculum = require("../src/modules/curriculums/curriculum.model");
    const Version = require("../src/modules/curriculums/curriculum-version.model");
    const Subject = require("../src/modules/academic/models/subject.model");
    const Semester = require("../src/modules/academic/models/semester.model");
    const CurriculumSubject = require("../src/modules/curriculums/curriculum-subject.model");
    const Plan = require("../src/modules/curriculums/curriculum-semester-plan.model");
    const User = require("../src/modules/users/user.model");
    const StudentProfile = require("../src/modules/students/student-profile.model");
    const AdministrativeClass = require("../src/modules/administrative-class/administrative-class.model");
    const secret = process.env.JWT_ACCESS_SECRET;
    const token = (role) => jwt.sign({ userId: new mongoose.Types.ObjectId().toString(), role }, secret, { algorithm: "HS256", expiresIn: "5m" });
    const admin = token("admin");
    const student = token("student");
    const check = async (path, options = {}) => {
        const { status, ...init } = options;
        const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { ...init, headers: { "Content-Type": "application/json", Authorization: `Bearer ${admin}`, ...init.headers } });
        const body = await response.json();
        assert.equal(response.status, status ?? 200, `${init.method ?? "GET"} ${path}: ${response.status} ${body.message ?? ""}`);
        return body;
    };
    try {
        server = await new Promise((resolve, reject) => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); instance.on("error", reject); });
        await Faculty.create({ _id: ids.faculty, facultyCode: "TEST-FAC", name: "Khoa kiểm thử" });
        await Major.create({ _id: ids.major, majorCode: "TEST-MAJOR", name: "Ngành kiểm thử", faculty: ids.faculty });
        const program = await check("/curriculums", { method: "POST", status: 201, body: JSON.stringify({ curriculumCode: "TEST-CTDT", name: "Chương trình kiểm thử", major: ids.major }) });
        ids.curriculum = new mongoose.Types.ObjectId(program.data._id);
        await check("/curriculums", { method: "POST", headers: { Authorization: `Bearer ${student}` }, status: 403, body: JSON.stringify({ curriculumCode: "REJECT", name: "Không cho phép" }) });
        await check(`/curriculums/${ids.curriculum}`, { method: "PATCH", body: JSON.stringify({ name: "Chương trình đã sửa" }) });
        const version = await check("/curriculums/versions", { method: "POST", status: 201, body: JSON.stringify({ curriculum: ids.curriculum, versionCode: "TEST-V1", name: "Phiên bản kiểm thử", cohort: "TEST", totalCreditsRequired: 130 }) });
        ids.version = new mongoose.Types.ObjectId(version.data._id);
        assert.equal(version.data.status, "draft");
        await Subject.create({ _id: ids.subject, subjectCode: "TEST-SUBJECT", subjectName: "Môn kiểm thử", credits: 3 });
        await User.create({ _id: ids.user, email: "student@example.test", password: "test-password-123", role: "student" });
        await AdministrativeClass.create({ _id: ids.administrativeClass, classCode: "TEST-CLASS", className: "Lớp kiểm thử", major: ids.major, cohort: "TEST" });
        await StudentProfile.create({ _id: ids.student, user: ids.user, studentCode: "TEST-STUDENT", fullName: "Sinh viên kiểm thử", cohort: "TEST", admissionYear: 2026, major: { code: "TEST-MAJOR", name: "Ngành kiểm thử" }, administrativeClass: ids.administrativeClass, curriculum: ids.curriculum, curriculumVersion: ids.version });

        const profile = await check(`/students/${ids.student}`);
        assert.equal(profile.data.administrativeClass.classCode, "TEST-CLASS");
        assert.equal(profile.data.major.name, "Ngành kiểm thử");
        assert.equal(profile.data.curriculumVersion.versionCode, "TEST-V1");
        assert.equal(profile.data.user.email, "student@example.test");
        assert.equal(profile.data.user.password, undefined);
        await check(`/students/${ids.student}`, { headers: { Authorization: `Bearer ${student}` }, status: 403 });
        await check("/students/invalid-id", { status: 400 });
        await check(`/students/${new mongoose.Types.ObjectId()}`, { status: 404 });
        console.log("PASS: xem chi tiết sinh viên, thông tin liên kết và phân quyền");

        const facultyList = await check("/curriculums/faculties");
        assert.ok(facultyList.data.some((item) => item._id === ids.faculty.toString()));
        await check(`/curriculums/faculties/${ids.faculty}`, { method: "PATCH", body: JSON.stringify({ name: "Khoa đã đổi tên" }) });
        assert.equal((await Faculty.findById(ids.faculty).lean()).name, "Khoa đã đổi tên");
        await check(`/curriculums/faculties/${ids.faculty}`, { method: "DELETE", status: 409 });
        console.log("PASS: đọc/sửa khoa và từ chối xóa khoa đang dùng");

        await check("/curriculums/semesters", { method: "POST", status: 201, body: JSON.stringify({ semesterCode: "TEST-HK", semesterName: "Học kỳ thử", academicYear: "2026-2027", startDate: "2026-09-01", endDate: "2026-12-31" }) }).then((body) => { ids.semester = new mongoose.Types.ObjectId(body.data._id); });
        await check(`/curriculums/semesters/${ids.semester}`, { method: "PATCH", body: JSON.stringify({ semesterName: "Học kỳ đã sửa" }) });
        const semesters = await check("/curriculums/semesters");
        assert.ok(semesters.data.some((item) => item._id === ids.semester.toString() && item.semesterName === "Học kỳ đã sửa"));
        console.log("PASS: thêm/sửa/đọc lại học kỳ");

        await check(`/curriculums/versions/${ids.version}/subjects`, { method: "POST", status: 201, body: JSON.stringify({ subject: ids.subject, isRequired: true, recommendedSemester: 1 }) });
        const detail = await check(`/curriculums/versions/${ids.version}`);
        assert.equal(detail.data.subjects[0].subject.subjectCode, "TEST-SUBJECT");
        assert.equal(detail.data.totalCreditsRequired, 130);
        const entryId = detail.data.subjects[0]._id;
        await check(`/curriculums/versions/${ids.version}/subjects/${entryId}`, { method: "PATCH", body: JSON.stringify({ isRequired: false, recommendedSemester: 2 }) });
        assert.equal((await check(`/curriculums/versions/${ids.version}`)).data.subjects[0].recommendedSemester, 2);
        await check(`/curriculums/versions/${ids.version}/subjects/${entryId}`, { method: "DELETE" });
        assert.equal((await check(`/curriculums/versions/${ids.version}`)).data.subjects.length, 0);
        await check(`/curriculums/versions/${ids.version}/subjects`, { method: "POST", status: 201, body: JSON.stringify({ subject: ids.subject }) });
        await check(`/curriculums/versions/${ids.version}/credits`, { method: "PATCH", body: JSON.stringify({ totalCreditsRequired: 135 }) });
        assert.equal((await check(`/curriculums/versions/${ids.version}`)).data.totalCreditsRequired, 135);
        console.log("PASS: tạo/sửa chương trình, tạo phiên bản, thêm/sửa/xóa môn và tổng tín chỉ");

        const planBody = { curriculumVersion: ids.version, semesterNumber: 1, expectedCredits: 15, note: "Kiểm thử MongoDB" };
        await check("/curriculum-semester-plans", { method: "PUT", body: JSON.stringify(planBody) });
        const loaded = await check(`/curriculum-semester-plans/${ids.version}`);
        assert.equal(loaded.data[0].expectedCredits, 15);
        const reloaded = await check(`/curriculum-semester-plans/${ids.version}`);
        assert.equal(reloaded.data[0].note, planBody.note);
        await check("/curriculum-semester-plans", { method: "PUT", headers: { Authorization: `Bearer ${student}` }, status: 403, body: JSON.stringify(planBody) });
        await check(`/curriculums/versions/${ids.version}/subjects`, { method: "POST", headers: { Authorization: `Bearer ${student}` }, status: 403, body: JSON.stringify({ subject: ids.subject }) });
        await check(`/curriculums/versions/${ids.version}/status`, { method: "PATCH", status: 409, body: JSON.stringify({ status: "active" }) });
        await check(`/curriculums/versions/${ids.version}/credits`, { method: "PATCH", body: JSON.stringify({ totalCreditsRequired: 3 }) });
        await check(`/curriculums/versions/${ids.version}/status`, { method: "PATCH", body: JSON.stringify({ status: "active" }) });
        await check("/curriculum-semester-plans", { method: "PUT", status: 409, body: JSON.stringify({ ...planBody, expectedCredits: 25 }) });
        await check(`/curriculums/versions/${ids.version}/credits`, { method: "PATCH", status: 409, body: JSON.stringify({ totalCreditsRequired: 99 }) });
        assert.equal((await check(`/curriculum-semester-plans/${ids.version}`)).data[0].expectedCredits, 15);
        console.log("PASS: lưu/đọc lại kế hoạch, chặn Student và phiên bản không phải bản nháp");
    } catch (error) {
        failed = true;
        console.error("FAIL:", error.message);
    } finally {
        try {
            await Plan.deleteMany({ curriculumVersion: ids.version });
            await CurriculumSubject.deleteMany({ curriculumVersion: ids.version });
            await Semester.deleteOne({ _id: ids.semester });
            await StudentProfile.deleteOne({ _id: ids.student });
            await AdministrativeClass.deleteOne({ _id: ids.administrativeClass });
            await User.deleteOne({ _id: ids.user });
            await Version.deleteOne({ _id: ids.version });
            await Curriculum.deleteOne({ _id: ids.curriculum });
            await Subject.deleteOne({ _id: ids.subject });
            await Major.deleteOne({ _id: ids.major });
            await Faculty.deleteOne({ _id: ids.faculty });
            console.log("Đã xóa các bản ghi kiểm thử trong cơ sở dữ liệu riêng.");
        } catch (error) { failed = true; console.error("Không dọn được dữ liệu kiểm thử:", dbName, error.message); }
        if (server) await new Promise((resolve) => server.close(resolve));
        await mongoose.disconnect();
    }
    if (failed) process.exitCode = 1;
};

run().catch((error) => { console.error("Không thể chạy kiểm thử:", error.name, error.message); process.exitCode = 1; });
