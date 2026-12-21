import type { ComponentType } from 'react';
import {
  BookOpen,
  Building2,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  ClipboardCheck,
  Clock,
  DoorOpen,
  FileBarChart2,
  FileCheck2,
  GraduationCap,
  History,
  Layers,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserCog,
  Users,
} from 'lucide-react';
import type { User, UserRole } from '@/types/api';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: ComponentType<{ className?: string }>;
  roles: UserRole[];
  requiredPermissions?: string[];
  section: 'principal' | 'academico' | 'horarios' | 'governanca';
  phase: 'Fase 3' | 'Fase 4' | 'Fase 5' | 'Fase 6' | 'Fase 7';
  implemented: boolean;
  apiEndpoints: string[];
  description: string;
}

const ALL_STAFF: UserRole[] = [
  'admin',
  'director',
  'chefe',
  'docente',
  'secretaria',
  'direccao',
];

/**
 * Os 20 módulos institucionais autenticados do SGHUL Next Generation
 * (complementados pelo Portal Público "/" para estudantes e público).
 */
export const NAVIGATION_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    path: '/app',
    icon: LayoutDashboard,
    roles: ALL_STAFF,
    requiredPermissions: ['dashboard.view'],
    section: 'principal',
    phase: 'Fase 4',
    implemented: true,
    apiEndpoints: ['GET /api/v1/dashboard/summary', 'GET /api/v1/dashboard/charts'],
    description:
      'Indicadores institucionais em tempo real filtrados pelo perfil e âmbito do utilizador autenticado.',
  },
  {
    id: 'consulta',
    label: 'Consulta de Horários',
    path: '/app/consulta',
    icon: CalendarDays,
    roles: ALL_STAFF,
    requiredPermissions: [
      'schedules.view_all',
      'schedules.view_published',
      'schedules.view_own_published',
    ],
    section: 'principal',
    phase: 'Fase 6',
    implemented: true,
    apiEndpoints: ['GET /api/v1/schedules', 'GET /api/v1/schedules/grid'],
    description:
      'Consulta interna por turma, docente, sala, curso ou vista geral, respeitando visibilidade de rascunhos e publicados.',
  },
  {
    id: 'departamentos',
    label: 'Departamentos',
    path: '/app/departamentos',
    icon: Building2,
    roles: ['admin'],
    requiredPermissions: ['departments.manage'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/departments', 'POST /api/v1/departments'],
    description: 'Gestão estrutural dos departamentos académicos da UniLicungo.',
  },
  {
    id: 'cursos',
    label: 'Cursos',
    path: '/app/cursos',
    icon: GraduationCap,
    roles: ['admin'],
    requiredPermissions: ['courses.manage'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/courses', 'POST /api/v1/courses'],
    description: 'Catálogo de cursos vinculados aos departamentos e respectiva duração.',
  },
  {
    id: 'docentes',
    label: 'Docentes',
    path: '/app/docentes',
    icon: UserCheck,
    roles: ['admin', 'chefe'],
    requiredPermissions: ['teachers.manage', 'teachers.manage_own_department'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/teachers', 'POST /api/v1/teachers'],
    description: 'Corpo docente gerido globalmente ou pelo Chefe no âmbito do departamento.',
  },
  {
    id: 'disciplinas',
    label: 'Disciplinas',
    path: '/app/disciplinas',
    icon: BookOpen,
    roles: ['admin', 'chefe'],
    requiredPermissions: ['subjects.manage', 'subjects.manage_own_department'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/subjects', 'POST /api/v1/subjects'],
    description: 'Unidades curriculares com carga semanal e tipo de sala requerido.',
  },
  {
    id: 'turmas',
    label: 'Turmas',
    path: '/app/turmas',
    icon: Layers,
    roles: ['admin', 'director'],
    requiredPermissions: ['classes.manage', 'classes.manage_own_course'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/classes', 'POST /api/v1/classes'],
    description: 'Turmas por curso, ano curricular, regime (laboral/pós-laboral) e lotação.',
  },
  {
    id: 'salas',
    label: 'Salas',
    path: '/app/salas',
    icon: DoorOpen,
    roles: ['admin', 'secretaria'],
    requiredPermissions: ['rooms.manage'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/rooms', 'POST /api/v1/rooms'],
    description: 'Salas de aula, laboratórios e anfiteatros com capacidade e localização.',
  },
  {
    id: 'semestres',
    label: 'Semestres',
    path: '/app/semestres',
    icon: CalendarRange,
    roles: ['admin', 'secretaria'],
    requiredPermissions: ['semesters.manage'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/semesters', 'POST /api/v1/semesters'],
    description: 'Gestão de períodos lectivos e definição do semestre activo.',
  },
  {
    id: 'periodos',
    label: 'Períodos Horários',
    path: '/app/periodos',
    icon: Clock,
    roles: ['admin', 'secretaria'],
    requiredPermissions: ['periods.manage'],
    section: 'academico',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/periods', 'POST /api/v1/periods'],
    description: 'Blocos de dias e horas por regime laboral e pós-laboral.',
  },
  {
    id: 'atribuicoes',
    label: 'Atribuições',
    path: '/app/atribuicoes',
    icon: ClipboardCheck,
    roles: ['admin', 'director', 'chefe'],
    requiredPermissions: [
      'assignments.view',
      'assignments.view_own_course',
      'assignments.view_own_department',
    ],
    section: 'horarios',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/assignments', 'PATCH /api/v1/assignments/{id}/teacher'],
    description: 'Plano curricular das turmas (Director) e afectação de docentes (Chefe).',
  },
  {
    id: 'disponibilidade',
    label: 'Disponibilidade Docente',
    path: '/app/disponibilidade',
    icon: CalendarClock,
    roles: ['admin', 'chefe', 'docente', 'director'],
    requiredPermissions: [
      'availability.manage',
      'availability.manage_self',
      'availability.manage_own_department',
    ],
    section: 'horarios',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: [
      'GET /api/v1/teachers/{id}/availability',
      'PUT /api/v1/teachers/{id}/availability',
    ],
    description: 'Declaração de restrições e janelas disponíveis por docente e período.',
  },
  {
    id: 'horarios',
    label: 'Elaborar e Gerar Horário',
    path: '/app/horarios',
    icon: Sparkles,
    roles: ['admin', 'director'],
    requiredPermissions: [
      'schedules.manage',
      'schedules.manage_own_course',
      'schedules.generate',
      'schedules.generate_own_course',
    ],
    section: 'horarios',
    phase: 'Fase 6',
    implemented: true,
    apiEndpoints: [
      'POST /api/v1/schedules/generate',
      'POST /api/v1/schedules/preview',
      'GET /api/v1/schedules/conflicts',
      'POST /api/v1/schedules',
    ],
    description:
      'Geração inteligente em 2 fases, detecção de conflitos e ajuste manual em calendário.',
  },
  {
    id: 'publicacoes',
    label: 'Publicação e Aprovação',
    path: '/app/publicacoes',
    icon: FileCheck2,
    roles: ['admin', 'director', 'direccao', 'secretaria'],
    requiredPermissions: [
      'schedules.publish',
      'schedules.publish_own_course',
      'publications.view',
      'schedules.view_published',
    ],
    section: 'horarios',
    phase: 'Fase 7',
    implemented: true,
    apiEndpoints: [
      'GET /api/v1/publications',
      'POST /api/v1/publications/transition',
      'GET /api/v1/publications/versions',
    ],
    description:
      'Submissão, validação institucional, aprovação e publicação oficial de horários por curso.',
  },
  {
    id: 'relatorios',
    label: 'Relatórios e Exportação',
    path: '/app/relatorios',
    icon: FileBarChart2,
    roles: ['admin', 'director', 'chefe', 'secretaria', 'direccao'],
    requiredPermissions: [
      'reports.view',
      'reports.view_own_course',
      'reports.view_own_department',
    ],
    section: 'governanca',
    phase: 'Fase 7',
    implemented: true,
    apiEndpoints: ['GET /api/v1/reports/{type}', 'GET /api/v1/reports/{type}/export'],
    description: 'Relatórios institucionais por curso, turma, docente e sala em PDF e XLSX.',
  },
  {
    id: 'utilizadores',
    label: 'Utilizadores',
    path: '/app/utilizadores',
    icon: Users,
    roles: ['admin'],
    requiredPermissions: ['users.manage'],
    section: 'governanca',
    phase: 'Fase 3',
    implemented: true,
    apiEndpoints: [
      'GET /api/v1/users',
      'POST /api/v1/users',
      'PATCH /api/v1/users/{id}/toggle-active',
    ],
    description:
      'Administração de contas, perfis RBAC e vínculos de curso, departamento e docente.',
  },
  {
    id: 'perfis',
    label: 'Perfis e Permissões',
    path: '/app/perfis',
    icon: ShieldCheck,
    roles: ['admin', 'director', 'chefe', 'direccao'],
    requiredPermissions: ['roles.view'],
    section: 'governanca',
    phase: 'Fase 3',
    implemented: true,
    apiEndpoints: ['GET /api/v1/roles'],
    description:
      'Consulta da matriz institucional de perfis, permissões e regras de isolamento.',
  },
  {
    id: 'auditoria',
    label: 'Auditoria e Versões',
    path: '/app/auditoria',
    icon: History,
    roles: ['admin', 'direccao'],
    requiredPermissions: ['audit.view'],
    section: 'governanca',
    phase: 'Fase 7',
    implemented: true,
    apiEndpoints: ['GET /api/v1/audit-logs', 'GET /api/v1/publications/versions'],
    description:
      'Rastreabilidade completa de alterações e histórico de versões publicadas.',
  },
  {
    id: 'configuracoes',
    label: 'Configurações',
    path: '/app/configuracoes',
    icon: Settings,
    roles: ['admin'],
    requiredPermissions: ['settings.manage'],
    section: 'governanca',
    phase: 'Fase 5',
    implemented: true,
    apiEndpoints: ['GET /api/v1/settings', 'PUT /api/v1/settings'],
    description:
      'Parâmetros institucionais, duração padrão das aulas e regras de funcionamento.',
  },
  {
    id: 'conta',
    label: 'A Minha Conta',
    path: '/app/conta',
    icon: UserCog,
    roles: ALL_STAFF,
    section: 'governanca',
    phase: 'Fase 3',
    implemented: true,
    apiEndpoints: [
      'GET /api/v1/auth/me',
      'PUT /api/v1/auth/password',
      'GET /api/v1/auth/sessions',
    ],
    description:
      'Gestão segura da palavra-passe, sessões activas e consulta do perfil autenticado.',
  },
];

export const SECTION_LABELS: Record<NavItem['section'], string> = {
  principal: 'Visão Geral',
  academico: 'Estrutura Académica',
  horarios: 'Planeamento de Horários',
  governanca: 'Relatórios e Governação',
};

export function userCanAccessNavItem(
  item: NavItem,
  user: Pick<User, 'role' | 'permissions'> | null
): boolean {
  if (!user) return false;
  if (!item.roles.includes(user.role)) return false;

  if (
    user.role !== 'admin' &&
    item.requiredPermissions &&
    item.requiredPermissions.length > 0 &&
    Array.isArray(user.permissions) &&
    user.permissions.length > 0
  ) {
    return item.requiredPermissions.some((perm) =>
      user.permissions?.includes(perm)
    );
  }

  return true;
}

export function getAuthorizedNavItems(
  user: Pick<User, 'role' | 'permissions'> | null
): NavItem[] {
  if (!user) return [];
  return NAVIGATION_ITEMS.filter((item) => userCanAccessNavItem(item, user));
}

export function groupNavBySection(items: NavItem[]) {
  return (['principal', 'academico', 'horarios', 'governanca'] as const)
    .map((section) => ({
      key: section,
      title: SECTION_LABELS[section],
      items: items.filter((item) => item.section === section),
    }))
    .filter((section) => section.items.length > 0);
}
