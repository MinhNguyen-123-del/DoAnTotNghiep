require("dotenv").config({ quiet:true });
const mongoose = require("mongoose");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
async function main() {
  const dbName=`codex_class_${randomUUID().replaceAll("-","")}`;
  await mongoose.connect(process.env.MONGODB_URI,{dbName,serverSelectionTimeoutMS:5000});
  const app=require("../src/app"), User=require("../src/modules/users/user.model"), Faculty=require("../src/modules/curriculums/faculty.model"), Major=require("../src/modules/curriculums/major.model"), Class=require("../src/modules/administrative-class/administrative-class.model"), Student=require("../src/modules/students/student-profile.model"), Course=require("../src/modules/attendance/models/course-class.model"), Audit=require("../src/modules/system/models/audit-log.model");
  let server,failure;
  try {
    const password=`Password-${randomUUID()}`; const admin=await User.create({email:"admin@test.edu",password,role:"admin"}); const studentUser=await User.create({email:"student@test.edu",password,role:"student"});
    const [f1,f2]=await Faculty.create([{facultyCode:"F1",name:"Khoa 1"},{facultyCode:"F2",name:"Khoa 2"}]);
    const [m1,m2]=await Major.create([{majorCode:"M1",name:"Ngành 1",faculty:f1._id},{majorCode:"M2",name:"Ngành 2",faculty:f2._id}]);
    const advisor=await User.create({email:"advisor@test.edu",password,role:"advisor",faculty:f1._id,isVerified:true});
    const [empty,linked,legacy]=await Class.create([{classCode:"CLASS1",className:"Lớp 1",major:m1._id,cohort:"K20"},{classCode:"CLASS2",className:"Lớp 2",major:m1._id,cohort:"K20"},{classCode:"CLASS3",className:"Cũ",major:m1._id,cohort:"2025"}]);
    await Student.create({user:studentUser._id,studentCode:"SV1",fullName:"Tên",cohort:"K20",admissionYear:2020,administrativeClass:linked._id,faculty:{code:"F1",name:"Khoa 1"},major:{code:"M1",name:"Ngành 1"}});
    server=await new Promise(resolve=>{const s=app.listen(0,"127.0.0.1",()=>resolve(s));});
    const request=async(path,{token,method="GET",body,status=200}={})=>{const response=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method,headers:{"Content-Type":"application/json",...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const data=await response.json();assert.equal(response.status,status,`${path}: ${data.message}`);return data.data;};
    const login=async email=>(await request("/auth/signin",{method:"POST",body:{email,password}})).accessToken;
    const token=await login(admin.email), studentToken=await login(studentUser.email);
    const patch=async(id,body,status=200,t=token)=>request(`/administrative-classes/${id}`,{token:t,method:"PATCH",body,status});
    await patch(empty._id,{cohort:"K21"},403,studentToken);
    const changed=await patch(empty._id,{classCode:"new-code",className:"Tên mới",major:String(m2._id),cohort:"K21",note:"Ghi chú"});assert.equal(changed.classCode,"NEW-CODE");assert.equal(changed.cohort,"K21");assert.equal(String(changed.major),String(m2._id));
    await patch(empty._id,{classCode:"CLASS2"},409);
    await patch(empty._id,{homeroomTeacher:String(advisor._id)},403);
    await patch(empty._id,{cohort:"2025"},400);
    await patch(legacy._id,{className:"Cũ sửa"});assert.equal((await Class.findById(legacy._id)).cohort,"2025");
    await patch(linked._id,{cohort:"K21"},409);await patch(linked._id,{major:String(m2._id)},409);await patch(linked._id,{status:"inactive"},409);
    const subject=new mongoose.Types.ObjectId(), semester=new mongoose.Types.ObjectId(); await Course.create({classCode:"COURSE",name:"Học phần",subject,semester,administrativeClass:empty._id,totalSessions:1,maxAllowedAbsences:1});
    await patch(empty._id,{cohort:"K22"},409);assert.equal((await Student.findOne({user:studentUser._id})).cohort,"K20");
    assert.ok(await Audit.exists({action:"administrative_class:update",resourceId:empty._id,outcome:"success"}));
    console.log("PASS: cập nhật lớp, khóa cũ, kiểm tra dữ liệu liên kết, cố vấn, mã trùng, phân quyền, audit");
  } catch(e){failure=e;console.error("FAIL:",e);} finally {if(server)await new Promise(resolve=>server.close(resolve));if(mongoose.connection.name===dbName && /^codex_class_[a-f0-9]{32}$/.test(dbName))for(const c of await mongoose.connection.db.listCollections().toArray())await mongoose.connection.db.collection(c.name).deleteMany({});await mongoose.disconnect();}
  if(failure)process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1});
