const mongoose = require("mongoose");
const Semester = require("./models/semester.model");
const Course = require("../attendance/models/course-class.model");
const Enrollment = require("../attendance/models/course-enrollment.model");
const Exam = require("./exam-schedule/exam-schedule.model");
const Record = require("./models/academic-record.model");
const Student = require("../students/student-profile.model");

async function syncStatuses(now = new Date()) {
    const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh", year:"numeric", month:"2-digit", day:"2-digit" }).format(now);
    const today = new Date(date + "T00:00:00.000Z");
    const tomorrow = new Date(today.getTime() + 86400000);
    const base = { isDeleted:{ $ne:true }, status:{ $in:["upcoming","ongoing","completed"] }, operationLock:null, startDate:{ $type:"date" }, endDate:{ $type:"date" }, $expr:{ $lte:["$startDate","$endDate"] } };
    for (const [status, conditions] of [
        ["upcoming", { startDate:{ $gte:tomorrow } }],
        ["ongoing", { startDate:{ $lt:tomorrow }, endDate:{ $gte:today } }],
        ["completed", { endDate:{ $lt:today } }]
    ]) {
        await Semester.updateMany({ $and:[base,conditions,{ status:{ $ne:status } }] }, { $set:{ status } }, { timestamps:false });
    }
}

async function summary(ids) {
    if (!ids.length) return new Map();
    const [classes, students, exams, records] = await Promise.all([
        Course.aggregate([{ $match:{ semester:{ $in:ids } } },{ $group:{ _id:"$semester", count:{ $sum:1 } } }]),
        Enrollment.aggregate([{ $match:{ status:"enrolled" } },{ $lookup:{ from:Course.collection.name, localField:"courseClass", foreignField:"_id", as:"course" } },{ $unwind:"$course" },{ $match:{ "course.semester":{ $in:ids } } },{ $group:{ _id:{ semester:"$course.semester", student:"$student" } } },{ $group:{ _id:"$_id.semester", count:{ $sum:1 } } }]),
        Exam.aggregate([{ $match:{ status:{ $ne:"cancelled" } } },{ $lookup:{ from:Course.collection.name, localField:"courseClass", foreignField:"_id", as:"course" } },{ $unwind:"$course" },{ $match:{ "course.semester":{ $in:ids } } },{ $group:{ _id:"$course.semester", count:{ $sum:1 } } }]),
        Record.aggregate([{ $match:{ semester:{ $in:ids } } },{ $group:{ _id:{ semester:"$semester", status:"$status" }, count:{ $sum:1 } } }])
    ]);
    const result = new Map(ids.map(id=>[String(id),{ courseClasses:0, students:0, exams:0, pending:0, confirmed:0, rejected:0 }]));
    for(const [rows,key] of [[classes,"courseClasses"],[students,"students"],[exams,"exams"]]) for(const row of rows) result.get(String(row._id))[key]=row.count;
    for(const row of records) { const value=result.get(String(row._id.semester)); if(Object.hasOwn(value,row._id.status)) value[row._id.status]=row.count; }
    return result;
}

async function list() {
    await syncStatuses();
    const rows=await Semester.find({ isDeleted:{ $ne:true } }).sort({startDate:-1}).lean();
    const counts=await summary(rows.map(row=>row._id));
    return rows.map(row=>({...row,stats:counts.get(String(row._id))}));
}

async function details(id, tab, query) {
    if(!mongoose.isValidObjectId(id)) { const e=new Error("Học kỳ không hợp lệ"); e.statusCode=400; throw e; }
    const semester=await Semester.findOne({_id:id,isDeleted:{$ne:true}}).lean();
    if(!semester) { const e=new Error("Không tìm thấy học kỳ"); e.statusCode=404; throw e; }
    const semesterId=semester._id;
    if(tab==="overview" || tab==="results") return {semester,stats:(await summary([semesterId])).get(String(semesterId))};
    const page=Math.max(1,Math.min(100000,Number.parseInt(query.page,10)||1)),limit=20,skip=(page-1)*limit;
    const courses=await Course.find({semester:semesterId}).select("_id").lean();
    const ids=courses.map(c=>c._id);
    if(tab==="classes") {
        const [items,total,counts]=await Promise.all([Course.find({semester:semesterId}).populate("subject","subjectCode subjectName").populate("instructor","email fullName").sort({classCode:1}).skip(skip).limit(limit).lean(),Course.countDocuments({semester:semesterId}),Enrollment.aggregate([{ $match:{courseClass:{$in:ids},status:"enrolled"} },{ $group:{_id:"$courseClass",count:{$sum:1}} }])]);
        const map=new Map(counts.map(c=>[String(c._id),c.count]));return {items:items.map(c=>({...c,studentCount:map.get(String(c._id))??0})),total,page,limit};
    }
    if(tab==="exams") {
        const [items,total]=await Promise.all([Exam.find({courseClass:{$in:ids}}).populate({path:"courseClass",select:"classCode subject",populate:{path:"subject",select:"subjectCode subjectName"}}).sort({startAt:1}).skip(skip).limit(limit).lean(),Exam.countDocuments({courseClass:{$in:ids}})]);
        return {items,total,page,limit};
    }
    if(tab==="students") {
        const search=String(query.search||"").trim().slice(0,100).replace(/[.*+?^${}()|[\]\\]/g,"\\$&");
        const pipeline=[{$match:{courseClass:{$in:ids},status:"enrolled"}},{$group:{_id:"$student",courseCount:{$sum:1}}},{$lookup:{from:Student.collection.name,localField:"_id",foreignField:"_id",as:"student"}},{$unwind:"$student"},...(search?[{$match:{$or:[{"student.studentCode":{$regex:search,$options:"i"}},{"student.fullName":{$regex:search,$options:"i"}}]}}]:[]),{$lookup:{from:mongoose.model("AdministrativeClass").collection.name,localField:"student.administrativeClass",foreignField:"_id",as:"administrativeClass"}},{$set:{administrativeClass:{$arrayElemAt:["$administrativeClass",0]}}},{$sort:{"student.studentCode":1,_id:1}},{$facet:{items:[{$skip:skip},{$limit:limit},{$project:{studentCode:"$student.studentCode",fullName:"$student.fullName",classCode:"$administrativeClass.classCode",courseCount:1}}],count:[{$count:"total"}]}}];
        const [result]=await Enrollment.aggregate(pipeline); return {items:result.items,total:result.count[0]?.total??0,page,limit};
    }
    const e=new Error("Loại dữ liệu không hợp lệ");e.statusCode=400;throw e;
}
module.exports={syncStatuses,summary,list,details};
