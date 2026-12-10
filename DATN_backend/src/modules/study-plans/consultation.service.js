const mongoose=require("mongoose");
const Feedback=require("./models/study-plan-feedback.model");
const AdministrativeClass=require("../administrative-class/administrative-class.model");
const User=require("../users/user.model");
const {checkAdvisorScope}=require("../../middlewares/student-access.middleware");
const notifications=require("../notifications/notification.service");
const fail=(message,statusCode=400)=>Object.assign(new Error(message),{statusCode});
async function list(studentId){return Feedback.find({student:studentId,context:"general",studyPlan:null,status:"active"}).select("author authorRole content feedbackType parentFeedback topic createdAt").populate("author","email role").sort({createdAt:1,_id:1}).lean();}
async function create(student,user,data){
 if(!data||typeof data!=="object"||Array.isArray(data)||Object.keys(data).some(k=>!["content","topic","parentFeedback","feedbackType"].includes(k)))throw fail("Nội dung tư vấn không hợp lệ");
 const content=typeof data.content==="string"?data.content.trim():"",topic=data.topic??"general",parentId=data.parentFeedback||null;
 if(content.length<2||content.length>3000||!["general","academic","attendance","registration","other"].includes(topic))throw fail("Nội dung hoặc chủ đề tư vấn không hợp lệ");
 const type=parentId?"reply":user.role==="student"?"request":"recommendation";
 if(data.feedbackType!==undefined&&data.feedbackType!==type)throw fail("Loại nội dung không phù hợp");
 if(parentId){if(!mongoose.isValidObjectId(parentId)||!await Feedback.exists({_id:parentId,student:student._id,context:"general",studyPlan:null,status:"active"}))throw fail("Không tìm thấy nội dung cần phản hồi",404);}
 const entry=await Feedback.create({student:student._id,studyPlan:null,context:"general",topic,author:user.userId,authorRole:user.role,content,feedbackType:type,parentFeedback:parentId});
 let recipient=null,warning="";
 try {
 if(user.role==="advisor")recipient=student.user;
 else if(student.administrativeClass){
  const cl=await AdministrativeClass.findById(student.administrativeClass).select("homeroomTeacher").lean();
  if(cl?.homeroomTeacher){const advisor=await User.findOne({_id:cl.homeroomTeacher,role:"advisor",status:"active"}).select("_id").lean();if(advisor&&await checkAdvisorScope(advisor._id,student))recipient=advisor._id;}
 }
 if(recipient){try{const result=await notifications.createNotification({recipient,title:"Trao đổi cố vấn mới",message:user.role==="advisor"?"Bạn có nội dung tư vấn mới từ cố vấn học tập.":"Bạn có nội dung mới từ sinh viên phụ trách.",type:"system",source:"system",referenceId:entry._id,actionUrl:user.role==="advisor"?"#Trao%20%C4%91%E1%BB%95i%20c%E1%BB%91%20v%E1%BA%A5n":"#T%C6%B0%20v%E1%BA%A5n%20sinh%20vi%C3%AAn",deduplicationKey:`consultation:${entry._id}:${recipient}`});if(result.skipped)warning="Người nhận đã tắt thông báo hệ thống.";}catch{warning="Đã lưu trao đổi nhưng chưa gửi được thông báo.";}}
 else warning="Đã lưu trao đổi; sinh viên chưa có cố vấn hợp lệ để nhận thông báo.";
 } catch { warning="Đã lưu trao đổi nhưng chưa xác định được người nhận thông báo."; }
 return {message:await entry.populate("author","email role"),notificationWarning:warning};
}
module.exports={list,create};
