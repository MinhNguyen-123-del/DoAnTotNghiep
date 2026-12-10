const mongoose=require("mongoose");
const Task=require("../../study-plans/models/task.model");

async function getTaskSummary(studentId,now=new Date()) {
 if(!mongoose.isValidObjectId(studentId))throw Object.assign(new Error("Student ID không hợp lệ"),{statusCode:400});
 const rows=await Task.find({student:studentId,status:{$ne:"cancelled"}})
  .select("title description dueDate priority status source submission.submittedAt submission.late submission.score submission.returnedAt courseClass")
  .populate({path:"courseClass",select:"name subject",populate:{path:"subject",select:"subjectName subjectCode"}}).lean();
 const evaluatedAt=new Date(now),current=evaluatedAt.getTime();
 const tasks=rows.map(t=>{const instructor=t.source==="instructor",submittedAt=t.submission?.submittedAt?new Date(t.submission.submittedAt):null,due=new Date(t.dueDate),submitted=!!submittedAt,done=instructor?submitted:t.status==="completed",overdue=!done&&Number.isFinite(due.getTime())&&due.getTime()<current,upcoming=!done&&Number.isFinite(due.getTime())&&due.getTime()>=current&&due.getTime()-current<=86400000;return {id:String(t._id),title:t.title,dueDate:t.dueDate,priority:t.priority,source:t.source||"manual",progressStatus:t.status,course:t.courseClass?.subject?.subjectName||t.courseClass?.name||null,submissionStatus:instructor?(submitted?(t.submission?.late||submittedAt>due?"late":"submitted"):"unsubmitted"):null,submittedAt,graded:instructor&&!!t.submission?.returnedAt,score:instructor&&t.submission?.returnedAt?t.submission.score:null,done,overdue,upcoming};});
 const assignments=tasks.filter(t=>t.source==="instructor"),pending=tasks.filter(t=>!t.done),completed=tasks.filter(t=>t.progressStatus==="completed"),unfinished=tasks.filter(t=>t.progressStatus!=="completed"),overdue=tasks.filter(t=>t.overdue),upcoming=tasks.filter(t=>t.upcoming);
 const priority={urgent:0,high:1,medium:2,low:3};
 const priorityTasks=[...pending].sort((a,b)=>Number(b.overdue)-Number(a.overdue)||(priority[a.priority]??4)-(priority[b.priority]??4)||(new Date(a.dueDate)-new Date(b.dueDate)));
 return {totalTasks:tasks.length,completedCount:completed.length,pendingCount:unfinished.length,actionableCount:pending.length,overdueCount:overdue.length,upcomingCount:upcoming.length,assignmentCount:assignments.length,submittedCount:assignments.filter(t=>t.submissionStatus!=="unsubmitted").length,unsubmittedCount:assignments.filter(t=>t.submissionStatus==="unsubmitted").length,lateCount:assignments.filter(t=>t.submissionStatus==="late").length,gradedCount:assignments.filter(t=>t.graded).length,tasks,assignments,overdueTasks:overdue,upcomingTasks:upcoming,priorityTasks,reminderHours:24,evaluatedAt:evaluatedAt.toISOString()};
}

function answerTaskQuestion(summary,normalized) {
 const date=value=>new Intl.DateTimeFormat("vi-VN",{timeZone:"Asia/Ho_Chi_Minh",dateStyle:"short",timeStyle:"short"}).format(new Date(value));
 const line=t=>`- ${t.title}${t.course?` (${t.course})`:""} · hạn ${date(t.dueDate)}${t.source==="instructor"?` · ${t.submissionStatus==="unsubmitted"?"chưa nộp":t.submissionStatus==="late"?"đã nộp muộn":"đã nộp đúng hạn"}${t.graded?` · đã trả bài${t.score!=null?` ${t.score}/10`:""}`:" · chưa trả bài"}`:` · ${t.progressStatus==="completed"?"hoàn thành":t.progressStatus==="in_progress"?"đang thực hiện":"cần làm"}`}`;
 const list=(items,empty)=>items.length?items.map(line).join("\n"):empty;
 if(/uu tien|nen lam|lam truoc/.test(normalized))return `Bạn có ${summary.actionableCount} việc cần xử lý. Thứ tự ưu tiên theo việc quá hạn, mức ưu tiên và hạn hoàn thành:\n${list(summary.priorityTasks,"Không có việc chưa hoàn thành hoặc bài chưa nộp.")}`;
 if(/cham|tra bai|nhan xet/.test(normalized)&&/bai/.test(normalized))return `Giảng viên đã trả ${summary.gradedCount}/${summary.assignmentCount} bài tập:\n${list(summary.assignments,"Chưa có bài tập giảng viên giao.")}`;
 if(/chua nop/.test(normalized))return `Bạn có ${summary.unsubmittedCount} bài tập chưa nộp:\n${list(summary.assignments.filter(t=>t.submissionStatus==="unsubmitted"),"Không có bài tập chưa nộp.")}`;
 if(/da nop|nop nhung|nop bai nao/.test(normalized))return `Bạn đã nộp ${summary.submittedCount} bài tập, trong đó ${summary.lateCount} bài nộp muộn:\n${list(summary.assignments.filter(t=>t.submissionStatus!=="unsubmitted"),"Chưa có bài tập đã nộp.")}`;
 if(/qua han/.test(normalized)){const items=/bai tap/.test(normalized)?summary.overdueTasks.filter(t=>t.source==="instructor"):summary.overdueTasks;return `Bạn có ${items.length} ${/bai tap/.test(normalized)?"bài tập chưa nộp":"công việc chưa xử lý"} quá hạn:\n${list(items,"Không có mục quá hạn cần xử lý.")}`;}
 if(/sap den han|sap toi|gan den han/.test(normalized)){const items=/bai tap/.test(normalized)?summary.upcomingTasks.filter(t=>t.source==="instructor"):summary.upcomingTasks;return `Trong 24 giờ tới có ${items.length} ${/bai tap/.test(normalized)?"bài tập chưa nộp":"công việc cần xử lý"} đến hạn:\n${list(items,"Không có mục phù hợp trong 24 giờ tới.")}`;}
 if(/bai tap|bai duoc giao|giang vien giao/.test(normalized))return `Giảng viên đã giao ${summary.assignmentCount} bài tập:\n${list(summary.assignments,"Chưa có bài tập giảng viên giao.")}`;
 return `Bạn có ${summary.totalTasks} công việc: ${summary.completedCount} được đánh dấu hoàn thành, ${summary.pendingCount} chưa hoàn thành; ${summary.overdueCount} quá hạn cần xử lý. Trong đó có ${summary.assignmentCount} bài giảng viên giao, ${summary.submittedCount} đã nộp và ${summary.unsubmittedCount} chưa nộp. Tiến độ cá nhân và tình trạng nộp bài là hai thông tin riêng.`;
}
module.exports={getTaskSummary,answerTaskQuestion};
