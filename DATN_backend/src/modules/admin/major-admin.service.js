const mongoose=require("mongoose");
const Major=require("../curriculums/major.model"), Faculty=require("../curriculums/faculty.model"), Curriculum=require("../curriculums/curriculum.model"), Version=require("../curriculums/curriculum-version.model"), AdminClass=require("../administrative-class/administrative-class.model"), Student=require("../students/student-profile.model"), Course=require("../attendance/models/course-class.model"), Audit=require("../system/models/audit-log.model");
const error=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
const oid=id=>{if(typeof id!=="string"||!/^[a-f\d]{24}$/i.test(id))throw error("Mã ngành không hợp lệ");return new mongoose.Types.ObjectId(id);};
const group=field=>({$group:{_id:field,count:{$sum:1}}});
const studentStages=[{$lookup:{from:AdminClass.collection.name,localField:"administrativeClass",foreignField:"_id",as:"classLink"}},{$unwind:{path:"$classLink",preserveNullAndEmptyArrays:true}},{$lookup:{from:Major.collection.name,localField:"major.code",foreignField:"majorCode",as:"majorSnapshot"}},{$set:{resolvedMajor:{$ifNull:["$classLink.major",{$arrayElemAt:["$majorSnapshot._id",0]}]}}}];
const curriculumStages=[{$lookup:{from:Major.collection.name,localField:"majorCode",foreignField:"majorCode",as:"majorSnapshot"}},{$set:{resolvedMajor:{$ifNull:["$major",{$arrayElemAt:["$majorSnapshot._id",0]}]}}}];
async function list(){
 const [majors,classes,students,curriculums,versions,courses]=await Promise.all([
  Major.find().populate("faculty","facultyCode name status").sort({majorCode:1}).lean(),
  AdminClass.aggregate([group("$major")]),Student.aggregate([...studentStages,group("$resolvedMajor")]),Curriculum.aggregate([...curriculumStages,group("$resolvedMajor")]),
  Curriculum.aggregate([...curriculumStages,{$lookup:{from:Version.collection.name,localField:"_id",foreignField:"curriculum",as:"versions"}},{$project:{resolvedMajor:1,count:{$size:"$versions"}}},{$group:{_id:"$resolvedMajor",count:{$sum:"$count"}}}]),
  Course.aggregate([{$lookup:{from:AdminClass.collection.name,localField:"administrativeClass",foreignField:"_id",as:"classLink"}},{$unwind:"$classLink"},group("$classLink.major")])
 ]);
 const count=(rows,id)=>rows.find(x=>String(x._id)===String(id))?.count||0;
 return majors.map(m=>({...m,counts:{classes:count(classes,m._id),students:count(students,m._id),curriculums:count(curriculums,m._id),versions:count(versions,m._id),courseClasses:count(courses,m._id)}}));
}
async function items(id,section,query){
 const majorId=oid(id);if(!await Major.exists({_id:majorId}))throw error("Không tìm thấy ngành",404);
 const page=query.page===undefined?1:Number(query.page),limit=query.limit===undefined?20:Number(query.limit);if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(limit)||limit<1||limit>100)throw error("Phân trang không hợp lệ");const skip=(page-1)*limit;
 let rows,total;
 if(section==="students"||section==="curriculums"){
  const stages=section==="students"?studentStages:curriculumStages,model=section==="students"?Student:Curriculum,project=section==="students"?{studentCode:1,fullName:1,cohort:1,academicStatus:1,classCode:"$classLink.classCode"}:{curriculumCode:1,name:1,status:1};
  const result=await model.aggregate([...stages,{$match:{resolvedMajor:majorId}},{$facet:{items:[{$sort:{_id:1}},{$skip:skip},{$limit:limit},{$project:project}],total:[{$count:"value"}]}}]);rows=result[0].items;total=result[0].total[0]?.value||0;
 }else{
  const classIds=await AdminClass.find({major:majorId}).distinct("_id");let model,filter,select,populate;
  if(section==="classes"){model=AdminClass;filter={major:majorId};select="classCode className cohort status";}
  else if(section==="courses"){model=Course;filter={administrativeClass:{$in:classIds}};select="classCode name status semester";populate={path:"semester",select:"semesterName academicYear"};}
  else throw error("Danh mục không hợp lệ",404);
  let find=model.find(filter).select(select).sort({_id:1}).skip(skip).limit(limit);if(populate)find=find.populate(populate);[rows,total]=await Promise.all([find.lean(),model.countDocuments(filter)]);
 }
 return {items:rows,total,page,limit,totalPages:Math.ceil(total/limit)};
}
async function writeAudit(req,action,id,fields,operation){const log=await Audit.create({actor:req.user.userId,actorRole:"admin",action,resource:"Major",resourceId:id||null,outcome:"failure",metadata:{fields}});const result=await operation();await Audit.updateOne({_id:log._id},{$set:{outcome:"success",...(id?{}:{resourceId:result._id})}});return result;}
async function create(req){const d=req.body||{};if(typeof d.majorCode!=="string"||!d.majorCode.trim()||typeof d.name!=="string"||!d.name.trim()||typeof (d.degreeName??"")!=="string")throw error("Mã ngành, tên ngành hoặc văn bằng không hợp lệ");const faculty=await Faculty.findOne({_id:oid(d.faculty),status:"active"}).lean();if(!faculty)throw error("Khoa không tồn tại hoặc không hoạt động",422);return writeAudit(req,"major:create",null,["majorCode","name","faculty","degreeName"],async()=>{try{return await Major.create({majorCode:d.majorCode.trim().toUpperCase(),name:d.name.trim(),faculty:faculty._id,degreeName:(d.degreeName||"").trim()});}catch(e){if(e.code===11000)throw error("Mã ngành đã tồn tại",409);throw e;}});}
async function update(id,req){
 const majorId=oid(id),d=req.body||{},allowed=["majorCode","name","faculty","degreeName","status"];if(!Object.keys(d).length||Object.keys(d).some(k=>!allowed.includes(k)))throw error("Dữ liệu cập nhật không hợp lệ");const current=await Major.findById(majorId).lean();if(!current)throw error("Không tìm thấy ngành",404);const changes={};
 for(const key of ["majorCode","name","degreeName"])if(d[key]!==undefined){if(typeof d[key]!=="string"||(!d[key].trim()&&key!=="degreeName"))throw error("Thông tin ngành không hợp lệ");changes[key]=key==="majorCode"?d[key].trim().toUpperCase():d[key].trim();}
 if(d.status!==undefined){if(!["active","inactive"].includes(d.status))throw error("Trạng thái ngành không hợp lệ");changes.status=d.status;}
 let targetFaculty=current.faculty;if(d.faculty!==undefined){targetFaculty=oid(d.faculty);if(String(targetFaculty)!==String(current.faculty)){if(!await Faculty.exists({_id:targetFaculty,status:"active"}))throw error("Khoa đích không tồn tại hoặc không hoạt động",422);changes.faculty=targetFaculty;}}
 if(changes.status==="active"&&!await Faculty.exists({_id:targetFaculty,status:"active"}))throw error("Không thể kích hoạt ngành thuộc khoa ngừng hoạt động",409);
 if(String(targetFaculty)!==String(current.faculty)||(changes.majorCode&&changes.majorCode!==current.majorCode)){
  const refs=await Promise.all([AdminClass.exists({major:majorId}),Student.exists({"major.code":current.majorCode}),Curriculum.exists({$or:[{major:majorId},{majorCode:current.majorCode}]})]);
  if(refs.some(Boolean))throw error("Không thể đổi khoa hoặc mã ngành vì ngành đã có lớp, sinh viên hoặc chương trình liên kết",409);
 }
 return writeAudit(req,"major:update",majorId,Object.keys(changes),async()=>{try{const result=await Major.findOneAndUpdate({_id:majorId,updatedAt:current.updatedAt},{$set:changes},{returnDocument:"after",runValidators:true}).populate("faculty","facultyCode name status").lean();if(!result)throw error("Ngành đã thay đổi, vui lòng tải lại",409);return result;}catch(e){if(e.code===11000)throw error("Mã ngành đã tồn tại",409);throw e;}});
}
module.exports={list,items,create,update};
