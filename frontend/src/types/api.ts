export type UserRole =
  | 'admin'
  | 'director'
  | 'chefe'
  | 'docente'
  | 'secretaria'
  | 'direccao';

export type Regime = 'laboral' | 'pos-laboral';

export type RoomType = 'Sala de aula' | 'Laboratório' | 'Anfiteatro';

export type PublicationStatus =
  | 'draft'
  | 'in_validation'
  | 'academically_validated'
  | 'approved'
  | 'published'
  | 'archived';

export const USER_ROLE_LABELS: Record<UserRole, string> = {
  admin: 'Administrador',
  director: 'Director de Curso',
  chefe: 'Chefe de Departamento',
  docente: 'Docente',
  secretaria: 'Registo Académico',
  direccao: 'Direcção da Faculdade',
};

export const REGIME_LABELS: Record<Regime, string> = {
  laboral: 'Laboral',
  'pos-laboral': 'Pós-laboral',
};

export const PUBLICATION_STATUS_LABELS: Record<PublicationStatus, string> = {
  draft: 'Rascunho',
  in_validation: 'Aguardando validação académica',
  academically_validated: 'Validado academicamente',
  approved: 'Aprovado institucionalmente',
  published: 'Publicado oficialmente',
  archived: 'Arquivado',
};

export const DAYS_OF_WEEK = [
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
] as const;

export interface Department {
  id: number;
  name: string;
  is_active: boolean;
  courses_count?: number;
  teachers_count?: number;
  subjects_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface DepartmentDetail extends Department {
  courses: Array<{
    id: number;
    code: string;
    name: string;
    duration_years: number;
    is_active: boolean;
  }>;
  teachers: Array<{
    id: number;
    code: string;
    name: string;
    email: string | null;
    phone: string | null;
    category: string | null;
  }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    weekly_hours: number;
    required_room_type: RoomType;
  }>;
}

export interface Course {
  id: number;
  code: string;
  name: string;
  department_id: number;
  duration_years: number;
  is_active: boolean;
  department?: Department;
  directors?: Array<{ id: number; name: string; email: string; course_id: number }>;
  classes_count?: number;
  subjects_count?: number;
  created_at?: string;
  updated_at?: string;
}

export interface CourseDetail extends Course {
  classes: Array<{
    id: number;
    code: string;
    year: number;
    regime: Regime;
    student_count: number;
  }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    weekly_hours: number;
    required_room_type: RoomType;
  }>;
}

export interface Teacher {
  id: number;
  code: string;
  name: string;
  phone: string | null;
  email: string | null;
  category: string | null;
  department_id: number;
  department?: Department;
  assignments_count?: number;
  schedules_count?: number;
  unavailable_periods_count?: number;
}

export interface TeacherDetail extends Teacher {
  assignments: Array<{
    id: number;
    weekly_lessons: number;
    semester?: { id: number; name: string; is_active: boolean };
    academic_class?: {
      id: number;
      code: string;
      year: number;
      regime: Regime;
      course?: { id: number; code: string; name: string };
    };
    subject?: { id: number; code: string; name: string; weekly_hours: number };
  }>;
  schedules: Array<{
    id: number;
    semester?: { id: number; name: string; is_active: boolean };
    period?: {
      id: number;
      day_of_week: number;
      start_time: string;
      end_time: string;
      regime: Regime;
    };
    room?: { id: number; code: string; name: string | null };
    academic_class?: { id: number; code: string };
    assignment?: { subject?: { id: number; code: string; name: string } };
  }>;
  unavailable_periods: Array<
    Period & { pivot?: { reason: string | null } }
  >;
}

export interface Subject {
  id: number;
  code: string;
  name: string;
  department_id: number;
  course_id: number | null;
  weekly_hours: number;
  required_room_type: RoomType;
  department?: Department;
  course?: { id: number; code: string; name: string } | null;
  assignments_count?: number;
}

export interface Room {
  id: number;
  code: string;
  name: string | null;
  capacity: number;
  location: string | null;
  type: RoomType;
  is_available: boolean;
  schedules_count?: number;
}

export interface AcademicClass {
  id: number;
  code: string;
  course_id: number;
  year: number;
  regime: Regime;
  student_count: number;
  course?: Course;
  assignments_count?: number;
  schedules_count?: number;
}

