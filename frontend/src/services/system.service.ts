import { http } from '@/lib/http';
import type {
  ApiResponse,
  Course,
  HealthResponse,
  InstitutionSettings,
  PublicPortalOptionsData,
  PublicSchedulesData,
  Semester,
} from '@/types/api';

export interface PublicScheduleFilter {
  semester_id?: number | string;
  academic_year?: string;
  course_id?: number | string;
  academic_class_id?: number | string;
  year?: number | string;
  regime?: string;
  teacher_id?: number | string;
}

export const systemService = {
  async health(signal?: AbortSignal): Promise<HealthResponse> {
    return http.get<HealthResponse>('/health', undefined, signal);
  },

  async publicSettings(signal?: AbortSignal): Promise<InstitutionSettings> {
    const res = await http.get<ApiResponse<InstitutionSettings>>(
      '/public/settings',
      undefined,
      signal
    );
    return res.data;
  },

  async publicSemesters(signal?: AbortSignal): Promise<Semester[]> {
    const res = await http.get<ApiResponse<Semester[]>>(
      '/public/semesters',
      undefined,
      signal
    );
    return res.data;
  },

  async publicCourses(semesterId: number, signal?: AbortSignal): Promise<Course[]> {
    const res = await http.get<ApiResponse<Course[]>>(
      '/public/courses',
      { semester_id: semesterId },
      signal
    );
    return res.data;
  },

  async publicOptions(
    params?: { semester_id?: number | string; course_id?: number | string },
    signal?: AbortSignal
  ): Promise<PublicPortalOptionsData> {
    const res = await http.get<ApiResponse<PublicPortalOptionsData>>(
      '/public/options',
      params,
      signal
    );
    return res.data;
  },

  async publicSchedules(
    filter: PublicScheduleFilter,
    signal?: AbortSignal
  ): Promise<PublicSchedulesData> {
    const res = await http.get<ApiResponse<PublicSchedulesData>>(
      '/public/schedules',
      {
        semester_id: filter.semester_id,
        academic_year: filter.academic_year,
        course_id: filter.course_id,
        academic_class_id: filter.academic_class_id,
        year: filter.year,
        regime: filter.regime,
        teacher_id: filter.teacher_id,
      },
      signal
    );
    return res.data;
  },

  async downloadPublicSchedule(
    format: 'pdf' | 'xlsx',
    filter: PublicScheduleFilter
  ): Promise<void> {
    return http.download(
      `/public/schedules/export/${format}`,
      {
        semester_id: filter.semester_id,
        academic_year: filter.academic_year,
        course_id: filter.course_id,
        academic_class_id: filter.academic_class_id,
        year: filter.year,
        regime: filter.regime,
        teacher_id: filter.teacher_id,
      },
      `horario_unilicungo.${format}`
    );
  },
};
