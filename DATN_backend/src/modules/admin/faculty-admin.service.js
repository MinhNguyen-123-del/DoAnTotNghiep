const mongoose = require("mongoose");
const Faculty = require("../curriculums/faculty.model");
const Major = require("../curriculums/major.model");
const AdministrativeClass = require("../administrative-class/administrative-class.model");
const Student = require("../students/student-profile.model");
const User = require("../users/user.model");
const CourseClass = require("../attendance/models/course-class.model");
const AuditLog = require("../system/models/audit-log.model");
const error = (message,statusCode=400) => Object.assign(new Error(message),{statusCode});
const oid = id => { if(typeof id!=="string" || !/^[a-f\d]{24}$/i.test(id)) throw error("Mã khoa không hợp lệ"); return new mongoose.Types.ObjectId(id); };
const group = field => ({ $group:{ _id:field, count:{$sum:1} } });
// Khi đã có lớp, dùng ngành của lớp; hồ sơ chưa phân lớp dùng mã khoa snapshot.
const studentFacultyStages = [
    { $lookup:{from:AdministrativeClass.collection.name,localField:"administrativeClass",foreignField:"_id",as:"classLink"} },
    { $unwind:{path:"$classLink",preserveNullAndEmptyArrays:true} },
    { $lookup:{from:Major.collection.name,localField:"classLink.major",foreignField:"_id",as:"majorLink"} },
    { $unwind:{path:"$majorLink",preserveNullAndEmptyArrays:true} },
    { $lookup:{from:Faculty.collection.name,localField:"faculty.code",foreignField:"facultyCode",as:"facultySnapshot"} },
    { $set:{resolvedFaculty:{$ifNull:["$majorLink.faculty",{$arrayElemAt:["$facultySnapshot._id",0]}]}} }
];
async function list() {
    const [faculties, majors, classes, students, users, courses] = await Promise.all([
        Faculty.find().sort({facultyCode:1}).lean(),
        Major.aggregate([group("$faculty")]),
        AdministrativeClass.aggregate([{ $lookup:{from:Major.collection.name,localField:"major",foreignField:"_id",as:"majorLink"} },{$unwind:"$majorLink"},group("$majorLink.faculty")]),
        Student.aggregate([...studentFacultyStages,group("$resolvedFaculty")]),
        User.aggregate([{$match:{role:{$in:["instructor","advisor"]}}},{$group:{_id:{faculty:"$faculty",role:"$role"},count:{$sum:1}}}]),
        CourseClass.aggregate([{ $lookup:{from:AdministrativeClass.collection.name,localField:"administrativeClass",foreignField:"_id",as:"classLink"} },{$unwind:"$classLink"},{ $lookup:{from:Major.collection.name,localField:"classLink.major",foreignField:"_id",as:"majorLink"} },{$unwind:"$majorLink"},group("$majorLink.faculty")])
    ]);
    const count=(rows,id)=>rows.find(x=>String(x._id)===String(id))?.count || 0;
    return faculties.map(f=>({...f,counts:{majors:count(majors,f._id),classes:count(classes,f._id),students:count(students,f._id),instructors:users.find(x=>String(x._id.faculty)===String(f._id)&&x._id.role==="instructor")?.count || 0,advisors:users.find(x=>String(x._id.faculty)===String(f._id)&&x._id.role==="advisor")?.count || 0,courseClasses:count(courses,f._id)}}));
}
async function items(id, section, query) {
    const facultyId=oid(id); if(!await Faculty.exists({_id:facultyId})) throw error("Không tìm thấy khoa",404);
    const page=query.page===undefined?1:Number(query.page),limit=query.limit===undefined?20:Number(query.limit);
    if(!Number.isSafeInteger(page)||page<1||page>100000||!Number.isSafeInteger(limit)||limit<1||limit>100) throw error("Phân trang không hợp lệ");
    const skip=(page-1)*limit; let rows,total;
    if(section==="students") {
        const pipeline=[...studentFacultyStages,{$match:{resolvedFaculty:facultyId}},{$facet:{items:[{$sort:{studentCode:1,_id:1}},{$skip:skip},{$limit:limit},{$project:{studentCode:1,fullName:1,cohort:1,academicStatus:1,classCode:"$classLink.classCode"}}],total:[{$count:"value"}]}}];
        const result=await Student.aggregate(pipeline); rows=result[0].items; total=result[0].total[0]?.value||0;
    } else {
        let model,filter,select,populate;
        if(section==="majors") {model=Major;filter={faculty:facultyId};select="majorCode name status";}
        else if(section==="instructors"||section==="advisors") {model=User;filter={faculty:facultyId,role:section==="instructors"?"instructor":"advisor"};select="email role status isVerified staffVerified";}
        else if(section==="classes") {const ids=await Major.find({faculty:facultyId}).distinct("_id");model=AdministrativeClass;filter={major:{$in:ids}};select="classCode className cohort status major";populate={path:"major",select:"name majorCode"};}
        else throw error("Danh mục không hợp lệ",404);
        let find=model.find(filter).select(select).sort({_id:1}).skip(skip).limit(limit); if(populate)find=find.populate(populate);
        [rows,total]=await Promise.all([find.lean(),model.countDocuments(filter)]);
    }
    return {items:rows,total,page,limit,totalPages:Math.ceil(total/limit)};
}
async function setStatus(id,status,req) {
    const facultyId=oid(id); if(!["active","inactive"].includes(status)) throw error("Trạng thái khoa không hợp lệ");
    const existing=await Faculty.findById(facultyId).lean();if(!existing)throw error("Không tìm thấy khoa",404);if(existing.status===status)return existing;
    const log=await AuditLog.create({actor:req.user.userId,actorRole:"admin",action:"faculty:status_change",resource:"Faculty",resourceId:facultyId,outcome:"failure",metadata:{oldStatus:existing.status,newStatus:status}});
    const updated=await Faculty.findOneAndUpdate({_id:facultyId,status:existing.status},{$set:{status}},{returnDocument:"after",runValidators:true}).lean();
    if(!updated)throw error("Trạng thái khoa đã thay đổi, vui lòng tải lại",409);
    await AuditLog.updateOne({_id:log._id},{$set:{outcome:"success"}});return updated;
}
module.exports={list,items,setStatus};
