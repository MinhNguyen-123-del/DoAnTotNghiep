require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');

async function main() {
  const dbName = `codex_advisor_scope_${randomUUID().replaceAll('-', '')}`;
  await mongoose.connect(process.env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 5000 });
  const app = require('../src/app');
  const User = require('../src/modules/users/user.model');
  const Faculty = require('../src/modules/curriculums/faculty.model');
  const Major = require('../src/modules/curriculums/major.model');
  const Class = require('../src/modules/administrative-class/administrative-class.model');
  const Student = require('../src/modules/students/student-profile.model');
  const Role = require('../src/modules/system/models/role.model');
  const Permission = require('../src/modules/system/models/permission.model');
  let server;
  try {
    const academic = await Permission.create({ code: 'academic:read', name: 'academic:read', module: 'academic', action: 'read' });
    const attendance = await Permission.create({ code: 'attendance:read', name: 'attendance:read', module: 'attendance', action: 'read' });
    await Role.create([{code:'advisor',name:'Advisor',permissions:[academic._id]}, {code:'student',name:'Student',permissions:[academic._id]}, {code:'instructor',name:'Instructor',permissions:[attendance._id]}]);
    const faculty = await Faculty.create({facultyCode:'SCOPE',name:'Khoa kiểm thử'});
    const major = await Major.create({majorCode:'SCOPE',name:'Ngành kiểm thử',faculty:faculty._id});
    const password = `Test-${randomUUID()}`;
    const advisor = await User.create({email:'advisor@example.test',password,role:'advisor',faculty:faculty._id,staffVerified:true,isVerified:false});
    const studentUser = await User.create({email:'student@example.test',password,role:'student'});
    const instructor = await User.create({email:'instructor@example.test',password,role:'instructor',faculty:faculty._id,staffVerified:true,isVerified:false});
    const classId = new mongoose.Types.ObjectId(), outsideClassId = new mongoose.Types.ObjectId();
    await Class.collection.insertMany([{_id:classId,classCode:'SC01',className:'Lớp A',major:major._id,cohort:'K20',homeroomTeacher:advisor._id,status:'active'},{_id:outsideClassId,classCode:'SC02',className:'Lớp B',major:major._id,cohort:'K20',status:'active'}]);
    const ownedId = new mongoose.Types.ObjectId(), outsideId = new mongoose.Types.ObjectId();
    await Student.collection.insertMany([{_id:ownedId,user:studentUser._id,studentCode:'SCOPE01',fullName:'Sinh viên A',faculty:{code:'SCOPE'},major:{code:'SCOPE'},cohort:'K20',administrativeClass:classId},{_id:outsideId,user:new mongoose.Types.ObjectId(),studentCode:'SCOPE02',fullName:'Sinh viên B',faculty:{code:'SCOPE'},major:{code:'SCOPE'},cohort:'K20',administrativeClass:outsideClassId}]);
    server = await new Promise(resolve=>{const s=app.listen(0,'127.0.0.1',()=>resolve(s));});
    async function request(path, {token,method='GET',body,status=200}={}) { const r=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})});const json=await r.json();assert.equal(r.status,status,`${path}: ${json.message}`);return json.data; }
    async function login(email){return (await request('/auth/signin',{method:'POST',body:{email,password}})).accessToken;}
    const advisorToken=await login(advisor.email); const studentToken=await login(studentUser.email); const instructorToken=await login(instructor.email);
    const Feedback=require("../src/modules/study-plans/models/study-plan-feedback.model"),Notification=require("../src/modules/notifications/notification.model");
    await Feedback.collection.insertOne({student:ownedId,studyPlan:new mongoose.Types.ObjectId(),author:advisor._id,authorRole:"advisor",content:"Phản hồi kế hoạch cũ",feedbackType:"feedback",status:"active"});
    const first=await request(`/students/${ownedId}/consultations`,{token:advisorToken,method:"POST",body:{content:"Cố vấn chủ động hỗ trợ",topic:"academic"},status:201});
    assert.equal(first.message.context,"general"); assert.ok(await Notification.exists({recipient:studentUser._id,referenceId:first.message._id}));
    const reply=await request(`/students/${ownedId}/consultations`,{token:studentToken,method:"POST",body:{content:"Em cảm ơn",topic:"academic",parentFeedback:first.message._id},status:201});assert.ok(reply.message._id);assert.ok(await Notification.exists({recipient:advisor._id,referenceId:reply.message._id}));
    await request(`/students/${ownedId}/consultations`,{token:studentToken,method:"POST",body:{content:"Phản hồi sai ngữ cảnh",parentFeedback:String((await Feedback.findOne({content:"Phản hồi kế hoạch cũ"}))._id)},status:404});
    const history=await request(`/students/${ownedId}/consultations`,{token:studentToken});assert.equal(history.length,2);assert.ok(await Feedback.exists({studyPlan:{$ne:null},content:"Phản hồi kế hoạch cũ"}));
    await request(`/students/${outsideId}/consultations`,{token:advisorToken,status:403});await request(`/students/${outsideId}/consultations`,{token:studentToken,status:403});await request(`/students/${ownedId}/consultations`,{token:instructorToken,status:403});
    await request(`/academic/students/${ownedId}/records`,{token:advisorToken});
    await request(`/analytics/students/${ownedId}/alerts`,{token:advisorToken});
    await request(`/academic/students/${outsideId}/records`,{token:advisorToken,status:403});
    await User.updateOne({_id:advisor._id},{$set:{staffVerified:false,isVerified:false}});
    await request(`/academic/students/${ownedId}/records`,{token:advisorToken,status:403});
    await User.updateOne({_id:advisor._id},{$set:{isVerified:true}});
    await request(`/academic/students/${ownedId}/records`,{token:advisorToken});
    await User.updateOne({_id:advisor._id},{$set:{status:'locked'}});
    await request(`/academic/students/${ownedId}/records`,{token:advisorToken,status:401});
    await request(`/academic/students/${ownedId}/records`,{token:studentToken});
    await request(`/academic/students/${outsideId}/records`,{token:studentToken,status:403});
    await request('/attendance/classes',{token:instructorToken});
    await request(`/academic/students/${ownedId}/records`,{token:instructorToken,status:403});
    await User.updateOne({_id:instructor._id},{$set:{staffVerified:false,isVerified:false}});
    await request('/attendance/classes',{token:instructorToken,status:403});
    console.log('PASS: Advisor xác minh nhân sự, chưa xác minh, ngoài phạm vi, khóa, tương thích cũ và hồi quy Student/Instructor');
  } finally {
    if(server) await new Promise(resolve=>server.close(resolve));
    if(mongoose.connection.name===dbName && /^codex_advisor_scope_[a-f0-9]{32}$/.test(dbName)) for(const collection of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.collection(collection.name).deleteMany({});
    await mongoose.disconnect();
  }
}
main().catch(error=>{console.error(error);process.exitCode=1;});
