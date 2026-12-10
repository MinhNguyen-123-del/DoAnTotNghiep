export type Role = "student" | "admin" | "advisor" | "instructor";
export type User = { id: string; email: string; role: Role; status?: string; isVerified?: boolean };
export type ApiResponse<T> = { success: boolean; message?: string; data: T };
export type Notice = { _id: string; title: string; message: string; isRead: boolean; createdAt: string; type?: string; actionUrl?: string };
