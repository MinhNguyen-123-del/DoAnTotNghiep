import api from "./api";
import type { ApiResponse } from "../types";
import type { AttendanceStatus, ClassManagement, InstructorAccount, InstructorClass } from "../types/instructor";

export async function getClasses(signal?: AbortSignal) { return (await api.get<ApiResponse<InstructorClass[]>>("/attendance/classes", { signal })).data.data; }
export async function getManagement(id: string, signal?: AbortSignal) { return (await api.get<ApiResponse<ClassManagement>>(`/attendance/classes/${id}/management`, { signal })).data.data; }
export async function getAccount(signal?: AbortSignal) { return (await api.get<ApiResponse<InstructorAccount>>("/auth/me", { signal })).data.data; }
export async function createSession(id: string, sessionNumber: number, sessionDate: string, shift: number, classroom: string, note: string) { return api.post(`/course-schedules/classes/${id}`, { sessionNumber, sessionDate, shift, classroom: classroom || null, note }); }
export async function updateSession(id: string, sessionDate: string, shift: number, classroom: string, note: string) { return api.patch(`/course-schedules/sessions/${id}`, { sessionDate, shift, classroom: classroom || null, note }); }
export async function saveAttendance(id: string, records: { student: string; status: AttendanceStatus; note: string }[]) { return api.put(`/attendance/sessions/${id}/records`, { records }); }
export async function saveGrades(classId: string, studentId: string, componentScores: { code: string; score: number | null }[]) { return api.put(`/academic/classes/${classId}/students/${studentId}/grades`, { componentScores }); }