export interface Period {
  id: number;
  day_of_week: number;
  start_time: string;
  end_time: string;
  regime: Regime;
  schedules_count?: number;
}

export interface Semester {
  id: number;
  name: string;
  academic_year: string | null;
  start_date: string | null;
  end_date: string | null;
  is_active: boolean;
  assignments_count?: number;
  schedules_count?: number;
  publications_count?: number;
}

export interface User {
  id: number;
  name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  course_id: number | null;
  department_id: number | null;
  teacher_id: number | null;
  course?: Course | null;
  department?: Department | null;
  teacher?: Teacher | null;
  permissions?: string[];
}

export interface UserSession {
  id: string;
  ip_address: string | null;
  user_agent: string | null;
  last_activity: string;
  is_current: boolean;
}

export interface RoleMatrixEntry {
  label: string;
  scope: string;
  description: string;
  permissions: string[];
}

export type RoleMatrixMap = Record<string, RoleMatrixEntry>;

export interface UserOptionsData {
  departments: Array<{ id: number; name: string }>;
  courses: Array<{ id: number; code: string; name: string; department_id: number }>;
  teachers: Array<{ id: number; code: string; name: string; department_id: number }>;
}

export interface Assignment {
  id: number;
  semester_id: number;
  academic_class_id: number;
  subject_id: number;
  teacher_id: number | null;
  weekly_lessons: number;
  schedules_count?: number;
  semester?: { id: number; name: string; is_active: boolean };
  academic_class?: {
    id: number;
    code: string;
    course_id: number;
    year: number;
    regime: Regime;
    student_count: number;
    course?: { id: number; code: string; name: string };
  };
  subject?: {
    id: number;
    code: string;
    name: string;
    department_id: number;
    weekly_hours: number;
    required_room_type: RoomType;
    department?: { id: number; name: string };
  };
  teacher?: {
    id: number;
    code: string;
    name: string;
    department_id: number;
  } | null;
}

export interface AssignmentOptionsData {
  semesters: Array<{ id: number; name: string; academic_year: string | null; is_active: boolean }>;
  classes: Array<{
    id: number;
    code: string;
    course_id: number;
    year: number;
    regime: Regime;
    course?: { id: number; code: string; name: string };
  }>;
  subjects: Array<{
    id: number;
    code: string;
    name: string;
    department_id: number;
    course_id: number | null;
    weekly_hours: number;
    department?: { id: number; name: string };
  }>;
  teachers: Array<{
    id: number;
    code: string;
    name: string;
    department_id: number;
    department?: { id: number; name: string };
  }>;
}

export interface TeacherUnavailabilityItem {
  period_id: number;
  reason: string | null;
}

export interface TeacherAvailabilityData {
  teacher: {
    id: number;
    code: string;
    name: string;
    email: string | null;
    category: string | null;
    department_id: number;
    department?: { id: number; name: string } | null;
  };
  periods: Period[];
  unavailable: TeacherUnavailabilityItem[];
  scheduled_period_ids: number[];
}

export type ScheduleConsultationView =
  | 'class'
  | 'teacher'
  | 'room'
  | 'course'
  | 'general';

export interface ScheduleEntry {
  id: number;
  semester_id: number;
  assignment_id: number;
  academic_class_id: number;
  teacher_id: number;
  room_id: number;
  period_id: number;
  course_id?: number | null;
  course_code?: string | null;
  course_name?: string | null;
  subject_id?: number | null;
  subject_code?: string | null;
  subject_name?: string;
  required_room_type?: RoomType | null;
  teacher_name?: string;
  teacher_code?: string | null;
  class_code?: string;
  class_year?: number | null;
  student_count?: number | null;
  room_code?: string;
  room_name?: string | null;
  room_capacity?: number | null;
  room_type?: RoomType | null;
  day_of_week?: number;
  start_time?: string;
  end_time?: string;
  regime?: Regime;
  is_published?: boolean;
  updated_at?: string | null;
  is_preview?: boolean;
}

export interface ScheduleConflict {
  schedule_id: number;
  related_schedule_id?: number | null;
  code: string;
  label: string;
  message: string;
  course_id?: number | null;
  course_code?: string | null;
  class_code?: string | null;
  subject_name?: string | null;
  teacher_name?: string | null;
  room_code?: string | null;
  day_of_week?: number | null;
  start_time?: string | null;
  end_time?: string | null;
}

