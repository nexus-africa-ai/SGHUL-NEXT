import { http } from '@/lib/http';
import type {
  AcademicClass,
  ApiResponse,
  Assignment,
  AssignmentOptionsData,
  Course,
  CourseDetail,
  Department,
  DepartmentDetail,
  InstitutionSettings,
  PaginatedResponse,
  Period,
  Regime,
  Room,
  RoomType,
  Semester,
  Subject,
  Teacher,
  TeacherAvailabilityData,
  TeacherDetail,
  TeacherUnavailabilityItem,
} from '@/types/api';

export const departmentsService = {
  async list(
    params: { search?: string; is_active?: string; page?: number; per_page?: number } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<Department>> {
    return http.get<PaginatedResponse<Department>>('/departments', params, signal);
  },
  async get(id: number, signal?: AbortSignal): Promise<DepartmentDetail> {
    const res = await http.get<ApiResponse<DepartmentDetail>>(`/departments/${id}`, undefined, signal);
    return res.data;
  },
  async create(payload: { name: string; is_active: boolean }): Promise<Department> {
    const res = await http.post<ApiResponse<Department>>('/departments', payload);
    return res.data;
  },
  async update(id: number, payload: { name: string; is_active: boolean }): Promise<Department> {
    const res = await http.put<ApiResponse<Department>>(`/departments/${id}`, payload);
    return res.data;
  },
  async toggleActive(id: number, isActive: boolean): Promise<Department> {
    const res = await http.patch<ApiResponse<Department>>(`/departments/${id}/toggle-active`, {
      is_active: isActive,
    });
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/departments/${id}`);
  },
};

export const coursesService = {
  async list(
    params: {
      search?: string;
      department_id?: string | number;
      is_active?: string;
      page?: number;
      per_page?: number;
    } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<Course>> {
    return http.get<PaginatedResponse<Course>>('/courses', params, signal);
  },
  async get(id: number, signal?: AbortSignal): Promise<CourseDetail> {
    const res = await http.get<ApiResponse<CourseDetail>>(`/courses/${id}`, undefined, signal);
    return res.data;
  },
  async create(payload: {
    code: string;
    name: string;
    department_id: number;
    duration_years: number;
    is_active: boolean;
  }): Promise<Course> {
    const res = await http.post<ApiResponse<Course>>('/courses', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      code: string;
      name: string;
      department_id: number;
      duration_years: number;
      is_active: boolean;
    }
  ): Promise<Course> {
    const res = await http.put<ApiResponse<Course>>(`/courses/${id}`, payload);
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/courses/${id}`);
  },
};

export const teachersService = {
  async list(
    params: { search?: string; department_id?: string | number; page?: number; per_page?: number } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<Teacher>> {
    return http.get<PaginatedResponse<Teacher>>('/teachers', params, signal);
  },
  async availabilityOptions(
    signal?: AbortSignal
  ): Promise<Array<{ id: number; code: string; name: string; department_id: number }>> {
    const res = await http.get<
      ApiResponse<Array<{ id: number; code: string; name: string; department_id: number }>>
    >('/teachers/availability-options', undefined, signal);
    return res.data;
  },
  async get(id: number, signal?: AbortSignal): Promise<TeacherDetail> {
    const res = await http.get<ApiResponse<TeacherDetail>>(`/teachers/${id}`, undefined, signal);
    return res.data;
  },
  async create(payload: {
    code: string;
    name: string;
    phone?: string | null;
    email?: string | null;
    category?: string | null;
    department_id: number;
  }): Promise<Teacher> {
    const res = await http.post<ApiResponse<Teacher>>('/teachers', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      code: string;
      name: string;
      phone?: string | null;
      email?: string | null;
      category?: string | null;
      department_id: number;
    }
  ): Promise<Teacher> {
    const res = await http.put<ApiResponse<Teacher>>(`/teachers/${id}`, payload);
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/teachers/${id}`);
  },
};

export const subjectsService = {
  async list(
    params: {
      search?: string;
      department_id?: string | number;
      course_id?: string | number;
      required_room_type?: string;
      page?: number;
      per_page?: number;
    } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<Subject>> {
    return http.get<PaginatedResponse<Subject>>('/subjects', params, signal);
  },
  async create(payload: {
    code: string;
    name: string;
    department_id: number;
    course_id?: number | null;
    weekly_hours: number;
    required_room_type: RoomType;
  }): Promise<Subject> {
    const res = await http.post<ApiResponse<Subject>>('/subjects', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      code: string;
      name: string;
      department_id: number;
      course_id?: number | null;
      weekly_hours: number;
      required_room_type: RoomType;
    }
  ): Promise<Subject> {
    const res = await http.put<ApiResponse<Subject>>(`/subjects/${id}`, payload);
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/subjects/${id}`);
  },
};

