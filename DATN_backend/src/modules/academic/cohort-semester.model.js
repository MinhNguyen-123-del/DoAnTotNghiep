const mongoose=require("mongoose");
const schema=new mongoose.Schema({
 curriculumVersion:{type:mongoose.Schema.Types.ObjectId,ref:"CurriculumVersion",required:true},
 semesterNumber:{type:Number,required:true,min:1,validate:Number.isInteger},
 semester:{type:mongoose.Schema.Types.ObjectId,ref:"Semester",required:true},
 isDeleted:{type:Boolean,default:false},
 deletedAt:{type:Date,default:null},
 deletedBy:{type:mongoose.Schema.Types.ObjectId,ref:"User",default:null}
},{timestamps:true,versionKey:false});
schema.index({curriculumVersion:1,semesterNumber:1},{unique:true});
module.exports=mongoose.model("CohortSemester",schema);