export interface ScheduleGenerationDiagnostic {
  assignment_id: number;
  course_id?: number | null;
  course_code?: string | null;
  class_code?: string | null;
  subject_code?: string | null;
  subject_name?: string | null;
  teacher_name?: string | null;
  missing_lessons: number;
  reason_code: string;
  reason_label: string;
  details: string;
}

export interface ScheduleQualityMetrics {
  completion_rate: number;
  class_gaps: number;
  teacher_gaps: number;
  excessive_daily_repeats: number;
  room_switches: number;
  phase_a_penalty: number;
  phase_b_penalty: number;
  iterations: number;
  improvements: number;
  duration_ms: number;
}

export interface ProposedScheduleItem {
  semester_id: number;
  assignment_id: number;
  academic_class_id: number;
  course_id: number;
  course_code?: string | null;
  teacher_id: number;
  room_id: number;
  period_id: number;
  subject_code: string;
  subject_name: string;
  class_code: string;
  teacher_name: string;
  room_code: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  regime: Regime;
}

export interface ScheduleGenerationRun {
  id: number;
  semester_id: number;
  course_id: number | null;
  user_id: number | null;
  regime: Regime | null;
  mode: 'missing_only' | 'regenerate';
  preview_only: boolean;
  status: 'queued' | 'processing' | 'completed' | 'partial' | 'failed';
  total_lessons: number;
  placed_lessons: number;
  unplaced_lessons: number;
  quality_score: number | null;
  quality_metrics: ScheduleQualityMetrics | null;
  diagnostics: ScheduleGenerationDiagnostic[] | null;
  proposed_schedules: ProposedScheduleItem[] | null;
  error_message: string | null;
  applied_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at?: string;
  semester?: { id: number; name: string } | null;
  course?: { id: number; code: string; name: string } | null;
  user?: { id: number; name: string } | null;
}

export interface ScheduleValidationResult {
  semester_id: number;
  course_id: number | null;
  valid: boolean;
  scheduled_lessons_count: number;
  conflicts_count: number;
  conflicts: ScheduleConflict[];
  incomplete_assignments_count: number;
  incomplete_assignments: Array<{
    assignment_id: number;
    class_code: string | null;
    subject_name: string | null;
    teacher_name: string | null;
    weekly_lessons: number;
    scheduled_lessons: number;
    missing_teacher: boolean;
  }>;
}

export interface ScheduleGridData {
  semester_id: number | null;
  view: ScheduleConsultationView;
  target_id: number | null;
  published_course_ids: number[];
  periods: Period[];
  schedules: ScheduleEntry[];
}

export interface ScheduleOptionsData {
  active_semester_id: number | null;
  published_course_ids: number[];
  semesters: Array<{
    id: number;
    name: string;
    academic_year: string | null;
    is_active: boolean;
  }>;
  courses: Array<{
    id: number;
    code: string;
    name: string;
    department_id: number;
    duration_years: number;
    is_active: boolean;
  }>;
  classes: AcademicClass[];
  teachers: Array<{
    id: number;
    code: string;
    name: string;
    department_id: number;
  }>;
  rooms: Room[];
  periods: Period[];
  assignments: Assignment[];
}

export interface PublicationActionOption {
  target_status: PublicationStatus;
  label: string;
  requires_notes: boolean;
  variant: 'primary' | 'destructive' | 'outline';
  allowed: boolean;
  blocked_reason: string | null;
}

export interface PublicationCourseMetrics {
  assignments_count: number;
  required_lessons: number;
  scheduled_lessons: number;
  missing_teachers_count: number;
  incomplete_assignments_count: number;
  conflicts_count: number;
  coverage_percent: number;
  quality_score: number;
}

export interface SchedulePublication {
  id: number | null;
  semester_id: number;
  semester_name?: string;
  academic_year?: string | null;
  course_id: number;
  course_code?: string;
  course_name?: string;
  department_name?: string | null;
  status: PublicationStatus;
  status_label?: string;
  current_version_number?: number;
  versions_count?: number;
  quality_score?: number | null;
  submitted_by?: number | null;
  submitted_by_name?: string | null;
  submitted_at: string | null;
  academically_validated_by?: number | null;
  academically_validated_by_name?: string | null;
  academically_validated_at?: string | null;
  approved_by?: number | null;
  approved_by_name?: string | null;
  approved_at: string | null;
  rejected_by?: number | null;
  rejected_by_name?: string | null;
  rejected_at?: string | null;
  rejection_reason?: string | null;
  published_by?: number | null;
  published_by_name?: string | null;
  published_at: string | null;
  archived_at: string | null;
  notes?: string | null;
  metrics?: PublicationCourseMetrics;
  available_actions?: PublicationActionOption[];
}

