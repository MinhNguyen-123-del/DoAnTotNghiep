import type { AxiosError } from "axios";
export function getError(error: unknown) { return (error as AxiosError<{ message?: string }>).response?.data?.message ?? "Không thể kết nối máy chủ. Vui lòng thử lại."; }
