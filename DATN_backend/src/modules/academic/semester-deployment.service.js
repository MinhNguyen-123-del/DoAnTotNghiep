const mongoose=require("mongoose");
const {createHash}=require("node:crypto");
const Semester=require("./models/semester.model");
const Faculty=require("../curriculums/faculty.model");
const Major=require("../curriculums/major.model");
const Curriculum=require("../curriculums/curriculum.model");
const Version=require("../curriculums/curriculum-version.model");
const CurriculumSubject=require("../curriculums/curriculum-subject.model");
const AdministrativeClass=require("../administrative-class/administrative-class.model");
const Student=require("../students/student-profile.model");
const Course=require("../attendance/models/course-class.model");
const Enrollment=require("../attendance/models/course-enrollment.model");
const Plan=require("../study-plans/models/study-plan.model");
const PlannedCourse=require("../study-plans/models/planned-course.model");
const Audit=require("../system/models/audit-log.model");
const CohortSemester=require("./cohort-semester.model");
const attendance=require("../attendance/attendance.service");
const {withSemesterLock}=require("./semester-lifecycle.service");
const {syncStatuses}=require("./semester-admin.service");
const {withVersionLock}=require("../curriculums/curriculum-allocation.service");
const fail=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
const normalize=value=>String(value||"").trim().toUpperCase();
const escape=value=>value.replace(/[.*+?^${}()|[\]\\]/g,"\\$&");

async function prepare(semesterId,data) {
 if(!data||typeof data!=="object"||Array.isArray(data))throw fail("Dữ liệu triển khai không hợp lệ");
 const {facultyId,majorId,curriculumId,cohort,semesterNumber,classIds,subjectIds}=data;
 for(const value of [semesterId,facultyId,majorId,curriculumId])if(!mongoose.isValidObjectId(value))throw fail("Mã học kỳ hoặc thông tin đào tạo không hợp lệ");
 if(typeof cohort!=="string"||!cohort.trim()||cohort.length>100||!Number.isInteger(semesterNumber)||semesterNumber<1||semesterNumber>30)throw fail("Khóa hoặc học kỳ trong chương trình không hợp lệ");
 if(!Array.isArray(classIds)||!Array.isArray(subjectIds)||!classIds.length||!subjectIds.length||classIds.length>100||subjectIds.length>100||classIds.some(id=>!mongoose.isValidObjectId(id))||subjectIds.some(id=>!mongoose.isValidObjectId(id))||new Set(classIds.map(String)).size!==classIds.length||new Set(subjectIds.map(String)).size!==subjectIds.length)throw fail("Danh sách lớp hoặc môn học không hợp lệ");
 const [semester,faculty,major,curriculum,versions,classes]=await Promise.all([
  Semester.findOne({_id:semesterId,isDeleted:{$ne:true}}).lean(),Faculty.findOne({_id:facultyId,status:"active"}).lean(),Major.findOne({_id:majorId,faculty:facultyId,status:"active"}).lean(),
  Curriculum.findOne({_id:curriculumId,major:majorId,status:"active"}).lean(),
  Version.find({curriculum:curriculumId,cohort:{$regex:`^${escape(cohort.trim())}$`,$options:"i"},status:"active"}).lean(),
  AdministrativeClass.find({_id:{$in:classIds},major:majorId,status:"active"}).lean()
 ]);
 if(!semester||!["upcoming","ongoing"].includes(semester.status))throw fail("Chỉ triển khai học kỳ sắp diễn ra hoặc đang diễn ra",409);
 if(!faculty||!major||!curriculum)throw fail("Khoa, ngành hoặc chương trình không hợp lệ hoặc ngừng hoạt động",422);
 if(versions.length!==1)throw fail("Không xác định duy nhất phiên bản chương trình đang áp dụng cho khóa",422);
 if(data.cohortSemesterId){
  if(!mongoose.isValidObjectId(data.cohortSemesterId)||!await CohortSemester.exists({_id:data.cohortSemesterId,isDeleted:false,semester:semesterId,curriculumVersion:versions[0]._id,semesterNumber}))throw fail("Liên kết học kỳ của khóa không phù hợp hoặc đã bị xóa",422);
 }
 if(classes.length!==classIds.length||classes.some(c=>normalize(c.cohort)!==normalize(cohort)))throw fail("Lớp hành chính không phù hợp ngành, khóa hoặc trạng thái",422);
 const subjects=await CurriculumSubject.find({curriculum:curriculumId,curriculumVersion:versions[0]._id,recommendedSemester:semesterNumber,subject:{$in:subjectIds}}).populate("subject","subjectCode subjectName credits status").lean();
 if(subjects.length!==subjectIds.length||subjects.some(s=>!s.subject||s.subject.status!=="active"))throw fail("Môn học không thuộc kỳ của phiên bản hoặc đã ngừng hoạt động",422);
 return {semester,faculty,major,curriculum,version:versions[0],classes,subjects};
}

