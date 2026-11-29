import api, { ACCESS_TOKEN_KEY } from "./api";
import type { ApiResponse, User } from "../types";

export async function signup(email: string, password: string) {
  await api.post("/auth/signup", { email, password });
}

export async function signin(email: string, password: string): Promise<User> {
  const response = await api.post<ApiResponse<{ accessToken: string; user: User }>>("/auth/signin", { email, password });
  const { accessToken, user } = response.data.data;
  localStorage.setItem(ACCESS_TOKEN_KEY, accessToken);
  localStorage.setItem("datn.user", JSON.stringify(user));
  return user;
}
