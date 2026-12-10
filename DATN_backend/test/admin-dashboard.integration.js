require('dotenv').config({ quiet: true });
const mongoose = require('mongoose');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
async function main() {
  const dbName = `codex_admin_${randomUUID().replaceAll('-','')}`;
  await mongoose.connect(process.env.MONGODB_URI, { dbName, serverSelectionTimeoutMS: 5000 });
  const app = require('../src/app');
  const User = require('../src/modules/users/user.model');
  const Faculty = require('../src/modules/curriculums/faculty.model');
  const Role = require('../src/modules/system/models/role.model');
  const Permission = require('../src/modules/system/models/permission.model');
  const Semester = require('../src/modules/academic/models/semester.model');
  const CourseClass = require('../src/modules/attendance/models/course-class.model');
  const Record = require('../src/modules/academic/models/academic-record.model');
  const Alert = require('../src/modules/analytics/academic-alert.model');
  const Student = require('../src/modules/students/student-profile.model');
  const Audit = require('../src/modules/system/models/audit-log.model');
  const oid = () => new mongoose.Types.ObjectId();
  let server, failure;
  try {
    const permissions = await Permission.create(['users:manage','analytics:read','audit:read','roles:manage','permissions:manage','attendance:read','academic:read'].map(code => ({code,name:code,module:code.split(':')[0],action:code.split(':')[1]})));
    await Role.create({code:'admin', name:'Admin', permissions:permissions.map(p=>p._id)});
    await Role.create([{code:'instructor',name:'Instructor',permissions:permissions.filter(p=>p.code==='attendance:read').map(p=>p._id)},{code:'advisor',name:'Advisor',permissions:permissions.filter(p=>p.code==='academic:read').map(p=>p._id)}]);
    const faculty = await Faculty.create({facultyCode:'A', name:'Khoa A'});
    const password = `Test-${randomUUID()}`;
    const admin = await User.create({email:'admin@example.test',password,role:'admin',isVerified:true});
    for (const role of ['instructor','advisor','student']) await User.create({email:`${role}@example.test`,password,role,faculty:faculty._id});
    const [sem1,sem2] = [oid(),oid()];
    await Semester.collection.insertMany([{_id:sem1,semesterCode:'S1'},{_id:sem2,semesterCode:'S2'}]);
    const [s1,s2] = [oid(),oid()];
    await Student.collection.insertMany([{_id:s1,user:oid(),studentCode:'S1',faculty:{code:'A'},major:{code:'M'}},{_id:s2,user:oid(),studentCode:'S2',faculty:{code:'A'},major:{code:'M'}}]);
    await CourseClass.collection.insertMany([{_id:oid(),classCode:'C1',semester:sem1,status:'planned',instructor:null,gradingComponents:[]},{_id:oid(),classCode:'C2',semester:sem2,status:'ongoing',instructor:oid(),gradingComponents:[{weight:100}]}]);
    await Record.collection.insertMany([{_id:oid(),student:s1,subject:oid(),attemptNumber:1,semester:sem1,status:'pending',componentScores:[{score:8}]},{_id:oid(),student:s1,subject:oid(),attemptNumber:1,semester:sem1,status:'pending',componentScores:[{score:null}]},{_id:oid(),student:s2,subject:oid(),attemptNumber:1,semester:sem2,status:'confirmed'}]);
    await Alert.collection.insertMany([{_id:oid(),semester:sem1,student:s1,status:'active',type:'low_gpa',severity:'high'},{_id:oid(),semester:sem1,student:s1,status:'active',type:'failed_subject',severity:'medium'},{_id:oid(),semester:sem2,student:s2,status:'active',type:'low_gpa',severity:'high'}]);
    const log = await Audit.create({actor:admin._id,actorRole:'admin',action:'test',resource:'user',metadata:{password:'SECRET_PASSWORD',nested:{token:'SECRET_TOKEN'}}});
    server = await new Promise(resolve => { const s=app.listen(0,'127.0.0.1',()=>resolve(s)); });
    const request=async(path,{token,method='GET',body,status=200}={})=>{ const r=await fetch(`http://127.0.0.1:${server.address().port}/api${path}`,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},...(body?{body:JSON.stringify(body)}:{})}); const result=await r.json(); assert.equal(r.status,status,`${path}: ${result.message}`); return result.data; };
    const login=async role=>(await request('/auth/signin',{method:'POST',body:{email:`${role}@example.test`,password}})).accessToken;
    const token=await login('admin');
    for(const role of ['instructor','advisor','student']) {const t=await login(role); for(const path of ['/admin/dashboard','/admin/audit-logs','/admin/roles','/admin/permissions']) await request(path,{token:t,status:403}); await request(`/users/${admin._id}/staff-verification`,{token:t,method:'PATCH',body:{confirm:true},status:403});}
    const staff=await User.findOne({role:'instructor'}); await request(`/users/${staff._id}/staff-verification`,{token,method:'PATCH',body:{},status:400});
    const instructorToken = await login('instructor'); await request('/attendance/classes',{token:instructorToken,status:403});
    const verified=await request(`/users/${staff._id}/staff-verification`,{token,method:'PATCH',body:{confirm:true}}); assert.equal(verified.staffVerified,true); assert.equal(verified.isVerified,false);
    await request('/attendance/classes',{token:instructorToken});
    const advisor=await User.findOne({role:'advisor'}), advisorToken=await login('advisor'); await request('/advisors/me',{token:advisorToken,status:403});
    await request(`/users/${advisor._id}/staff-verification`,{token,method:'PATCH',body:{confirm:true}}); await request('/advisors/me',{token:advisorToken});
    assert.ok(await Audit.exists({action:'user:staff_verify',resourceId:staff._id,outcome:'success'}));
    const data=await request(`/admin/dashboard?semester=${sem1}`,{token}); assert.equal(data.users.total,4); assert.equal(data.education.faculties,1); assert.equal(data.education.students,2); assert.equal(data.courseClasses.total,1); assert.equal(data.courseClasses.noEnrollment,1); assert.equal(data.academicRecords.byStatus.pending,2); assert.equal(data.academicRecords.pendingCompleteComponents,1); assert.equal(data.alerts.total,2); assert.equal(data.alerts.studentsAtRisk,1); assert.equal(data.charts.studentsByFaculty[0].count,2);
    assert.equal((await request('/admin/dashboard',{token})).courseClasses.total,2);
    await request('/admin/dashboard?semester=bad',{token,status:400});
    const logs=await request(`/admin/audit-logs?actor=${admin._id}&action=test`,{token}); assert.equal(logs.total,1); const detail=await request(`/admin/audit-logs/${log._id}`,{token}); assert.ok(!JSON.stringify(detail).includes('SECRET')); assert.ok(!JSON.stringify(logs).includes('SECRET')); assert.ok(!JSON.stringify(data.recentActivities).includes('SECRET'));
    assert.equal((await request('/admin/roles',{token})).find(r=>r.code==='admin').permissions.length,7); assert.equal((await request('/admin/permissions',{token})).length,7);
    console.log('PASS: dashboard, lọc học kỳ, xác minh nhân sự, RBAC và ẩn dữ liệu nhạy cảm AuditLog');
  } catch(e) { failure=e; console.error(e); }
  finally { if(server) await new Promise(resolve=>server.close(resolve)); if (mongoose.connection.name === dbName && /^codex_admin_[a-f0-9]{32}$/.test(dbName)) for (const c of await mongoose.connection.db.listCollections().toArray()) await mongoose.connection.db.collection(c.name).deleteMany({}); await mongoose.disconnect(); }
  if(failure) process.exitCode=1;
}
main().catch(e=>{console.error(e);process.exitCode=1;});
