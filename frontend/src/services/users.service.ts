import { http } from '@/lib/http';
import type {
  ApiResponse,
  PaginatedResponse,
  RoleMatrixMap,
  User,
  UserOptionsData,
  UserRole,
} from '@/types/api';

export interface UserListFilter {
  search?: string;
  role?: string;
  is_active?: string;
  page?: number;
  per_page?: number;
}

export interface CreateUserPayload {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  is_active: boolean;
  course_id?: number | null;
  department_id?: number | null;
  teacher_id?: number | null;
}

export interface UpdateUserPayload {
  name: string;
  email: string;
  password?: string;
  role: UserRole;
  is_active: boolean;
  course_id?: number | null;
  department_id?: number | null;
  teacher_id?: number | null;
}

export const usersService = {
  async list(
    filters: UserListFilter = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<User>> {
    return http.get<PaginatedResponse<User>>('/users', { ...filters }, signal);
  },

  async options(signal?: AbortSignal): Promise<UserOptionsData> {
    const res = await http.get<ApiResponse<UserOptionsData>>(
      '/users/options',
      undefined,
      signal
    );
    return res.data;
  },

  async create(payload: CreateUserPayload): Promise<User> {
    const res = await http.post<ApiResponse<User>>('/users', payload);
    return res.data;
  },

  async update(id: number, payload: UpdateUserPayload): Promise<User> {
    const res = await http.put<ApiResponse<User>>(`/users/${id}`, payload);
    return res.data;
  },

  async toggleActive(id: number, isActive: boolean): Promise<User> {
    const res = await http.patch<ApiResponse<User>>(`/users/${id}/toggle-active`, {
      is_active: isActive,
    });
    return res.data;
  },

  async resetPassword(
    id: number,
    payload: { password: string; password_confirmation: string }
  ): Promise<void> {
    await http.post<void>(`/users/${id}/reset-password`, payload);
  },

  async revokeSessions(id: number): Promise<void> {
    await http.delete<void>(`/users/${id}/sessions`);
  },

  async remove(id: number): Promise<void> {
    await http.delete<void>(`/users/${id}`);
  },
};

export const rolesService = {
  async matrix(signal?: AbortSignal): Promise<RoleMatrixMap> {
    const res = await http.get<ApiResponse<RoleMatrixMap>>(
      '/roles',
      undefined,
      signal
    );
    return res.data;
  },
};