export interface PublicationsIndexData {
  semester: {
    id: number;
    name: string;
    academic_year: string | null;
    is_active: boolean;
  } | null;
  items: SchedulePublication[];
}

export interface VersionSnapshotLesson {
  schedule_id?: number;
  assignment_id: number;
  academic_class_id: number;
  class_code: string;
  class_year?: number | null;
  regime?: Regime;
  subject_id?: number | null;
  subject_code?: string | null;
  subject_name: string;
  teacher_id?: number | null;
  teacher_code?: string | null;
  teacher_name: string;
  room_id?: number | null;
  room_code: string;
  room_name?: string | null;
  period_id: number;
  day_of_week: number;
  day_label?: string;
  start_time: string | null;
  end_time: string | null;
}

export interface ScheduleVersion {
  id: number;
  semester_id: number;
  semester_name?: string | null;
  academic_year?: string | null;
  course_id: number;
  course_code?: string | null;
  course_name?: string | null;
  version_number: number;
  status: PublicationStatus;
  status_label?: string;
  action_type?: string | null;
  change_summary: string;
  lessons_count?: number;
  quality_metrics?: PublicationCourseMetrics | null;
  created_by: number | null;
  created_by_name?: string;
  created_by_role?: UserRole | string | null;
  created_at: string;
}

export interface ScheduleVersionDetail extends ScheduleVersion {
  snapshot_payload: VersionSnapshotLesson[];
}

export interface PublicationDetailData {
  semester: {
    id: number;
    name: string;
    academic_year: string | null;
  };
  course: {
    id: number;
    code: string;
    name: string;
    department_name?: string | null;
  };
  status: PublicationStatus;
  status_label: string;
  current_version_number: number;
  notes: string | null;
  rejection_reason: string | null;
  submitted_by: number | null;
  submitted_by_name: string | null;
  submitted_at: string | null;
  academically_validated_by?: number | null;
  academically_validated_by_name?: string | null;
  academically_validated_at?: string | null;
  approved_by_name: string | null;
  approved_at: string | null;
  rejected_by_name: string | null;
  rejected_at: string | null;
  published_by_name: string | null;
  published_at: string | null;
  archived_at: string | null;
  metrics: PublicationCourseMetrics;
  conflicts: ScheduleConflict[];
  incomplete_assignments: Array<{
    assignment_id: number;
    class_code: string;
    subject_name: string;
    teacher_name: string | null;
    weekly_lessons: number;
    scheduled_lessons: number;
    missing_teacher: boolean;
  }>;
  schedules: VersionSnapshotLesson[];
  versions: ScheduleVersion[];
  available_actions: PublicationActionOption[];
}

export interface VersionComparisonData {
  base_version: ScheduleVersion;
  target_version: ScheduleVersion;
  summary: {
    added_count: number;
    removed_count: number;
    changed_count: number;
    unchanged_count: number;
  };
  added: VersionSnapshotLesson[];
  removed: VersionSnapshotLesson[];
  changed: Array<{
    class_code: string;
    subject_name: string;
    before: VersionSnapshotLesson;
    after: VersionSnapshotLesson;
    changes: string[];
  }>;
}

export interface VersionRestoreResult {
  publication: SchedulePublication;
  new_version: ScheduleVersion;
  restored_lessons: number;
  skipped_lessons: Array<{
    subject_name: string;
    class_code: string;
    reason: string;
  }>;
}

export interface AuditLogEntry {
  id: number;
  user_id: number | null;
  user?: {
    id: number;
    name: string;
    email: string;
    role: UserRole;
  } | null;
  action: string;
  auditable_type: string;
  auditable_id: number | null;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  ip_address: string | null;
  user_agent?: string | null;
  created_at: string;
}

export interface AuditLogsPageResponse {
  data: AuditLogEntry[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
    actions: string[];
    actors: Array<{ id: number; name: string; email: string; role: UserRole }>;
  };
}

