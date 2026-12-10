require("dotenv").config({ quiet: true });
const mongoose = require("mongoose");
const Course = require("../modules/attendance/models/course-class.model");
const Record = require("../modules/academic/models/academic-record.model");

async function run() {
 await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
 try {
  const courses = await Course.find({ $or: [{ gradingComponents: { $exists: false } }, { gradingComponents: { $size: 0 } }] }).lean();
  const results = { updated: [], skippedWithRecords: [], changed: [] };
  for (const course of courses) {
   const hasRecord = await Record.exists({ $or: [{ courseClass: course._id }, { courseClass: null, subject: course.subject, semester: course.semester }] });
   if (hasRecord) { results.skippedWithRecords.push(course.classCode); continue; }
   const updated = await Course.updateOne({ _id: course._id, $or: [{ gradingComponents: { $exists: false } }, { gradingComponents: { $size: 0 } }] }, { $set: { gradingComponents: Course.getDefaultGradingComponents() } });
   (updated.modifiedCount ? results.updated : results.changed).push(course.classCode);
  }
  console.log(JSON.stringify(results));
 } finally { await mongoose.disconnect(); }
}
run().catch(error => { console.error(error.message); process.exitCode = 1; });
