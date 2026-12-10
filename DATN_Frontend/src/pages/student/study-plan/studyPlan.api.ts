import api from '../../../services/api';
import type { ApiResponse } from '../../../types';
import type { Detail, Feedback, Goal, Plan, Semester, Summary, Task } from './studyPlan.types';
const root = (student: string) => `/study-plans/students/${student}`;
const path = (student: string, plan: string) => `${root(student)}/${plan}`;
async function get<T>(url: string) { return (await api.get<ApiResponse<T>>(url)).data.data; }
async function post<T>(url: string, body: unknown) { return (await api.post<ApiResponse<T>>(url, body)).data.data; }
async function patch<T>(url: string, body: unknown) { return (await api.patch<ApiResponse<T>>(url, body)).data.data; }
async function remove(url: string) { await api.delete(url); }
export const studyApi = {
  profile: () => get<{ _id: string }>('/students/me'),
  options: (s: string) => get<{ semesters: Semester[]; hasCurriculum: boolean }>(`${root(s)}/options`),
  semesters: async () => (await get<{semester:Semester}[]>('/students/me/schedule/semesters')).map(item=>item.semester),
  list: (s: string) => get<Plan[]>(root(s)),
  detail: (s: string, p: string) => get<Detail>(path(s,p)),
  summary: (s: string, p: string) => get<Summary>(`${path(s,p)}/summary`),
  goals: (s: string, p: string) => get<Goal[]>(`${path(s,p)}/goals`),
  tasks: (s: string, p: string) => get<Task[]>(`${path(s,p)}/tasks`),
  feedback: (s: string, p: string) => get<Feedback[]>(`${path(s,p)}/feedbacks`),
  academic: (s: string) => get<{ academic: { gpa: number | null } }>(`/academic/students/${s}/summary`),
  createPlan: (s: string, body: unknown) => post<Plan>(root(s),body),
  updatePlan: (s: string,p: string,body: unknown) => patch<Plan>(path(s,p),body),
  deletePlan: (s: string,p: string) => remove(path(s,p)),
  createGoal: (s: string,p: string,body: unknown) => post<Goal>(`${path(s,p)}/goals`,body),
  updateGoal: (s: string,p: string,id: string,body: unknown) => patch<Goal>(`${path(s,p)}/goals/${id}`,body),
  deleteGoal: (s: string,p: string,id: string) => remove(`${path(s,p)}/goals/${id}`),
  createTask: (s: string,p: string,body: unknown) => post<Task>(`${path(s,p)}/tasks`,body),
  updateTask: (s: string,p: string,id: string,body: unknown) => patch<Task>(`${path(s,p)}/tasks/${id}`,body),
  deleteTask: (s: string,p: string,id: string) => remove(`${path(s,p)}/tasks/${id}`),
  schedules: (s: string,p: string) => get<import('./studyPlan.types').EventItem[]>(`${path(s,p)}/schedules`),
  createSchedule: (s: string,p: string,body: unknown) => post(`${path(s,p)}/schedules`,body),
  updateSchedule: (s: string,p: string,id: string,body: unknown) => patch(`${path(s,p)}/schedules/${id}`,body),
  deleteSchedule: (s: string,p: string,id: string) => remove(`${path(s,p)}/schedules/${id}`),
  candidates: (s: string) => get<import('./studyPlan.types').Candidates>(`${root(s)}/registration-candidates`),
  electives: (s: string) => get<import('./studyPlan.types').ElectiveCandidates>(`${root(s)}/elective-candidates`),
  registrations: (s: string,p: string) => get<import('./studyPlan.types').Registration[]>(`${path(s,p)}/registrations`),
  createRegistration: (s: string,p: string,body: unknown) => post(`${path(s,p)}/registrations`,body),
  updateRegistration: (s: string,p: string,id: string,body: unknown) => patch(`${path(s,p)}/registrations/${id}`,body),
  registrationAction: (s: string,p: string,id: string,action: 'submit'|'cancel') => patch(`${path(s,p)}/registrations/${id}/${action}`,{}),
  improvementForecast: (s: string,body: unknown) => post<import('./studyPlan.types').ImprovementForecast>(`${root(s)}/improvement-forecast`,body),
  gpaForecast: (s: string,body: unknown) => post<import('./studyPlan.types').GPAForecast>(`/analytics/students/${s}/gpa-forecast`,body),
  createFeedback: (s: string,p: string,body: unknown) => post<Feedback>(`${path(s,p)}/feedbacks`,body),
  saveAITasks: (s: string,p: string,suggestions: import('./studyPlan.types').AISuggestion[]) => post<import('./studyPlan.types').AISaveResult>(`${path(s,p)}/ai/save-tasks`,{ suggestions }),
  generate: (s: string,p: string,focus: string) => post<import('./studyPlan.types').AIResult>(`${path(s,p)}/ai/generate`,{ focus }),
};
