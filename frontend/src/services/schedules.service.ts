import { http } from '@/lib/http';
import type {
  ApiResponse,
  Regime,
  ScheduleConflict,
  ScheduleConsultationView,
  ScheduleEntry,
  ScheduleGenerationRun,
  ScheduleGridData,
  ScheduleOptionsData,
  ScheduleValidationResult,
} from '@/types/api';

export const schedulesService = {
  async options(
    params: { semester_id?: number | string; published_only?: boolean } = {},
    signal?: AbortSignal
  ): Promise<ScheduleOptionsData> {
    const res = await http.get<ApiResponse<ScheduleOptionsData>>(
      '/schedules/options',
      params,
      signal
    );
    return res.data;
  },

  async list(
    params: {
      semester_id?: number | string;
      course_id?: number | string;
      academic_class_id?: number | string;
      teacher_id?: number | string;
      room_id?: number | string;
      regime?: Regime | string;
      day_of_week?: number | string;
    } = {},
    signal?: AbortSignal
  ): Promise<{
    data: ScheduleEntry[];
    meta: { semester_id: number | null; published_course_ids: number[]; total: number };
  }> {
    return http.get('/schedules', params, signal);
  },

  async grid(
    params: {
      semester_id?: number | string;
      view?: ScheduleConsultationView;
      target_id?: number | string;
      course_id?: number | string;
      regime?: Regime | string;
      day_of_week?: number | string;
    } = {},
    signal?: AbortSignal
  ): Promise<ScheduleGridData> {
    const res = await http.get<ApiResponse<ScheduleGridData>>(
      '/schedules/grid',
      params,
      signal
    );
    return res.data;
  },

  async conflicts(
    params: { semester_id?: number | string; course_id?: number | string } = {},
    signal?: AbortSignal
  ): Promise<{ data: ScheduleConflict[]; meta: { semester_id: number | null; total: number } }> {
    return http.get('/schedules/conflicts', params, signal);
  },

  async preview(payload: {
    semester_id: number;
    course_id?: number | null;
    regime?: Regime | null;
    mode?: 'missing_only' | 'regenerate';
    replace_existing?: boolean;
  }): Promise<{ data: ScheduleGenerationRun; message?: string }> {
    return http.post('/schedules/preview', payload);
  },

  async generate(payload: {
    semester_id: number;
    course_id?: number | null;
    regime?: Regime | null;
    mode?: 'missing_only' | 'regenerate';
    preview_only?: boolean;
    replace_existing?: boolean;
    async?: boolean;
  }): Promise<{ data: ScheduleGenerationRun; message?: string }> {
    return http.post('/schedules/generate', payload);
  },

  async runs(
    params: { semester_id?: number | string; course_id?: number | string } = {},
    signal?: AbortSignal
  ): Promise<ScheduleGenerationRun[]> {
    const res = await http.get<ApiResponse<ScheduleGenerationRun[]>>(
      '/schedules/runs',
      params,
      signal
    );
    return res.data;
  },

  async getRun(runId: number, signal?: AbortSignal): Promise<ScheduleGenerationRun> {
    const res = await http.get<ApiResponse<ScheduleGenerationRun>>(
      `/schedules/runs/${runId}`,
      undefined,
      signal
    );
    return res.data;
  },

  async applyRun(
    runId: number,
    replaceExisting = false
  ): Promise<{ data: ScheduleGenerationRun; message?: string }> {
    return http.post(`/schedules/runs/${runId}/apply`, {
      replace_existing: replaceExisting,
    });
  },

  async validate(payload: {
    semester_id: number;
    course_id?: number | null;
  }): Promise<ScheduleValidationResult> {
    const res = await http.post<ApiResponse<ScheduleValidationResult>>(
      '/schedules/validate',
      payload
    );
    return res.data;
  },

  async create(payload: {
    semester_id: number;
    assignment_id: number;
    period_id: number;
    room_id: number;
    teacher_id?: number | null;
  }): Promise<ScheduleEntry> {
    const res = await http.post<ApiResponse<ScheduleEntry>>('/schedules', payload);
    return res.data;
  },

  async update(
    scheduleId: number,
    payload: {
      period_id: number;
      room_id: number;
      teacher_id?: number | null;
    }
  ): Promise<ScheduleEntry> {
    const res = await http.put<ApiResponse<ScheduleEntry>>(
      `/schedules/${scheduleId}`,
      payload
    );
    return res.data;
  },

  async remove(scheduleId: number): Promise<void> {
    await http.delete<void>(`/schedules/${scheduleId}`);
  },

  async clear(payload: {
    semester_id: number;
    course_id?: number | null;
    regime?: Regime | null;
    confirm: boolean;
  }): Promise<{ data: { deleted_count: number }; message?: string }> {
    const qs = new URLSearchParams();
    qs.set('semester_id', String(payload.semester_id));
    if (payload.course_id) qs.set('course_id', String(payload.course_id));
    if (payload.regime) qs.set('regime', payload.regime);
    qs.set('confirm', payload.confirm ? '1' : '0');
    return http.delete(`/schedules/clear?${qs.toString()}`);
  },
};
