const mongoose=require("mongoose");
const {randomUUID}=require("node:crypto");
const Version=require("./curriculum-version.model");
const Curriculum=require("./curriculum.model");
const Entry=require("./curriculum-subject.model");
const Class=require("../administrative-class/administrative-class.model");
const Course=require("../attendance/models/course-class.model");
const Enrollment=require("../attendance/models/course-enrollment.model");
const Student=require("../students/student-profile.model");
const Record=require("../academic/models/academic-record.model");
const Progress=require("../academic/models/student-semester-progress.model");
const Plan=require("../study-plans/models/study-plan.model");
const Planned=require("../study-plans/models/planned-course.model");
const Audit=require("../system/models/audit-log.model");
const fail=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});

async function withVersionLock(id,operation){
 if(!mongoose.isValidObjectId(id))throw fail("Phiên bản không hợp lệ");
 const token=randomUUID();
 const version=await Version.findOneAndUpdate({_id:id,operationLock:null},{$set:{operationLock:token}},{returnDocument:"after",timestamps:false}).select("+operationLock");
 if(!version)throw await Version.exists({_id:id})?fail("Phiên bản đang được xử lý, vui lòng thử lại",409):fail("Không tìm thấy phiên bản",404);
 try{return await operation(version);}finally{await Version.updateOne({_id:id,operationLock:token},{$set:{operationLock:null}},{timestamps:false});}
}

async function allocate(id,changes,actor){
 if(!Array.isArray(changes)||!changes.length||changes.length>500)throw fail("Danh sách phân bổ không hợp lệ");
 const ids=changes.map(x=>x?.entryId);
 if(ids.some(x=>!mongoose.isValidObjectId(x))||new Set(ids.map(String)).size!==ids.length||changes.some(x=>!x||Object.keys(x).some(k=>!["entryId","recommendedSemester"].includes(k))||(x.recommendedSemester!==null&&(!Number.isInteger(x.recommendedSemester)||x.recommendedSemester<1||x.recommendedSemester>30))))throw fail("Học kỳ khuyến nghị phải là số nguyên từ 1 đến 30 hoặc để trống");
 return withVersionLock(id,async version=>{
  if(!["draft","active"].includes(version.status))throw fail("Chỉ được phân bổ cho phiên bản bản nháp hoặc đang áp dụng",409);
  const entries=await Entry.find({_id:{$in:ids},curriculumVersion:id}).lean();
  if(entries.length!==ids.length)throw fail("Có học phần không thuộc phiên bản",422);
  const requested=new Map(changes.map(x=>[String(x.entryId),x.recommendedSemester]));
  const changed=entries.filter(x=>(x.recommendedSemester??null)!==requested.get(String(x._id)));
  if(!changed.length)return {updated:0};
  if(version.status==="active"){
   const curriculum=await Curriculum.findById(version.curriculum).lean();
   if(!curriculum?.major)throw fail("Chương trình chưa liên kết ngành; không thể kiểm tra ảnh hưởng",409);
   const classes=await Class.find({major:curriculum.major,cohort:{$regex:`^${String(version.cohort).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}$`,$options:"i"}}).select("_id").lean();
   const students=await Student.find({curriculumVersion:id}).select("_id").lean();
   const studentIds=students.map(s=>s._id),subjectIds=changed.map(e=>e.subject);
   const [course,record,progress,plans,subjectCourses]=await Promise.all([Course.exists({administrativeClass:{$in:classes.map(c=>c._id)},subject:{$in:subjectIds}}),Record.exists({student:{$in:studentIds},subject:{$in:subjectIds}}),Progress.exists({student:{$in:studentIds}}),Plan.find({student:{$in:studentIds}}).select("_id").lean(),Course.find({subject:{$in:subjectIds}}).select("_id").lean()]);
   const [planned,enrollment]=await Promise.all([Planned.exists({studyPlan:{$in:plans.map(p=>p._id)},subject:{$in:subjectIds}}),Enrollment.exists({student:{$in:studentIds},courseClass:{$in:subjectCourses.map(c=>c._id)}})]);
   if(course||record||progress||planned||enrollment)throw fail("Không thể thay đổi: học phần đã có lớp triển khai, ghi danh, kết quả, kế hoạch hoặc sinh viên đã có tiến độ học kỳ liên quan. Cần kiểm tra nghiệp vụ trước.",409);
  }
  const log=await Audit.create({actor:actor.userId,actorRole:"admin",action:"curriculum:allocate_semesters",resource:"CurriculumVersion",resourceId:version._id,outcome:"failure",metadata:{entryIds:changed.map(x=>String(x._id)),count:changed.length}});
  const branches=changed.map(x=>({case:{$eq:["$_id",x._id]},then:requested.get(String(x._id))}));
  const result=await Entry.updateMany({_id:{$in:changed.map(x=>x._id)},curriculumVersion:id},[{$set:{recommendedSemester:{$switch:{branches,default:"$recommendedSemester"}},updatedAt:"$$NOW"}}],{updatePipeline:true,timestamps:false});
  if(result.matchedCount!==changed.length)throw fail("Dữ liệu học phần đã thay đổi; vui lòng tải lại và kiểm tra",409);
  await Audit.updateOne({_id:log._id},{$set:{outcome:"success"}});
  return {updated:result.modifiedCount};
 });
}
module.exports={withVersionLock,allocate};