export const classesService = {
  async list(
    params: {
      search?: string;
      course_id?: string | number;
      regime?: string;
      year?: string | number;
      page?: number;
      per_page?: number;
    } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<AcademicClass>> {
    return http.get<PaginatedResponse<AcademicClass>>('/classes', params, signal);
  },
  async create(payload: {
    code: string;
    course_id: number;
    year: number;
    regime: Regime;
    student_count: number;
  }): Promise<AcademicClass> {
    const res = await http.post<ApiResponse<AcademicClass>>('/classes', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      code: string;
      course_id: number;
      year: number;
      regime: Regime;
      student_count: number;
    }
  ): Promise<AcademicClass> {
    const res = await http.put<ApiResponse<AcademicClass>>(`/classes/${id}`, payload);
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/classes/${id}`);
  },
};

export const roomsService = {
  async list(
    params: {
      search?: string;
      type?: string;
      is_available?: string;
      page?: number;
      per_page?: number;
    } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<Room>> {
    return http.get<PaginatedResponse<Room>>('/rooms', params, signal);
  },
  async create(payload: {
    code: string;
    name?: string | null;
    capacity: number;
    location?: string | null;
    type: RoomType;
    is_available: boolean;
  }): Promise<Room> {
    const res = await http.post<ApiResponse<Room>>('/rooms', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      code: string;
      name?: string | null;
      capacity: number;
      location?: string | null;
      type: RoomType;
      is_available: boolean;
    }
  ): Promise<Room> {
    const res = await http.put<ApiResponse<Room>>(`/rooms/${id}`, payload);
    return res.data;
  },
  async toggleAvailable(id: number, isAvailable: boolean): Promise<Room> {
    const res = await http.patch<ApiResponse<Room>>(`/rooms/${id}/toggle-available`, {
      is_available: isAvailable,
    });
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/rooms/${id}`);
  },
};

export const periodsService = {
  async list(
    params: { regime?: string; day_of_week?: string | number } = {},
    signal?: AbortSignal
  ): Promise<Period[]> {
    const res = await http.get<ApiResponse<Period[]>>('/periods', params, signal);
    return res.data;
  },
  async create(payload: {
    day_of_week: number;
    start_time: string;
    end_time: string;
    regime: Regime;
  }): Promise<Period> {
    const res = await http.post<ApiResponse<Period>>('/periods', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      day_of_week: number;
      start_time: string;
      end_time: string;
      regime: Regime;
    }
  ): Promise<Period> {
    const res = await http.put<ApiResponse<Period>>(`/periods/${id}`, payload);
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/periods/${id}`);
  },
};

export const semestersService = {
  async list(
    params: { search?: string; is_active?: string } = {},
    signal?: AbortSignal
  ): Promise<Semester[]> {
    const res = await http.get<ApiResponse<Semester[]>>('/semesters', params, signal);
    return res.data;
  },
  async create(payload: {
    name: string;
    academic_year?: string | null;
    start_date?: string | null;
    end_date?: string | null;
    is_active: boolean;
  }): Promise<Semester> {
    const res = await http.post<ApiResponse<Semester>>('/semesters', payload);
    return res.data;
  },
  async update(
    id: number,
    payload: {
      name: string;
      academic_year?: string | null;
      start_date?: string | null;
      end_date?: string | null;
      is_active: boolean;
    }
  ): Promise<Semester> {
    const res = await http.put<ApiResponse<Semester>>(`/semesters/${id}`, payload);
    return res.data;
  },
  async activate(id: number): Promise<Semester> {
    const res = await http.post<ApiResponse<Semester>>(`/semesters/${id}/activate`);
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/semesters/${id}`);
  },
};

export const assignmentsService = {
  async list(
    params: {
      semester_id?: string | number;
      academic_class_id?: string | number;
      unassigned_only?: boolean;
      search?: string;
      page?: number;
      per_page?: number;
    } = {},
    signal?: AbortSignal
  ): Promise<PaginatedResponse<Assignment>> {
    return http.get<PaginatedResponse<Assignment>>('/assignments', params, signal);
  },
  async options(signal?: AbortSignal): Promise<AssignmentOptionsData> {
    const res = await http.get<ApiResponse<AssignmentOptionsData>>(
      '/assignments/options',
      undefined,
      signal
    );
    return res.data;
  },
  async create(payload: {
    semester_id: number;
    academic_class_id: number;
    subject_id: number;
    weekly_lessons: number;
    teacher_id?: number | null;
  }): Promise<Assignment> {
    const res = await http.post<ApiResponse<Assignment>>('/assignments', payload);
    return res.data;
  },
  async update(id: number, payload: { weekly_lessons: number }): Promise<Assignment> {
    const res = await http.put<ApiResponse<Assignment>>(`/assignments/${id}`, payload);
    return res.data;
  },
  async assignTeacher(id: number, teacherId: number | null): Promise<Assignment> {
    const res = await http.patch<ApiResponse<Assignment>>(`/assignments/${id}/teacher`, {
      teacher_id: teacherId,
    });
    return res.data;
  },
  async remove(id: number): Promise<void> {
    await http.delete<void>(`/assignments/${id}`);
  },
};

export const availabilityService = {
  async get(teacherId: number, signal?: AbortSignal): Promise<TeacherAvailabilityData> {
    const res = await http.get<ApiResponse<TeacherAvailabilityData>>(
      `/teachers/${teacherId}/availability`,
      undefined,
      signal
    );
    return res.data;
  },
  async update(
    teacherId: number,
    unavailable: TeacherUnavailabilityItem[]
  ): Promise<TeacherUnavailabilityItem[]> {
    const res = await http.put<ApiResponse<{ teacher_id: number; unavailable: TeacherUnavailabilityItem[] }>>(
      `/teachers/${teacherId}/availability`,
      { unavailable }
    );
    return res.data.unavailable;
  },
};

export const settingsService = {
  async get(signal?: AbortSignal): Promise<InstitutionSettings> {
    const res = await http.get<ApiResponse<InstitutionSettings>>('/settings', undefined, signal);
    return res.data;
  },
  async update(payload: InstitutionSettings): Promise<InstitutionSettings> {
    const res = await http.put<ApiResponse<InstitutionSettings>>('/settings', payload);
    return res.data;
  },
};
