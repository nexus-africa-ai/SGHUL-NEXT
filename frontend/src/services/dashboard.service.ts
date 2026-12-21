import { http } from '@/lib/http';
import type {
  ApiResponse,
  DashboardChartsData,
  DashboardSummaryData,
} from '@/types/api';

export const dashboardService = {
  async summary(
    semesterId?: number | null,
    signal?: AbortSignal
  ): Promise<DashboardSummaryData> {
    const res = await http.get<ApiResponse<DashboardSummaryData>>(
      '/dashboard/summary',
      semesterId ? { semester_id: semesterId } : undefined,
      signal
    );
    return res.data;
  },

  async charts(
    semesterId?: number | null,
    signal?: AbortSignal
  ): Promise<DashboardChartsData> {
    const res = await http.get<ApiResponse<DashboardChartsData>>(
      '/dashboard/charts',
      semesterId ? { semester_id: semesterId } : undefined,
      signal
    );
    return res.data;
  },
};
