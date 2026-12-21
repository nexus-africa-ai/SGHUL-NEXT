import { http } from '@/lib/http';
import type {
  ApiResponse,
  AuditLogsPageResponse,
  PublicationDetailData,
  PublicationStatus,
  PublicationsIndexData,
  SchedulePublication,
  ScheduleVersion,
  ScheduleVersionDetail,
  VersionComparisonData,
  VersionRestoreResult,
} from '@/types/api';

export const publicationsService = {
  async list(semesterId?: number | string, signal?: AbortSignal): Promise<PublicationsIndexData> {
    const res = await http.get<ApiResponse<PublicationsIndexData>>(
      '/publications',
      { semester_id: semesterId || undefined },
      signal
    );
    return res.data;
  },

  async showCourse(
    courseId: number,
    semesterId?: number | string,
    signal?: AbortSignal
  ): Promise<PublicationDetailData> {
    const res = await http.get<ApiResponse<PublicationDetailData>>(
      `/publications/courses/${courseId}`,
      { semester_id: semesterId || undefined },
      signal
    );
    return res.data;
  },

  async transition(payload: {
    semester_id: number;
    course_id: number;
    target_status: PublicationStatus;
    notes?: string;
  }): Promise<ApiResponse<SchedulePublication>> {
    return http.post<ApiResponse<SchedulePublication>>('/publications/transition', payload);
  },

  async exportCourse(
    courseId: number,
    format: 'pdf' | 'xlsx',
    params?: { semester_id?: number | string; regime?: string }
  ): Promise<void> {
    return http.download(
      `/publications/courses/${courseId}/export/${format}`,
      params,
      `horario_curso_${courseId}.${format}`
    );
  },

  async listVersions(
    params?: { semester_id?: number | string; course_id?: number | string },
    signal?: AbortSignal
  ): Promise<ScheduleVersion[]> {
    const res = await http.get<ApiResponse<ScheduleVersion[]>>(
      '/publications/versions',
      params,
      signal
    );
    return res.data;
  },

  async showVersion(versionId: number, signal?: AbortSignal): Promise<ScheduleVersionDetail> {
    const res = await http.get<ApiResponse<ScheduleVersionDetail>>(
      `/publications/versions/${versionId}`,
      undefined,
      signal
    );
    return res.data;
  },

  async compareVersions(
    baseVersionId: number,
    targetVersionId: number,
    signal?: AbortSignal
  ): Promise<VersionComparisonData> {
    const res = await http.get<ApiResponse<VersionComparisonData>>(
      '/publications/versions/compare',
      {
        base_version_id: baseVersionId,
        target_version_id: targetVersionId,
      },
      signal
    );
    return res.data;
  },

  async restoreVersion(
    versionId: number,
    reason?: string
  ): Promise<ApiResponse<VersionRestoreResult>> {
    return http.post<ApiResponse<VersionRestoreResult>>(
      `/publications/versions/${versionId}/restore`,
      { reason: reason || undefined }
    );
  },

  async listAuditLogs(
    params?: {
      search?: string;
      action?: string;
      user_id?: number | string;
      date_from?: string;
      date_to?: string;
      page?: number;
      per_page?: number;
    },
    signal?: AbortSignal
  ): Promise<AuditLogsPageResponse> {
    return http.get<AuditLogsPageResponse>('/audit-logs', params, signal);
  },
};
