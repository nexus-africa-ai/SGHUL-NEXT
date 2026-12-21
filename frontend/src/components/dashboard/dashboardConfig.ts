import type { DashboardKpis, UserRole } from '@/types/api';

export interface DashboardMetricDescriptor {
  id: string;
  label: string;
  value: string;
  helper: string;
  tone?: 'default' | 'success' | 'warning';
}

export function buildDashboardMetrics(
  role: UserRole,
  kpis: DashboardKpis
): DashboardMetricDescriptor[] {
  const occupancyDescriptor: DashboardMetricDescriptor | null =
    kpis.room_occupancy_rate !== null
      ? {
          id: 'room_occupancy_rate',
          label: 'Ocupação das salas',
          value: `${kpis.room_occupancy_rate.toFixed(1)}%`,
          helper: 'Blocos ocupados no semestre',
        }
      : null;

  if (role === 'admin' || role === 'direccao') {
    const items: DashboardMetricDescriptor[] = [
      {
        id: 'teachers_total',
        label: 'Total de docentes',
        value: String(kpis.teachers_total),
        helper: 'Corpo docente registado',
      },
      {
        id: 'courses_total',
        label: 'Total de cursos',
        value: String(kpis.courses_total),
        helper: 'Cursos activos na instituição',
      },
      {
        id: 'classes_total',
        label: 'Total de turmas',
        value: String(kpis.classes_total),
        helper: 'Laboral e pós-laboral',
      },
      {
        id: 'subjects_total',
        label: 'Total de disciplinas',
        value: String(kpis.subjects_total),
        helper: 'Unidades curriculares',
      },
      {
        id: 'rooms_total',
        label: 'Total de salas',
        value: String(kpis.rooms_total),
        helper: 'Salas, laboratórios e anfiteatros',
      },
      {
        id: 'published_schedules_count',
        label: 'Horários publicados',
        value: String(kpis.published_schedules_count),
        helper: 'Visíveis no portal público',
        tone: 'success',
      },
      {
        id: 'draft_schedules_count',
        label: 'Em elaboração',
        value: String(kpis.draft_schedules_count),
        helper: 'Rascunhos no semestre',
      },
      {
        id: 'pending_approval_count',
        label: 'Pendentes de aprovação',
        value: String(kpis.pending_approval_count),
        helper: 'Em validação ou aprovados',
        tone: kpis.pending_approval_count > 0 ? 'warning' : 'default',
      },
    ];

    if (occupancyDescriptor) items.push(occupancyDescriptor);
    return items;
  }

  if (role === 'director') {
    const items: DashboardMetricDescriptor[] = [
      {
        id: 'classes_total',
        label: 'Turmas do curso',
        value: String(kpis.classes_total),
        helper: 'Turmas no seu âmbito',
      },
      {
        id: 'subjects_total',
        label: 'Disciplinas no plano',
        value: String(kpis.subjects_total),
        helper: 'Unidades atribuídas',
      },
      {
        id: 'teachers_total',
        label: 'Docentes afectados',
        value: String(kpis.teachers_total),
        helper: 'Com aulas no curso',
      },
      {
        id: 'scheduled_lessons_count',
        label: 'Aulas alocadas',
        value: `${kpis.scheduled_lessons_count} / ${kpis.assigned_lessons_target}`,
        helper: 'Progresso semanal do semestre',
      },
      {
        id: 'published_schedules_count',
        label: 'Horários publicados',
        value: String(kpis.published_schedules_count),
        helper: 'Estado publicado',
        tone: 'success',
      },
      {
        id: 'draft_schedules_count',
        label: 'Em elaboração',
        value: String(kpis.draft_schedules_count),
        helper: 'Rascunhos do curso',
      },
      {
        id: 'pending_approval_count',
        label: 'Pendentes de aprovação',
        value: String(kpis.pending_approval_count),
        helper: 'Aguardam validação/publicação',
        tone: kpis.pending_approval_count > 0 ? 'warning' : 'default',
      },
    ];

    if (occupancyDescriptor) items.push(occupancyDescriptor);
    return items;
  }

  if (role === 'chefe') {
    return [
      {
        id: 'teachers_total',
        label: 'Docentes do departamento',
        value: String(kpis.teachers_total),
        helper: 'Equipa docente vinculada',
      },
      {
        id: 'subjects_total',
        label: 'Disciplinas do departamento',
        value: String(kpis.subjects_total),
        helper: 'Unidades sob sua gestão',
      },
      {
        id: 'courses_total',
        label: 'Cursos do departamento',
        value: String(kpis.courses_total),
        helper: 'Cursos associados',
      },
      {
        id: 'classes_total',
        label: 'Turmas abrangidas',
        value: String(kpis.classes_total),
        helper: 'Turmas dos cursos vinculados',
      },
      {
        id: 'published_schedules_count',
        label: 'Horários publicados',
        value: String(kpis.published_schedules_count),
        helper: 'Cursos publicados',
        tone: 'success',
      },
      {
        id: 'draft_schedules_count',
        label: 'Em elaboração',
        value: String(kpis.draft_schedules_count),
        helper: 'Cursos em rascunho',
      },
      {
        id: 'pending_approval_count',
        label: 'Pendentes de aprovação',
        value: String(kpis.pending_approval_count),
        helper: 'Em validação institucional',
        tone: kpis.pending_approval_count > 0 ? 'warning' : 'default',
      },
      {
        id: 'teacher_unavailability_count',
        label: 'Restrições registadas',
        value: String(kpis.teacher_unavailability_count ?? 0),
        helper: 'Períodos indisponíveis de docentes',
      },
    ];
  }

  if (role === 'secretaria') {
    const items: DashboardMetricDescriptor[] = [
      {
        id: 'rooms_total',
        label: 'Total de salas',
        value: String(kpis.rooms_total),
        helper: 'Capacidade física registada',
      },
      {
        id: 'periods_total',
        label: 'Períodos horários',
        value: String(kpis.periods_total),
        helper: 'Blocos laborais e pós-laborais',
      },
      {
        id: 'semesters_total',
        label: 'Semestres registados',
        value: String(kpis.semesters_total),
        helper: 'Histórico lectivo',
      },
      {
        id: 'published_schedules_count',
        label: 'Horários publicados',
        value: String(kpis.published_schedules_count),
        helper: 'Cursos publicados no semestre',
        tone: 'success',
      },
      {
        id: 'scheduled_lessons_count',
        label: 'Aulas publicadas',
        value: String(kpis.scheduled_lessons_count),
        helper: 'Sessões lectivas oficiais',
      },
    ];

    if (occupancyDescriptor) items.push(occupancyDescriptor);
    return items;
  }

  // Perfil Docente
  return [
    {
      id: 'scheduled_lessons_count',
      label: 'Aulas publicadas',
      value: String(kpis.scheduled_lessons_count),
      helper: 'Aulas semanais confirmadas',
      tone: 'success',
    },
    {
      id: 'classes_total',
      label: 'Turmas atribuídas',
      value: String(kpis.classes_total),
      helper: 'Em horários publicados',
    },
    {
      id: 'subjects_total',
      label: 'Disciplinas lectivas',
      value: String(kpis.subjects_total),
      helper: 'No semestre seleccionado',
    },
    {
      id: 'rooms_total',
      label: 'Salas alocadas',
      value: String(kpis.rooms_total),
      helper: 'Espaços das suas aulas',
    },
    {
      id: 'published_schedules_count',
      label: 'Cursos publicados',
      value: String(kpis.published_schedules_count),
      helper: 'Onde lecciona neste semestre',
    },
    {
      id: 'teacher_unavailability_count',
      label: 'Indisponibilidades',
      value: String(kpis.teacher_unavailability_count ?? 0),
      helper: 'Blocos semanais declarados',
    },
  ];
}
