const Enrollment = require("../attendance/models/course-enrollment.model");
const notifications = require("./notification.service");

async function notifyEnrolled(courseClassId, { title, message, eventKey, referenceId, actionUrl }) {
  const enrollments = await Enrollment.find({ courseClass: courseClassId, status: "enrolled" }).populate("student", "user").lean();
  const recipients = [...new Set(enrollments.map(row => row.student?.user && String(row.student.user)).filter(Boolean))];
  return Promise.allSettled(recipients.map(recipient => notifications.createNotification({ recipient, title, message, type: "system", source: "academic", referenceId, actionUrl, deduplicationKey: `${eventKey}:${recipient}` })));
}
module.exports = { notifyEnrolled };
