require("dotenv").config({quiet:true});
const mongoose=require("mongoose"),assert=require("node:assert/strict"),{randomUUID}=require("node:crypto");
async function main(){
 const dbName=`codex_semester_admin_${randomUUID().replaceAll("-","")}`;
 await mongoose.connect(process.env.MONGODB_URI,{dbName,serverSelectionTimeoutMS:5000});
 require("../src/app");
 const Semester=require("../src/modules/academic/models/semester.model"),Course=require("../src/modules/attendance/models/course-class.model"),Enrollment=require("../src/modules/attendance/models/course-enrollment.model"),Student=require("../src/modules/students/student-profile.model"),Exam=require("../src/modules/academic/exam-schedule/exam-schedule.model"),Record=require("../src/modules/academic/models/academic-record.model"),service=require("../src/modules/academic/semester-admin.service");
 const id=()=>new mongoose.Types.ObjectId();
 try{
  const sem=id(),future=id(),past=id(),cancelled=id(),deleted=id(),c1=id(),c2=id(),s1=id(),s2=id();
  const common={semesterName:"Test",academicYear:"2026",startDate:new Date("2026-12-08"),endDate:new Date("2026-12-10"),status:"upcoming"};
  await Semester.collection.insertMany([{...common,_id:sem,semesterCode:"T1"},{...common,_id:future,semesterCode:"T2",startDate:new Date("2026-12-09")},{...common,_id:past,semesterCode:"T3",startDate:new Date("2026-12-01"),endDate:new Date("2026-12-07")},{...common,_id:cancelled,semesterCode:"T4",status:"cancelled"},{...common,_id:deleted,semesterCode:"T5",isDeleted:true}]);
  await service.syncStatuses(new Date("2026-12-07T17:30:00Z"));
  assert.equal((await Semester.findById(sem)).status,"ongoing");assert.equal((await Semester.findById(future)).status,"upcoming");assert.equal((await Semester.findById(past)).status,"completed");assert.equal((await Semester.findById(cancelled)).status,"cancelled");assert.equal((await Semester.findById(deleted)).status,"upcoming");
  await Course.collection.insertMany([{_id:c1,classCode:"A",semester:sem},{_id:c2,classCode:"B",semester:sem}]);
  await Student.collection.insertMany([{_id:s1,studentCode:"SV01",fullName:"Nguyen A"},{_id:s2,studentCode:"SV02",fullName:"Nguyen B"}]);
  await Enrollment.collection.insertMany([{courseClass:c1,student:s1,status:"enrolled"},{courseClass:c2,student:s1,status:"enrolled"},{courseClass:c1,student:s2,status:"dropped"}]);
  await Exam.collection.insertMany([{courseClass:c1,status:"scheduled",startAt:new Date()},{courseClass:c2,status:"cancelled",startAt:new Date()}]);
  await Record.collection.insertMany([{semester:sem,status:"pending"},{semester:sem,status:"confirmed"},{semester:sem,status:"rejected"}]);
  const counts=(await service.summary([sem])).get(String(sem));assert.deepEqual(counts,{courseClasses:2,students:1,exams:1,pending:1,confirmed:1,rejected:1});
  let result=await service.details(String(sem),"students",{search:"SV01"});assert.equal(result.total,1);assert.equal(result.items[0].courseCount,2);
  result=await service.details(String(sem),"students",{search:"SV02"});assert.equal(result.total,0);
  result=await service.details(String(sem),"classes",{});assert.equal(result.total,2);assert.equal(result.items.find(x=>x.classCode==="A").studentCount,1);
  result=await service.details(String(sem),"exams",{});assert.equal(result.total,2);
  await assert.rejects(service.details(String(deleted),"overview",{}),e=>e.statusCode===404);
  console.log("PASS: trạng thái theo ngày Việt Nam, ghi danh duy nhất, lọc, thống kê và chi tiết học kỳ");
 }finally{if(mongoose.connection.name===dbName&&/^codex_semester_admin_[a-f0-9]{32}$/.test(dbName))await mongoose.connection.dropDatabase();await mongoose.disconnect();}
}
main().catch(e=>{console.error(e);process.exitCode=1;});
