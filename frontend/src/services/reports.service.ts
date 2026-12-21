import { http } from '@/lib/http';
import type {
  ApiResponse,
  InstitutionalReportData,
  InstitutionalReportType,
} from '@/types/api';

export interface ReportFilterParams {
  semester_id?: number | string;
  course_id?: number | string;
  academic_class_id?: number | string;
  teacher_id?: number | string;
  regime?: string;
}

export const REPORT_CATALOG: Array<{
  type: InstitutionalReportType;
  label: string;
  category: 'horarios' | 'infraestrutura' | 'governanca';
  description: string;
}> = [
  {
    type: 'schedules_by_course',
    label: 'Horários por Curso',
    category: 'horarios',
    description: 'Distribuição completa das aulas por curso, turma, dia, sala e docente.',
  },
  {
    type: 'schedules_by_class',
    label: 'Horários por Turma',
    category: 'horarios',
    description: 'Carga lectiva semanal, número de disciplinas e docentes por turma.',
  },
  {
    type: 'schedules_by_teacher',
    label: 'Horários por Docente',
    category: 'horarios',
    description: 'Alocação detalhada das turmas, disciplinas e salas por docente.',
  },
  {
    type: 'teacher_workload',
    label: 'Carga Horária dos Docentes',
    category: 'horarios',
    description: 'Comparativo entre blocos previstos no plano curricular e blocos agendados.',
  },
  {
    type: 'room_occupancy',
    label: 'Ocupação das Salas',
    category: 'infraestrutura',
    description: 'Taxa de utilização semanal, blocos livres e capacidade por sala.',
  },
  {
    type: 'weekly_distribution',
    label: 'Distribuição Semanal das Aulas',
    category: 'infraestrutura',
    description: 'Concentração diária de aulas entre Segunda-feira e Sábado por regime.',
  },
  {
    type: 'lessons_by_regime',
    label: 'Aulas por Regime',
    category: 'infraestrutura',
    description: 'Comparativo de aulas Laboral vs Pós-laboral por curso.',
  },
  {
    type: 'publication_stats',
    label: 'Estatísticas de Publicação',
    category: 'governanca',
    description: 'Situação do ciclo de aprovação e publicação institucional por curso.',
  },
  {
    type: 'change_history',
    label: 'Histórico de Alterações',
    category: 'governanca',
    description: 'Cronologia das versões geradas, aprovações, publicações e restaurações.',
  },
  {
    type: 'conflicts_and_quality',
    label: 'Indicadores de Conflitos e Qualidade',
    category: 'governanca',
    description: 'Cobertura curricular, docentes em falta, choques activos e índice de qualidade.',
  },
];

export const reportsService = {
  async fetchReport(
    type: InstitutionalReportType,
    params?: ReportFilterParams,
    signal?: AbortSignal
  ): Promise<InstitutionalReportData> {
    const res = await http.get<ApiResponse<InstitutionalReportData>>(
      `/reports/${type}`,
      params as Record<string, string | number | undefined>,
      signal
    );
    return res.data;
  },

  async exportReport(
    type: InstitutionalReportType,
    format: 'pdf' | 'xlsx',
    params?: ReportFilterParams
  ): Promise<void> {
    return http.download(
      `/reports/${type}/export/${format}`,
      params as Record<string, string | number | undefined>,
      `relatorio_${type}.${format}`
    );
  },

  async exportScheduleGrid(
    format: 'pdf' | 'xlsx',
    params?: {
      semester_id?: number | string;
      view?: string;
      target_id?: number | string;
      course_id?: number | string;
      regime?: string;
    }
  ): Promise<void> {
    return http.download(
      `/schedules/export/${format}`,
      params,
      `horario_${params?.view ?? 'geral'}.${format}`
    );
  },
};