async function run(semesterId,data,actor,preview=false) {
 await syncStatuses();
 const build=async ctx=>{
  const existing=await Course.find({semester:ctx.semester._id,administrativeClass:{$in:ctx.classes.map(c=>c._id)},subject:{$in:ctx.subjects.map(s=>s.subject._id)}}).lean();
  const students=await Student.find({administrativeClass:{$in:ctx.classes.map(c=>c._id)},academicStatus:"studying",curriculum:ctx.curriculum._id,curriculumVersion:ctx.version._id}).select("_id administrativeClass cohort major faculty").lean();
  const eligible=students.filter(s=>normalize(s.cohort)===normalize(ctx.version.cohort)&&normalize(s.major?.code)===normalize(ctx.major.majorCode)&&normalize(s.faculty?.code)===normalize(ctx.faculty.facultyCode));
  const plans=await Plan.find({student:{$in:eligible.map(s=>s._id)},semester:ctx.semester._id,status:{$ne:"cancelled"}}).select("_id student").lean();
  const elective=await PlannedCourse.find({studyPlan:{$in:plans.map(p=>p._id)},registrationType:"elective",status:"approved",subject:{$in:ctx.subjects.filter(s=>!s.isRequired).map(s=>s.subject._id)}}).select("studyPlan subject").lean();
  const planStudents=new Map(plans.map(p=>[String(p._id),String(p.student)]));
  const approved=new Set(elective.map(e=>`${planStudents.get(String(e.studyPlan))}:${e.subject}`));
  const items=[];
  for(const c of ctx.classes)for(const s of ctx.subjects){
   const matches=existing.filter(x=>String(x.administrativeClass)===String(c._id)&&String(x.subject)===String(s.subject._id));
   const ids=eligible.filter(x=>String(x.administrativeClass)===String(c._id)&&(s.isRequired||approved.has(`${x._id}:${s.subject._id}`))).map(x=>x._id);
   items.push({classId:c._id,classCode:c.classCode,subjectId:s.subject._id,subjectCode:s.subject.subjectCode,subjectName:s.subject.subjectName,isRequired:s.isRequired,eligibleStudents:ids.length,studentIds:ids,matches});
  }
  return items;
 };
 if(preview){const ctx=await prepare(semesterId,data);const items=await build(ctx);return {version:{_id:ctx.version._id,versionCode:ctx.version.versionCode,name:ctx.version.name},items:items.map(({studentIds,matches,...item})=>({...item,existingCount:matches.length})),total:items.length,createCount:items.filter(i=>i.matches.length===0).length};}
 return withSemesterLock(semesterId,async()=>{
  const candidate=await prepare(semesterId,data);
  return withVersionLock(candidate.version._id,async()=>{
  const ctx=await prepare(semesterId,data);
  if(String(ctx.version._id)!==String(candidate.version._id))throw fail("Phiên bản chương trình đã thay đổi, vui lòng thử lại",409);
  const audit=await Audit.create({actor:actor.userId,actorRole:"admin",action:"semester:deployment",resource:"Semester",resourceId:ctx.semester._id,outcome:"failure",metadata:{curriculumId:String(ctx.curriculum._id),versionId:String(ctx.version._id),semesterNumber:data.semesterNumber}});
  const result={created:[],existing:[],failed:[]};
  try{
   const items=await build(ctx);
   for(const item of items){
    try{
     if(item.matches.length>1)throw fail("Có nhiều lớp học phần trùng, cần xử lý thủ công",409);
     let course=item.matches[0],created=false;
     if(course&&data.cohortSemesterId&&String(course.cohortSemester||"")!==String(data.cohortSemesterId)){
      if(course.cohortSemester||data.confirmLinkExisting!==true)throw fail("Lớp chưa thuộc học kỳ của khóa; cần xác nhận liên kết lớp hiện có",409);
      const linked=await Course.findOneAndUpdate({_id:course._id,semester:ctx.semester._id,administrativeClass:item.classId,subject:item.subjectId,$or:[{cohortSemester:null},{cohortSemester:{$exists:false}}]},{$set:{cohortSemester:data.cohortSemesterId}},{returnDocument:"after"});
      if(!linked)throw fail("Lớp đã thay đổi, vui lòng xem trước lại",409);
      course=linked;
     }
     if(!course){
      const hash=createHash("sha256").update(`${semesterId}:${item.classId}:${item.subjectId}`).digest("hex").slice(0,20).toUpperCase();
      course=await attendance.createCourseClassUnlocked({classCode:`LHP-${hash}`,name:`${item.subjectName} - ${item.classCode}`,semester:semesterId,subject:item.subjectId,administrativeClass:item.classId,...(data.cohortSemesterId?{cohortSemester:data.cohortSemesterId}:{})});created=true;
     }
     let inserted=0;
     if(course.status==="planned"&&item.studentIds.length){
      const operations=item.studentIds.map(student=>({updateOne:{filter:{courseClass:course._id,student},update:{$setOnInsert:{courseClass:course._id,student,status:"enrolled"}},upsert:true}}));
      const write=await Enrollment.bulkWrite(operations,{ordered:false});inserted=write.upsertedCount;
     }
     const entry={classId:item.classId,subjectId:item.subjectId,courseId:course._id,classCode:course.classCode,enrolled:inserted,eligibleStudents:item.eligibleStudents,courseStatus:course.status};
     result[created?"created":"existing"].push(entry);
    }catch(error){result.failed.push({classId:item.classId,subjectId:item.subjectId,message:error.message});}
   }
   await Audit.updateOne({_id:audit._id},{$set:{outcome:"success","metadata.created":result.created.length,"metadata.existing":result.existing.length,"metadata.failed":result.failed.length}});
   return result;
  }catch(error){throw error;}
  });
 });
}
module.exports={run};
