const mongoose=require("mongoose");
const Link=require("./cohort-semester.model");
const Version=require("../curriculums/curriculum-version.model");
const Curriculum=require("../curriculums/curriculum.model");
const Semester=require("./models/semester.model");
const Student=require("../students/student-profile.model");
const Class=require("../administrative-class/administrative-class.model");
const Entry=require("../curriculums/curriculum-subject.model");
const Course=require("../attendance/models/course-class.model");
const Enrollment=require("../attendance/models/course-enrollment.model");
const Exam=require("./exam-schedule/exam-schedule.model");
const Record=require("./models/academic-record.model");
const Audit=require("../system/models/audit-log.model");
const {withSemesterLock}=require("./semester-lifecycle.service");
const fail=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
const valid=id=>mongoose.isValidObjectId(id);

async function cohorts(){
 const versions=await Version.find({status:"active"}).populate({path:"curriculum",select:"curriculumCode name major status",populate:{path:"major",select:"name majorCode faculty",populate:{path:"faculty",select:"name facultyCode"}}}).lean();
 const validVersions=versions.filter(v=>v.curriculum?.major&&v.curriculum.status==="active");
 const ids=validVersions.map(v=>v._id);
 const [students,links,classes]=await Promise.all([
  Student.aggregate([{$match:{curriculumVersion:{$in:ids}}},{$group:{_id:"$curriculumVersion",count:{$sum:1},year:{$max:"$admissionYear"}}}]),
  Link.aggregate([{$match:{curriculumVersion:{$in:ids},isDeleted:{$ne:true}}},{$group:{_id:"$curriculumVersion",count:{$sum:1}}}]),
  Class.find({major:{$in:validVersions.map(v=>v.curriculum.major._id)}}).select("major cohort").lean()
 ]);
 const studentMap=new Map(students.map(x=>[String(x._id),x])),linkMap=new Map(links.map(x=>[String(x._id),x.count]));
 return validVersions.map(v=>({versionId:v._id,versionCode:v.versionCode,versionName:v.name,cohort:v.cohort,curriculum:v.curriculum,students:studentMap.get(String(v._id))?.count??0,admissionYear:studentMap.get(String(v._id))?.year??null,classes:classes.filter(c=>String(c.major)===String(v.curriculum.major._id)&&String(c.cohort).trim().toUpperCase()===String(v.cohort).trim().toUpperCase()).length,semesters:linkMap.get(String(v._id))??0})).sort((a,b)=>(b.admissionYear??0)-(a.admissionYear??0)||String(a.cohort).localeCompare(String(b.cohort),"vi"));
}
async function list(versionId,deleted=false){
 if(!valid(versionId))throw fail("Phiên bản không hợp lệ");
 const links=await Link.find({curriculumVersion:versionId,isDeleted:deleted}).populate("semester","semesterCode semesterName academicYear startDate endDate status isDeleted").populate("deletedBy","email").sort({semesterNumber:1}).lean();
 const [subjects,courses,enrollments]=await Promise.all([
  Entry.aggregate([{$match:{curriculumVersion:new mongoose.Types.ObjectId(versionId),recommendedSemester:{$ne:null}}},{$group:{_id:"$recommendedSemester",count:{$sum:1},credits:{$sum:"$credits"}}}]),
  Course.aggregate([{$match:{cohortSemester:{$in:links.map(l=>l._id)}}},{$group:{_id:"$cohortSemester",count:{$sum:1}}}]),
  Enrollment.aggregate([{$match:{status:"enrolled"}},{$lookup:{from:Course.collection.name,localField:"courseClass",foreignField:"_id",as:"course"}},{$unwind:"$course"},{$match:{"course.cohortSemester":{$in:links.map(l=>l._id)}}},{$lookup:{from:Student.collection.name,localField:"student",foreignField:"_id",as:"student"}},{$unwind:"$student"},{$match:{"student.curriculumVersion":new mongoose.Types.ObjectId(versionId)}},{$group:{_id:{link:"$course.cohortSemester",student:"$student._id"}}},{$group:{_id:"$_id.link",count:{$sum:1}}}])
 ]);
 return links.map(l=>{const s=subjects.find(x=>x._id===l.semesterNumber);return {...l,subjectCount:s?.count??0,credits:s?.credits??0,courseCount:courses.find(x=>String(x._id)===String(l._id))?.count??0,studentCount:enrollments.find(x=>String(x._id)===String(l._id))?.count??0};});
}
async function save(req,id){
 const {curriculumVersion,semesterNumber,semester}=req.body||{};
 if(!valid(curriculumVersion)||!valid(semester)||!Number.isInteger(semesterNumber)||semesterNumber<1||semesterNumber>30)throw fail("Thông tin liên kết học kỳ không hợp lệ");
 const [version,actual]=await Promise.all([Version.findOne({_id:curriculumVersion,status:"active"}).lean(),Semester.findOne({_id:semester,isDeleted:{$ne:true},status:{$ne:"cancelled"}}).lean()]);
 if(!version||!actual)throw fail("Phiên bản hoặc học kỳ thực tế không hợp lệ",422);
 if(!await Curriculum.exists({_id:version.curriculum,status:"active",major:{$ne:null}}))throw fail("Chương trình đào tạo không hợp lệ",422);
 const current=id?await Link.findOne({_id:id,isDeleted:false}).lean():null;
 if(id&&!current)throw fail("Không tìm thấy học kỳ của khóa",404);
 const lockIds=[...new Set([String(semester),...(current?[String(current.semester)]:[])])].sort();
 const locked=async index=>index===lockIds.length?perform():withSemesterLock(lockIds[index],()=>locked(index+1));
 const perform=async()=>{
 if(!await Semester.exists({_id:semester,isDeleted:{$ne:true},status:{$ne:"cancelled"}}))throw fail("Học kỳ thực tế không hợp lệ",422);
 if(current&&(String(current.curriculumVersion)!==String(curriculumVersion)||current.semesterNumber!==semesterNumber||String(current.semester)!==String(semester))&&await Course.exists({cohortSemester:id}))throw fail("Không thể đổi liên kết vì đã có lớp học phần triển khai",409);
 const audit=await Audit.create({actor:req.user.userId,actorRole:"admin",action:id?"cohort_semester:update":"cohort_semester:create",resource:"CohortSemester",resourceId:id||null,outcome:"failure"});
 try{
  const row=id?await Link.findOneAndUpdate({_id:id,isDeleted:false},{$set:{curriculumVersion,semesterNumber,semester}},{returnDocument:"after",runValidators:true}):await Link.create({curriculumVersion,semesterNumber,semester});
  await Audit.updateOne({_id:audit._id},{$set:{outcome:"success",resourceId:row._id}});
  return row;
 }catch(e){if(e.code===11000)throw fail("Kỳ thứ đã được thiết lập cho phiên bản này, kể cả trong thùng rác",409);throw e;}
 };
 return locked(0);
}
async function change(req,id,restore){
 if(!valid(id))throw fail("Học kỳ không hợp lệ");
 const row=await Link.findOne({_id:id,isDeleted:restore}).lean();if(!row)throw fail("Không tìm thấy học kỳ của khóa",404);
 return withSemesterLock(row.semester,async()=>{
 if(restore&&!await Semester.exists({_id:row.semester,isDeleted:{$ne:true}}))throw fail("Học kỳ thực tế đang bị xóa; cần khôi phục trước",409);
 const audit=await Audit.create({actor:req.user.userId,actorRole:"admin",action:restore?"cohort_semester:restore":"cohort_semester:delete",resource:"CohortSemester",resourceId:row._id,outcome:"failure"});
 const result=await Link.findOneAndUpdate({_id:id,isDeleted:restore},{$set:{isDeleted:!restore,deletedAt:restore?null:new Date(),deletedBy:restore?null:req.user.userId}},{returnDocument:"after"});
 if(!result)throw fail("Dữ liệu đã thay đổi, vui lòng tải lại",409);
 await Audit.updateOne({_id:audit._id},{$set:{outcome:"success"}});return result;
 });
}
async function detail(id){
 if(!valid(id))throw fail("Học kỳ không hợp lệ");
 const link=await Link.findOne({_id:id,isDeleted:false}).populate("semester").populate({path:"curriculumVersion",populate:{path:"curriculum",populate:{path:"major",populate:{path:"faculty"}}}}).lean();
 if(!link)throw fail("Không tìm thấy học kỳ của khóa",404);
 const subjects=await Entry.find({curriculumVersion:link.curriculumVersion._id,recommendedSemester:link.semesterNumber}).populate("subject","subjectCode subjectName credits").lean();
 const courses=await Course.find({cohortSemester:link._id}).populate("subject","subjectCode subjectName credits").populate("semester","semesterName").populate("instructor","email").populate({path:"administrativeClass",select:"classCode className cohort major",populate:{path:"major",select:"faculty"}}).lean();
 const courseIds=courses.map(c=>c._id);
 const [enrollments,exams,records]=await Promise.all([Enrollment.find({courseClass:{$in:courseIds},status:"enrolled"}).populate({path:"student",select:"studentCode fullName administrativeClass curriculumVersion",populate:{path:"administrativeClass",select:"classCode"}}).lean(),Exam.find({courseClass:{$in:courseIds}}).populate({path:"courseClass",select:"classCode subject",populate:{path:"subject",select:"subjectName"}}).lean(),Record.aggregate([{$match:{courseClass:{$in:courseIds}}},{$group:{_id:"$status",count:{$sum:1}}}])]);
 const eligible=enrollments.filter(e=>String(e.student?.curriculumVersion)===String(link.curriculumVersion._id));
 const students=new Map(),counts=new Map();
 for(const item of eligible){const key=String(item.student._id);const current=students.get(key)||{...item.student,courseCount:0};current.courseCount++;students.set(key,current);const course=String(item.courseClass);counts.set(course,(counts.get(course)||0)+1);}
 const classes=new Map(courses.filter(c=>c.administrativeClass).map(c=>[String(c.administrativeClass._id),c.administrativeClass]));
 return {link,subjects,courses:courses.map(c=>({...c,studentCount:counts.get(String(c._id))||0})),classes:[...classes.values()],students:[...students.values()],exams,records};
}
async function gradeOptions(id){
 if(!valid(id))throw fail("Học kỳ của khóa không hợp lệ");
 const link=await Link.findOne({_id:id,isDeleted:false}).populate({path:"curriculumVersion",populate:{path:"curriculum",select:"major"}}).lean();
 if(!link||!link.curriculumVersion?.curriculum?.major)throw fail("Không tìm thấy học kỳ hoặc ngành của khóa",404);
 const version=link.curriculumVersion;
 const [classes,students]=await Promise.all([
  Class.find({major:version.curriculum.major,cohort:{$regex:`^${String(version.cohort).replace(/[.*+?^${}()|[\]\\]/g,"\\$&")}$`,$options:"i"}}).select("classCode className").sort({classCode:1}).lean(),
  Student.find({curriculumVersion:version._id}).select("_id administrativeClass").lean()
 ]);
 const studentMap=new Map(students.map(s=>[String(s._id),s]));
 const enrollments=await Enrollment.find({student:{$in:students.map(s=>s._id)},status:"enrolled"}).select("student courseClass").lean();
 const courses=await Course.find({semester:link.semester,$or:[{cohortSemester:link._id},{_id:{$in:enrollments.map(e=>e.courseClass)}}]}).populate("subject","subjectCode subjectName credits").populate("semester","semesterName").populate("instructor","email").populate({path:"administrativeClass",select:"classCode className major",populate:{path:"major",select:"faculty"}}).sort({name:1}).lean();
 const courseIds=new Set(courses.map(c=>String(c._id))),byCourse=new Map();
 for(const e of enrollments){const key=String(e.courseClass);if(!courseIds.has(key))continue;const student=studentMap.get(String(e.student));if(!student)continue;const list=byCourse.get(key)||[];list.push({studentId:String(e.student),classId:student.administrativeClass?String(student.administrativeClass):null});byCourse.set(key,list);}
 return {classes,courses:courses.map(course=>({...course,scopedStudents:byCourse.get(String(course._id))||[]}))};
}
module.exports={cohorts,list,save,change,detail,gradeOptions};