export type InstitutionalReportType =
  | 'schedules_by_course'
  | 'schedules_by_class'
  | 'schedules_by_teacher'
  | 'room_occupancy'
  | 'weekly_distribution'
  | 'lessons_by_regime'
  | 'publication_stats'
  | 'change_history'
  | 'conflicts_and_quality'
  | 'teacher_workload';

export interface InstitutionalReportData {
  type: InstitutionalReportType;
  title: string;
  subtitle: string;
  semester_id: number | null;
  semester_label: string;
  scope_label: string;
  generated_at: string;
  kpis: Array<{ label: string; value: string | number }>;
  chart_data: Array<{ label: string; value: number; secondary?: number }>;
  columns: Array<{ key: string; label: string }>;
  rows: Array<Record<string, string | number>>;
}

export interface PublicPortalOptionsData {
  public_teacher_search_enabled: boolean;
  active_semester_id: number | null;
  academic_years: string[];
  semesters: Array<{
    id: number;
    name: string;
    academic_year: string | null;
    is_active: boolean;
  }>;
  courses: Array<{
    id: number;
    code: string;
    name: string;
    department_id: number;
    department_name?: string | null;
    duration_years: number;
    version_number: number;
    published_at: string | null;
  }>;
  classes: Array<{
    id: number;
    code: string;
    course_id: number;
    year: number;
    regime: Regime;
  }>;
  teachers: Array<{
    id: number;
    code: string;
    name: string;
  }>;
  regimes: Array<{ value: Regime; label: string }>;
}

export interface PublicSchedulesData {
  semester: {
    id: number;
    name: string;
    academic_year: string | null;
  } | null;
  public_teacher_search_enabled: boolean;
  published_courses_count: number;
  version_label: string;
  periods: Period[];
  schedules: ScheduleEntry[];
}

export interface InstitutionSettings {
  institution_name: string;
  system_name: string;
  slogan: string;
  academic_year_default: string;
  lesson_duration_minutes: number;
  min_break_minutes: number;
  public_teacher_search_enabled: boolean;
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  version: string;
  database: 'connected' | 'unavailable';
  timestamp: string;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    current_page: number;
    last_page: number;
    per_page: number;
    total: number;
  };
}

export interface ApiResponse<T> {
  data: T;
  message?: string;
}

export interface LaravelValidationErrorPayload {
  message: string;
  errors?: Record<string, string[]>;
}

export interface DashboardScopeInfo {
  type:
    | 'global'
    | 'course'
    | 'department'
    | 'teacher'
    | 'academic_ops'
    | 'institutional_readonly';
  label: string;
  course: { id: number; code: string; name: string } | null;
  department: { id: number; name: string } | null;
  teacher: { id: number; code: string; name: string } | null;
}

export interface DashboardKpis {
  teachers_total: number;
  courses_total: number;
  classes_total: number;
  subjects_total: number;
  rooms_total: number;
  periods_total: number;
  semesters_total: number;
  published_schedules_count: number;
  draft_schedules_count: number;
  pending_approval_count: number;
  scheduled_lessons_count: number;
  assigned_lessons_target: number;
  room_occupancy_rate: number | null;
  teacher_unavailability_count: number | null;
}

export interface DashboardPublicationSummary {
  id: number;
  course_id: number;
  course_code: string;
  course_name: string;
  semester_name: string;
  status: PublicationStatus;
  updated_at: string | null;
}

export interface DashboardUpcomingLesson {
  id: number;
  subject_name: string;
  class_code: string;
  room_code: string;
  day_of_week: number;
  start_time: string;
  end_time: string;
  regime: Regime;
}

export interface DashboardSummaryData {
  role: UserRole;
  scope: DashboardScopeInfo;
  active_semester: Semester | null;
  semesters: Semester[];
  kpis: DashboardKpis;
  recent_publications: DashboardPublicationSummary[];
  upcoming_lessons: DashboardUpcomingLesson[];
}

export interface DashboardChartsData {
  semester_id: number | null;
  publications_by_status: Array<{
    status: PublicationStatus;
    label: string;
    count: number;
  }>;
  lessons_by_day: Array<{
    day_of_week: number;
    day: string;
    lessons: number;
  }>;
  room_occupancy_by_type: Array<{
    type: RoomType;
    rooms: number;
    occupied_slots: number;
    total_slots: number;
    occupancy_rate: number;
  }>;
  lessons_by_regime: Array<{
    regime: Regime;
    label: string;
    lessons: number;
  }>;
}

