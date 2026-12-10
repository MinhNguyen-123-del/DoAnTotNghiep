require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");

async function main() {
    const dbName = `codex_student_${randomUUID().replaceAll("-", "")}`;
    await mongoose.connect(process.env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 5000 });
    const app = require("../src/app");
    const User = require("../src/modules/users/user.model");
    const Student = require("../src/modules/students/student-profile.model");
    const Faculty = require("../src/modules/curriculums/faculty.model");
    const Major = require("../src/modules/curriculums/major.model");
    const Curriculum = require("../src/modules/curriculums/curriculum.model");
    const Version = require("../src/modules/curriculums/curriculum-version.model");
    const AdminClass = require("../src/modules/administrative-class/administrative-class.model");
    const Role = require("../src/modules/system/models/role.model");
    const Permission = require("../src/modules/system/models/permission.model");
    const Audit = require("../src/modules/system/models/audit-log.model");
    let server, failure;
    const originalSave = Student.prototype.save;
    try {
        const permission = await Permission.create({ code:"users:manage", name:"Quản lý", module:"users", action:"manage" });
        await Role.create({ code:"admin", name:"Admin", permissions:[permission._id] });
        const password = `Pw-${randomUUID()}`;
        for (const role of ["admin","instructor","advisor","student"]) await User.create({ email:`${role}@test.edu`, password, role });
        const faculty = await Faculty.create({ facultyCode:"TEST-F", name:"Khoa" });
        const major = await Major.create({ majorCode:"TEST-M", name:"Ngành", faculty:faculty._id });
        const curriculum = await Curriculum.create({ curriculumCode:"TEST-C", name:"Chương trình", major:major._id });
        const version = await Version.create({ curriculum:curriculum._id, versionCode:"V1", name:"Phiên bản", cohort:"K20", totalCreditsRequired:120, status:"active" });
        const version26 = await Version.create({ curriculum:curriculum._id, versionCode:"V26", name:"Phiên bản K26", cohort:"K26", totalCreditsRequired:120, status:"active" });
        const class1 = await AdminClass.create({ classCode:"TEST-CLASS", className:"Lớp", major:major._id, cohort:"K20" });
        const otherClass = await AdminClass.create({ classCode:"TEST-OTHER", className:"Khác khóa", major:major._id, cohort:"K21" });
        server = await new Promise(resolve => { const instance = app.listen(0, "127.0.0.1", () => resolve(instance)); });
        async function request(path, { token, method="GET", body, status=200 } = {}) { const response = await fetch(`http://127.0.0.1:${server.address().port}/api${path}`, { method, headers:{ "Content-Type":"application/json", ...(token ? { Authorization:`Bearer ${token}` } : {}) }, ...(body ? { body:JSON.stringify(body) } : {}) }); const result=await response.json(); assert.equal(response.status,status,`${path}: ${result.message}`); return result; }
        async function login(role) { return (await request("/auth/signin", { method:"POST", body:{ email:`${role}@test.edu`,password } })).data.accessToken; }
        const token = await login("admin");
        const body = { email:"new@test.edu", password, studentCode:"SV001", fullName:"Sinh viên", facultyId:String(faculty._id), majorId:String(major._id), curriculumVersion:String(version._id), cohort:"K20", admissionYear:2020, administrativeClass:String(class1._id) };
        const availableVersions = (await request("/curriculums/versions", { token })).data;
        assert.ok(availableVersions.some(v => v.cohort === "K20" && v.status === "active"));
        assert.ok(availableVersions.some(v => v.cohort === "K26" && v.status === "active"));
        await request("/students/with-account", { token, method:"POST", body:{...body,curriculum:String(new mongoose.Types.ObjectId())}, status:422 });
        const k26=await request("/students/with-account", { token, method:"POST", body:{...body,email:"k26@test.edu",studentCode:"SV026",curriculum:String(curriculum._id),curriculumVersion:String(version26._id),cohort:"K26",admissionYear:2026,administrativeClass:undefined}, status:201 });
        assert.equal(k26.data.curriculumVersion,String(version26._id));
        const duplicateVersionId = new mongoose.Types.ObjectId();
        await Version.collection.insertOne({ _id:duplicateVersionId, curriculum:curriculum._id, versionCode:"V20D", name:"Trùng khóa", cohort:"k20", totalCreditsRequired:120, status:"active" });
        await request("/students/with-account", { token, method:"POST", body:{...body,email:"ambiguous@test.edu",studentCode:"AMB001"}, status:422 });
        await Version.deleteOne({_id:duplicateVersionId});
        for (const role of ["instructor","advisor","student"]) await request("/students/with-account", { token:await login(role), method:"POST", body, status:403 });
        await request("/students/with-account", { token, method:"POST", body:{...body,password:"short"}, status:400 });
        await request("/students/with-account", { token, method:"POST", body:{...body,administrativeClass:String(otherClass._id)}, status:422 });
        await request("/students/with-account", { token, method:"POST", body:{...body,cohort:"K21"}, status:422 });
        const created = (await request("/students/with-account", { token, method:"POST", body, status:201 })).data;
        assert.equal(created.user.role,"student"); assert.equal(created.user.isVerified,false); assert.equal(created.user.password,undefined); assert.equal(created.administrativeClass,String(class1._id));
        const stored = await User.findById(created.user._id).select("+password +provisioningToken"); assert.equal(stored.provisioningToken,null); assert.notEqual(stored.password,password); assert.equal(await stored.comparePassword(password),true);
        const signin = await request("/auth/signin", { method:"POST", body:{email:body.email,password} }); assert.ok(signin.data.accessToken);
        await request("/students/with-account", { token, method:"POST", body, status:409 });
        await request("/students/with-account", { token, method:"POST", body:{...body,email:"other@test.edu"}, status:409 });
        Student.prototype.save = async function(...args) { if (this.studentCode === "FAIL001") throw Object.assign(new Error("Lỗi lưu thử nghiệm"), {statusCode:500}); return originalSave.apply(this,args); };
        await request("/students/with-account", { token, method:"POST", body:{...body,email:"fail@test.edu",studentCode:"FAIL001"}, status:500 });
        Student.prototype.save = originalSave;
        assert.equal(await User.exists({email:"fail@test.edu"}),null); assert.ok(await User.exists({email:body.email}));
        const logs = await Audit.find({action:"student:account_create"}).lean(); assert.ok(logs.some(x=>x.outcome === "success")); assert.equal(JSON.stringify(logs).includes(password),false);
        const existing = await User.create({ email:"existing@test.edu", password, role:"student" });
        const existingResult = (await request("/students", { token, method:"POST", body:{...body, user:String(existing._id), studentCode:"OLD001", curriculum:String(curriculum._id)}, status:201 })).data;
        assert.equal(existingResult.administrativeClass,String(class1._id));
        const statistics=(await request("/students/statistics",{token})).data; assert.equal(statistics.total,3); assert.equal(statistics.unassigned,1); assert.equal(statistics.cohorts.find(x=>x.cohort==="K20").count,2); assert.equal(statistics.cohorts[0].cohort,"K26");
        const filtered=await request(`/students?faculty=${faculty._id}&major=${major._id}&cohort=K26`,{token}); assert.equal(filtered.total,1); assert.equal(filtered.data[0].studentCode,"SV026");
        for (const role of ["instructor","advisor","student"]) await request("/students/statistics",{token:await login(role),status:403});
        Student.prototype.save = async function(...args) { if (this.studentCode === "SAVED001") { await originalSave.apply(this,args); throw Object.assign(new Error("Lỗi sau khi ghi hồ sơ"), {statusCode:500}); } return originalSave.apply(this,args); };
        await request("/students/with-account", { token, method:"POST", body:{...body,email:"saved@test.edu",studentCode:"SAVED001"}, status:500 });
        Student.prototype.save = originalSave;
        const savedUser = await User.findOne({email:"saved@test.edu"}).select("+provisioningToken"); assert.equal(savedUser.status,"inactive"); assert.ok(savedUser.provisioningToken); assert.ok(await Student.exists({user:savedUser._id}));
        console.log("PASS: tạo, đăng nhập, dữ liệu trùng, validation, phân quyền, rollback và audit");
    } catch(e) { failure=e; console.error("FAIL:",e); }
    finally { Student.prototype.save = originalSave; if(server) await new Promise(resolve=>server.close(resolve)); if(mongoose.connection.name===dbName && /^codex_student_[a-f0-9]{32}$/.test(dbName)) for(const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.collection(c.name).deleteMany({}); await mongoose.disconnect(); }
    if(failure) process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
