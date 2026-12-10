export interface InstructorClass {
  _id: string; classCode: string; name: string; status: "planned" | "ongoing" | "completed" | "cancelled";
  subject: { subjectCode: string; subjectName: string; credits: number } | null;
  semester: { _id?: string; semesterName?: string; semesterCode?: string; academicYear?: string } | null;
  administrativeClass?: { _id: string; classCode?: string; className?: string; cohort?: string; major?: { _id: string; name?: string; majorCode?: string; faculty?: { _id: string; name?: string; facultyCode?: string } | null } | null } | null;
  totalSessions: number; maxAllowedAbsences: number; attendanceRequired: boolean;
}
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export interface InstructorSession { _id: string; sessionNumber: number; sessionDate: string; startTime?: string | null; endTime?: string | null; shift?: number | null; classroom?: { _id: string; roomCode?: string; building?: string } | null; note?: string; status: "scheduled" | "completed" | "cancelled"; }
export interface GradeComponent { code: string; name: string; weight: number; score?: number | null; }
export interface InstructorStudent {
  student: { _id: string; studentCode: string; fullName: string };
  attendance: { sessionId: string; attendanceStatus: AttendanceStatus | "not_recorded"; note: string }[];
  attendanceSummary: { absentCount: number; lateCount: number; equivalentAbsences: number; maxAllowedAbsences: number | null; isWarning: boolean; isExamIneligible: boolean; missingAttendanceCount: number; attendanceRequired: boolean };
  grades: { componentScores: GradeComponent[]; finalScore10: number | null; gradePoint4: number | null; gradeLetter: string | null; status: string; rejectionReason?: string };
}
export interface ClassManagement { courseClass: InstructorClass; summary: { totalStudents: number; completedSessions: number; attendanceWarnings: number; examIneligibleStudents: number }; sessions: InstructorSession[]; gradingComponents: GradeComponent[]; students: InstructorStudent[]; }
export interface InstructorAccount { email: string; role: string; status?: string; isVerified?: boolean; faculty?: string | null; }
