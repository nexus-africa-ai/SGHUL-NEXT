import { ensureCsrfCookie, http } from '@/lib/http';
import type { ApiResponse, User, UserSession } from '@/types/api';

export interface LoginCredentials {
  email: string;
  password: string;
  remember?: boolean;
}

export interface UpdatePasswordPayload {
  current_password: string;
  password: string;
  password_confirmation: string;
}

export interface ResetPasswordPayload {
  token: string;
  email: string;
  password: string;
  password_confirmation: string;
}

export const authService = {
  async login(credentials: LoginCredentials): Promise<User> {
    await ensureCsrfCookie();
    const res = await http.post<ApiResponse<User>>('/auth/login', credentials, true);
    return res.data;
  },

  async logout(): Promise<void> {
    await http.post<void>('/auth/logout');
  },

  async me(signal?: AbortSignal): Promise<User> {
    const res = await http.get<ApiResponse<User>>('/auth/me', undefined, signal);
    return res.data;
  },

  async updatePassword(payload: UpdatePasswordPayload): Promise<void> {
    await http.put<void>('/auth/password', payload);
  },

  async forgotPassword(email: string): Promise<string> {
    const res = await http.post<{ message: string }>('/auth/forgot-password', { email });
    return res.message;
  },

  async resetPassword(payload: ResetPasswordPayload): Promise<string> {
    const res = await http.post<{ message: string }>('/auth/reset-password', payload);
    return res.message;
  },

  async listSessions(signal?: AbortSignal): Promise<UserSession[]> {
    const res = await http.get<ApiResponse<UserSession[]>>('/auth/sessions', undefined, signal);
    return res.data;
  },

  async revokeSession(sessionId: string): Promise<void> {
    await http.delete<void>(`/auth/sessions/${encodeURIComponent(sessionId)}`);
  },

  async revokeOtherSessions(): Promise<void> {
    await http.delete<void>('/auth/sessions/others');
  },
};
