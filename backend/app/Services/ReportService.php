<?php

namespace App\Services;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\ScheduleVersion;
use App\Models\Semester;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\ValidationException;

class ReportService
{
    public const SUPPORTED_TYPES = [
        'schedules_by_course',
        'schedules_by_class',
        'schedules_by_teacher',
        'room_occupancy',
        'weekly_distribution',
        'lessons_by_regime',
        'publication_stats',
        'change_history',
        'conflicts_and_quality',
        'teacher_workload',
    ];

    public function __construct(
        private readonly ScheduleExecutionService $execution,
        private readonly ConflictDetectorService $conflicts
    ) {
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function generate(User $actor, string $type, array $filters = []): array
    {
        if (! in_array($type, self::SUPPORTED_TYPES, true)) {
            throw ValidationException::withMessages([
                'type' => 'Tipo de relatório desconhecido: ' . $type,
            ]);
        }

        if ($actor->role === UserRole::DOCENTE) {
            throw new AuthorizationException('O perfil Docente não possui acesso aos relatórios institucionais.');
        }

        $semester = ! empty($filters['semester_id'])
            ? Semester::query()->findOrFail((int) $filters['semester_id'])
            : (Semester::query()->where('is_active', true)->first()
                ?? Semester::query()->orderByDesc('id')->first());

        $semesterId = $semester?->id ? (int) $semester->id : 0;
        $semesterLabel = $semester
            ? ($semester->academic_year ? $semester->academic_year . ' · ' . $semester->name : $semester->name)
            : 'Sem semestre activo';

        $courseId = ! empty($filters['course_id']) ? (int) $filters['course_id'] : null;
        if ($actor->role === UserRole::DIRECTOR) {
            if ($courseId !== null && $courseId !== (int) $actor->course_id) {
                throw new AuthorizationException('Não tem permissão para emitir relatórios de outro curso.');
            }
            $courseId = (int) $actor->course_id;
        }

        $scopeLabel = $this->scopeLabelFor($actor, $courseId);

        $visible = $semesterId > 0
            ? $this->execution->queryVisibleSchedules($actor, array_filter([
                'semester_id' => $semesterId,
                'course_id' => $courseId,
                'academic_class_id' => $filters['academic_class_id'] ?? null,
                'teacher_id' => $filters['teacher_id'] ?? null,
                'regime' => $filters['regime'] ?? null,
            ]))
            : ['items' => collect(), 'published_course_ids' => []];

        $schedules = collect($visible['items']);
        $publishedCourseIds = $visible['published_course_ids'] ?? [];

        $report = match ($type) {
            'schedules_by_course' => $this->reportSchedulesByCourse($schedules),
            'schedules_by_class' => $this->reportSchedulesByClass($schedules),
            'schedules_by_teacher' => $this->reportSchedulesByTeacher($schedules),
            'room_occupancy' => $this->reportRoomOccupancy($schedules),
            'weekly_distribution' => $this->reportWeeklyDistribution($schedules),
            'lessons_by_regime' => $this->reportLessonsByRegime($schedules),
            'publication_stats' => $this->reportPublicationStats($actor, $semesterId, $courseId),
            'change_history' => $this->reportChangeHistory($actor, $semesterId, $courseId),
            'conflicts_and_quality' => $this->reportConflictsAndQuality($actor, $semesterId, $courseId),
            'teacher_workload' => $this->reportTeacherWorkload($actor, $semesterId, $courseId, $publishedCourseIds),
        };

        return array_merge($report, [
            'type' => $type,
            'semester_id' => $semesterId ?: null,
            'semester_label' => $semesterLabel,
            'scope_label' => $scopeLabel,
            'generated_at' => now()->toISOString(),
            'raw_schedules' => $schedules->values()->all(),
        ]);
    }

    private function reportSchedulesByCourse($schedules): array
    {
        $rows = $schedules->map(fn ($s) => [
            'course' => trim(($s['course_code'] ?? '') . ' · ' . ($s['course_name'] ?? '-')),
            'class_code' => $s['class_code'] ?? '-',
            'regime' => ($s['regime'] ?? '') === Regime::POS_LABORAL->value ? 'Pós-laboral' : 'Laboral',
            'day' => ConflictDetectorService::DAY_LABELS[(int) ($s['day_of_week'] ?? 0)] ?? '-',
            'time' => trim(($s['start_time'] ?? '') . ' - ' . ($s['end_time'] ?? '')),
            'subject' => $s['subject_name'] ?? '-',
            'teacher' => $s['teacher_name'] ?? '-',
            'room' => $s['room_code'] ?? '-',
            'status' => ! empty($s['is_published']) ? 'Publicado' : 'Rascunho',
        ])->values()->all();

        $byCourse = $schedules->groupBy('course_code')->map(fn ($grp, $code) => [
            'label' => (string) ($code ?: 'Sem curso'),
            'value' => $grp->count(),
        ])->values()->all();

        return [
            'title' => 'Horários por Curso',
            'subtitle' => 'Distribuição detalhada das aulas agendadas por curso e turma',
            'kpis' => [
                ['label' => 'Total de Aulas', 'value' => $schedules->count()],
                ['label' => 'Cursos Abrangidos', 'value' => $schedules->pluck('course_id')->filter()->unique()->count()],
                ['label' => 'Turmas', 'value' => $schedules->pluck('academic_class_id')->filter()->unique()->count()],
                ['label' => 'Docentes Envolvidos', 'value' => $schedules->pluck('teacher_id')->filter()->unique()->count()],
            ],
            'chart_data' => $byCourse,
            'columns' => [
                ['key' => 'course', 'label' => 'Curso'],
                ['key' => 'class_code', 'label' => 'Turma'],
                ['key' => 'regime', 'label' => 'Regime'],
                ['key' => 'day', 'label' => 'Dia'],
                ['key' => 'time', 'label' => 'Horário'],
                ['key' => 'subject', 'label' => 'Disciplina'],
                ['key' => 'teacher', 'label' => 'Docente'],
                ['key' => 'room', 'label' => 'Sala'],
                ['key' => 'status', 'label' => 'Estado'],
            ],
            'rows' => $rows,
        ];
    }

    private function reportSchedulesByClass($schedules): array
    {
        $rows = $schedules->groupBy('academic_class_id')->map(function ($grp) {
            $first = $grp->first();

            return [
                'class_code' => $first['class_code'] ?? '-',
                'course_name' => $first['course_name'] ?? '-',
                'year' => ($first['class_year'] ?? '-') . 'º Ano',
                'regime' => ($first['regime'] ?? '') === Regime::POS_LABORAL->value ? 'Pós-laboral' : 'Laboral',
                'subjects_count' => $grp->pluck('subject_id')->filter()->unique()->count(),
                'teachers_count' => $grp->pluck('teacher_id')->filter()->unique()->count(),
                'lessons_count' => $grp->count(),
                'status' => ! empty($first['is_published']) ? 'Publicado' : 'Rascunho',
            ];
        })->sortBy('class_code')->values()->all();

        return [
            'title' => 'Horários por Turma',
            'subtitle' => 'Resumo semanal de blocos lectivos, disciplinas e docentes por turma',
            'kpis' => [
                ['label' => 'Turmas com Horário', 'value' => count($rows)],
                ['label' => 'Aulas Agendadas', 'value' => $schedules->count()],
                ['label' => 'Média Aulas/Turma', 'value' => count($rows) > 0 ? round($schedules->count() / count($rows), 1) : 0],
                ['label' => 'Disciplinas Distintas', 'value' => $schedules->pluck('subject_id')->filter()->unique()->count()],
            ],
            'chart_data' => collect($rows)->map(fn ($r) => ['label' => $r['class_code'], 'value' => $r['lessons_count']])->take(12)->values()->all(),
            'columns' => [
                ['key' => 'class_code', 'label' => 'Turma'],
                ['key' => 'course_name', 'label' => 'Curso'],
                ['key' => 'year', 'label' => 'Ano'],
                ['key' => 'regime', 'label' => 'Regime'],
                ['key' => 'subjects_count', 'label' => 'Disciplinas'],
                ['key' => 'teachers_count', 'label' => 'Docentes'],
                ['key' => 'lessons_count', 'label' => 'Aulas/Semana'],
                ['key' => 'status', 'label' => 'Estado'],
            ],
            'rows' => $rows,
        ];
    }

    private function reportSchedulesByTeacher($schedules): array
    {
        $rows = $schedules->map(fn ($s) => [
            'teacher_name' => $s['teacher_name'] ?? '-',
            'day' => ConflictDetectorService::DAY_LABELS[(int) ($s['day_of_week'] ?? 0)] ?? '-',
            'time' => trim(($s['start_time'] ?? '') . ' - ' . ($s['end_time'] ?? '')),
            'subject' => $s['subject_name'] ?? '-',
            'class_code' => $s['class_code'] ?? '-',
            'course_code' => $s['course_code'] ?? '-',
            'room' => $s['room_code'] ?? '-',
            'regime' => ($s['regime'] ?? '') === Regime::POS_LABORAL->value ? 'Pós-laboral' : 'Laboral',
        ])->sortBy([['teacher_name', 'asc'], ['day', 'asc']])->values()->all();

        $chart = $schedules->groupBy('teacher_name')->map(fn ($grp, $name) => [
            'label' => mb_strimwidth((string) $name, 0, 22, '…'),
            'value' => $grp->count(),
        ])->sortByDesc('value')->take(12)->values()->all();

        return [
            'title' => 'Horários por Docente',
            'subtitle' => 'Alocação semanal de turmas, disciplinas e salas por docente',
            'kpis' => [
                ['label' => 'Docentes Activos no Horário', 'value' => $schedules->pluck('teacher_id')->filter()->unique()->count()],
                ['label' => 'Aulas Agendadas', 'value' => $schedules->count()],
                ['label' => 'Turmas Atendidas', 'value' => $schedules->pluck('academic_class_id')->filter()->unique()->count()],
                ['label' => 'Salas Utilizadas', 'value' => $schedules->pluck('room_id')->filter()->unique()->count()],
            ],
            'chart_data' => $chart,
            'columns' => [
                ['key' => 'teacher_name', 'label' => 'Docente'],
                ['key' => 'day', 'label' => 'Dia'],
                ['key' => 'time', 'label' => 'Horário'],
                ['key' => 'subject', 'label' => 'Disciplina'],
                ['key' => 'class_code', 'label' => 'Turma'],
                ['key' => 'course_code', 'label' => 'Curso'],
                ['key' => 'room', 'label' => 'Sala'],
                ['key' => 'regime', 'label' => 'Regime'],
            ],
            'rows' => $rows,
        ];
    }

    private function reportRoomOccupancy($schedules): array
    {
        $totalPeriodSlots = max(1, Period::query()->count());
        $rooms = Room::query()->orderBy('code')->get();
        $grouped = $schedules->groupBy('room_id');

        $rows = $rooms->map(function (Room $room) use ($grouped, $totalPeriodSlots) {
            $items = $grouped->get($room->id, collect());
            $occupied = $items->count();
            $rate = round(($occupied / $totalPeriodSlots) * 100, 1);

            return [
                'room_code' => $room->code,
                'room_name' => $room->name,
                'type' => ucfirst((string) ($room->type?->value ?? $room->type)),
                'capacity' => $room->capacity,
                'occupied_slots' => $occupied,
                'available_slots' => max(0, $totalPeriodSlots - $occupied),
                'occupancy_rate' => $rate . '%',
                'occupancy_numeric' => $rate,
            ];
        })->values();

        return [
            'title' => 'Ocupação das Salas',
            'subtitle' => 'Taxa semanal de utilização de salas, laboratórios e anfiteatros',
            'kpis' => [
                ['label' => 'Total de Salas', 'value' => $rooms->count()],
                ['label' => 'Salas em Uso', 'value' => $rows->where('occupied_slots', '>', 0)->count()],
                ['label' => 'Blocos Alocados', 'value' => $schedules->count()],
                ['label' => 'Taxa Média Ocupação', 'value' => ($rows->count() > 0 ? round($rows->avg('occupancy_numeric'), 1) : 0) . '%'],
            ],
            'chart_data' => $rows->map(fn ($r) => ['label' => $r['room_code'], 'value' => $r['occupied_slots']])->take(14)->values()->all(),
            'columns' => [
                ['key' => 'room_code', 'label' => 'Código'],
                ['key' => 'room_name', 'label' => 'Sala'],
                ['key' => 'type', 'label' => 'Tipo'],
                ['key' => 'capacity', 'label' => 'Lotação'],
                ['key' => 'occupied_slots', 'label' => 'Blocos Ocupados'],
                ['key' => 'available_slots', 'label' => 'Blocos Livres'],
                ['key' => 'occupancy_rate', 'label' => 'Taxa Ocupação'],
            ],
            'rows' => $rows->map(function ($r) {
                unset($r['occupancy_numeric']);
                return $r;
            })->all(),
        ];
    }

    private function reportWeeklyDistribution($schedules): array
    {
        $rows = collect(ConflictDetectorService::DAY_LABELS)->map(function (string $label, int $day) use ($schedules) {
            $dayItems = $schedules->where('day_of_week', $day);
            $laboral = $dayItems->where('regime', Regime::LABORAL->value)->count();
            $pos = $dayItems->where('regime', Regime::POS_LABORAL->value)->count();

            return [
                'day' => $label,
                'laboral' => $laboral,
                'pos_laboral' => $pos,
                'total' => $dayItems->count(),
                'share' => $schedules->count() > 0 ? round(($dayItems->count() / $schedules->count()) * 100, 1) . '%' : '0%',
            ];
        })->values()->all();

        return [
            'title' => 'Distribuição Semanal das Aulas',
            'subtitle' => 'Concentração de blocos lectivos ao longo dos dias da semana por regime',
            'kpis' => [
                ['label' => 'Aulas Semanais', 'value' => $schedules->count()],
                ['label' => 'Dias Activos', 'value' => collect($rows)->where('total', '>', 0)->count()],
                ['label' => 'Dia Mais Carregado', 'value' => collect($rows)->sortByDesc('total')->first()['day'] ?? '-'],
                ['label' => 'Dia Mais Leve', 'value' => collect($rows)->sortBy('total')->first()['day'] ?? '-'],
            ],
            'chart_data' => collect($rows)->map(fn ($r) => ['label' => $r['day'], 'value' => $r['laboral'], 'secondary' => $r['pos_laboral']])->values()->all(),
            'columns' => [
                ['key' => 'day', 'label' => 'Dia da Semana'],
                ['key' => 'laboral', 'label' => 'Laboral'],
                ['key' => 'pos_laboral', 'label' => 'Pós-laboral'],
                ['key' => 'total', 'label' => 'Total de Aulas'],
                ['key' => 'share', 'label' => 'Peso Semanal'],
            ],
            'rows' => $rows,
        ];
    }

    private function reportLessonsByRegime($schedules): array
    {
        $rows = $schedules->groupBy('course_code')->map(function ($grp, $code) {
            $first = $grp->first();
            $lab = $grp->where('regime', Regime::LABORAL->value)->count();
            $pos = $grp->where('regime', Regime::POS_LABORAL->value)->count();

            return [
                'course_code' => $code ?: '-',
                'course_name' => $first['course_name'] ?? '-',
                'laboral_lessons' => $lab,
                'pos_laboral_lessons' => $pos,
                'total_lessons' => $grp->count(),
                'classes_count' => $grp->pluck('academic_class_id')->filter()->unique()->count(),
            ];
        })->values()->all();

        $totalLab = $schedules->where('regime', Regime::LABORAL->value)->count();
        $totalPos = $schedules->where('regime', Regime::POS_LABORAL->value)->count();

        return [
            'title' => 'Aulas por Regime',
            'subtitle' => 'Comparativo entre turnos Laboral e Pós-laboral por curso',
            'kpis' => [
                ['label' => 'Aulas Laboral', 'value' => $totalLab],
                ['label' => 'Aulas Pós-laboral', 'value' => $totalPos],
                ['label' => 'Total Geral', 'value' => $schedules->count()],
                ['label' => 'Percentagem Pós-laboral', 'value' => $schedules->count() > 0 ? round(($totalPos / $schedules->count()) * 100, 1) . '%' : '0%'],
            ],
            'chart_data' => [
                ['label' => 'Laboral', 'value' => $totalLab],
                ['label' => 'Pós-laboral', 'value' => $totalPos],
            ],
            'columns' => [
                ['key' => 'course_code', 'label' => 'Código'],
                ['key' => 'course_name', 'label' => 'Curso'],
                ['key' => 'laboral_lessons', 'label' => 'Laboral'],
                ['key' => 'pos_laboral_lessons', 'label' => 'Pós-laboral'],
                ['key' => 'classes_count', 'label' => 'Turmas'],
                ['key' => 'total_lessons', 'label' => 'Total Aulas'],
            ],
            'rows' => $rows,
        ];
    }

    private function reportPublicationStats(User $actor, int $semesterId, ?int $courseId): array
    {
        $coursesQuery = Course::query()->with('department:id,name')->where('is_active', true)->orderBy('name');
        if ($courseId) {
            $coursesQuery->where('id', $courseId);
        } elseif ($actor->role === UserRole::CHEFE) {
            $coursesQuery->where('department_id', $actor->department_id ?: -1);
        } elseif ($actor->role === UserRole::SECRETARIA && $semesterId > 0) {
            $publishedIds = SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id')
                ->all();
            $coursesQuery->whereIn('id', $publishedIds ?: [-1]);
        }

        $courses = $coursesQuery->get();
        $publications = $semesterId > 0
            ? SchedulePublication::query()
                ->with(['submitter:id,name', 'approver:id,name', 'publisher:id,name'])
                ->where('semester_id', $semesterId)
                ->get()
                ->keyBy('course_id')
            : collect();

        $rows = $courses->map(function (Course $c) use ($publications) {
            /** @var SchedulePublication|null $pub */
            $pub = $publications->get($c->id);
            $status = $pub?->status ?? PublicationStatus::DRAFT;

            return [
                'course' => $c->code . ' · ' . $c->name,
                'department' => $c->department?->name ?? '-',
                'status' => $status->label(),
                'status_code' => $status->value,
                'version' => ($pub?->current_version_number ?? 0) > 0 ? 'v' . $pub->current_version_number : 'Sem versão',
                'quality_score' => $pub?->quality_score !== null ? number_format((float) $pub->quality_score, 1) . '%' : '-',
                'submitted_by' => $pub?->submitter?->name ?? '-',
                'published_by' => $pub?->publisher?->name ?? '-',
                'published_at' => $pub?->published_at?->format('d/m/Y H:i') ?? '-',
            ];
        })->values();

        $byStatus = $rows->groupBy('status')->map(fn ($grp, $label) => [
            'label' => $label,
            'value' => $grp->count(),
        ])->values()->all();

        return [
            'title' => 'Estatísticas de Publicação',
            'subtitle' => 'Situação do ciclo de aprovação e publicação institucional por curso',
            'kpis' => [
                ['label' => 'Cursos Avaliados', 'value' => $rows->count()],
                ['label' => 'Publicados', 'value' => $rows->where('status_code', PublicationStatus::PUBLISHED->value)->count()],
                ['label' => 'Em Validação / Aprovados', 'value' => $rows->whereIn('status_code', [PublicationStatus::IN_VALIDATION->value, PublicationStatus::APPROVED->value])->count()],
                ['label' => 'Em Rascunho', 'value' => $rows->where('status_code', PublicationStatus::DRAFT->value)->count()],
            ],
            'chart_data' => $byStatus,
            'columns' => [
                ['key' => 'course', 'label' => 'Curso'],
                ['key' => 'department', 'label' => 'Departamento'],
                ['key' => 'status', 'label' => 'Estado'],
                ['key' => 'version', 'label' => 'Versão'],
                ['key' => 'quality_score', 'label' => 'Qualidade'],
                ['key' => 'submitted_by', 'label' => 'Submetido por'],
                ['key' => 'published_by', 'label' => 'Publicado por'],
                ['key' => 'published_at', 'label' => 'Data Publicação'],
            ],
            'rows' => $rows->map(function ($r) {
                unset($r['status_code']);
                return $r;
            })->all(),
        ];
    }

    private function reportChangeHistory(User $actor, int $semesterId, ?int $courseId): array
    {
        $versionsQuery = ScheduleVersion::query()
            ->with(['course:id,code,name,department_id', 'creator:id,name'])
            ->when($semesterId > 0, fn ($q) => $q->where('semester_id', $semesterId))
            ->when($courseId, fn ($q) => $q->where('course_id', $courseId))
            ->when($actor->role === UserRole::CHEFE, function ($q) use ($actor) {
                $q->whereHas('course', fn ($cq) => $cq->where('department_id', $actor->department_id ?: -1));
            })
            ->when($actor->role === UserRole::SECRETARIA, function ($q) {
                $q->where('status', PublicationStatus::PUBLISHED);
            })
            ->orderByDesc('created_at')
            ->limit(100);

        $versions = $versionsQuery->get();

        $rows = $versions->map(fn (ScheduleVersion $v) => [
            'created_at' => $v->created_at?->format('d/m/Y H:i') ?? '-',
            'course' => $v->course ? ($v->course->code . ' · ' . $v->course->name) : '-',
            'version' => 'v' . $v->version_number,
            'status' => $v->status instanceof PublicationStatus ? $v->status->label() : (string) $v->status,
            'action_type' => $v->action_type ?? '-',
            'lessons' => is_array($v->snapshot_payload) ? count($v->snapshot_payload) : 0,
            'actor' => $v->creator?->name ?? 'Sistema',
            'summary' => $v->change_summary,
        ])->values()->all();

        $auditCount = in_array($actor->role, [UserRole::ADMIN, UserRole::DIRECCAO], true)
            ? AuditLog::query()
                ->where(function ($q) {
                    $q->where('action', 'like', 'publication.%')
                        ->orWhere('action', 'like', 'schedule.%');
                })
                ->count()
            : $versions->count();

        return [
            'title' => 'Histórico de Alterações e Versões',
            'subtitle' => 'Rastreabilidade cronológica das versões guardadas, aprovações e restaurações',
            'kpis' => [
                ['label' => 'Versões Registadas', 'value' => $versions->count()],
                ['label' => 'Publicações Oficiais', 'value' => $versions->where('action_type', 'published')->count()],
                ['label' => 'Restaurações', 'value' => $versions->where('action_type', 'restored')->count()],
                ['label' => 'Eventos de Auditoria', 'value' => $auditCount],
            ],
            'chart_data' => $versions->groupBy('action_type')->map(fn ($grp, $act) => [
                'label' => (string) ($act ?: 'outro'),
                'value' => $grp->count(),
            ])->values()->all(),
            'columns' => [
                ['key' => 'created_at', 'label' => 'Data / Hora'],
                ['key' => 'course', 'label' => 'Curso'],
                ['key' => 'version', 'label' => 'Versão'],
                ['key' => 'status', 'label' => 'Estado'],
                ['key' => 'lessons', 'label' => 'Aulas'],
                ['key' => 'actor', 'label' => 'Responsável'],
                ['key' => 'summary', 'label' => 'Descrição / Motivo'],
            ],
            'rows' => $rows,
        ];
    }

    private function reportConflictsAndQuality(User $actor, int $semesterId, ?int $courseId): array
    {
        $departmentId = $actor->role === UserRole::CHEFE ? (int) $actor->department_id : null;
        $publishedIdsForSecretaria = ($actor->role === UserRole::SECRETARIA && $semesterId > 0)
            ? SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id')
                ->map(fn ($id) => (int) $id)
                ->all()
            : null;

        if ($actor->role === UserRole::DIRECCAO) {
            $conflicts = $semesterId > 0 ? $this->conflicts->detectForSemester($semesterId, $courseId) : [];
        } elseif ($actor->role === UserRole::SECRETARIA) {
            $allConflicts = $semesterId > 0 ? $this->conflicts->detectForSemester($semesterId, $courseId) : [];
            $conflicts = array_values(array_filter(
                $allConflicts,
                fn (array $c) => in_array((int) ($c['course_id'] ?? 0), $publishedIdsForSecretaria ?? [], true)
            ));
        } else {
            $conflicts = $semesterId > 0 ? $this->conflicts->detectForSemester($semesterId, $courseId, $departmentId) : [];
        }

        $coursesQuery = Course::query()->where('is_active', true)->orderBy('name');
        if ($courseId) {
            $coursesQuery->where('id', $courseId);
        } elseif ($departmentId) {
            $coursesQuery->where('department_id', $departmentId);
        }
        if ($publishedIdsForSecretaria !== null) {
            $coursesQuery->whereIn('id', $publishedIdsForSecretaria ?: [-1]);
        }
        $courses = $coursesQuery->get();

        $conflictsByCourse = collect($conflicts)->groupBy('course_id');

        $rows = $courses->map(function (Course $c) use ($semesterId, $conflictsByCourse) {
            $assignments = $semesterId > 0
                ? Assignment::query()
                    ->withCount('schedules')
                    ->where('semester_id', $semesterId)
                    ->whereHas('academicClass', fn ($q) => $q->where('course_id', $c->id))
                    ->get()
                : collect();

            $required = (int) $assignments->sum('weekly_lessons');
            $scheduled = (int) $assignments->sum('schedules_count');
            $missingTeacher = $assignments->whereNull('teacher_id')->count();
            $cCount = $conflictsByCourse->get($c->id, collect())->count();
            $coverage = $required > 0 ? round(($scheduled / $required) * 100, 1) : 0.0;
            $quality = $required > 0 ? max(0.0, round($coverage - min(60, $cCount * 15 + $missingTeacher * 10), 1)) : 0.0;

            return [
                'course' => $c->code . ' · ' . $c->name,
                'required_lessons' => $required,
                'scheduled_lessons' => $scheduled,
                'missing_teachers' => $missingTeacher,
                'conflicts_count' => $cCount,
                'coverage' => $coverage . '%',
                'quality_score' => $quality . '%',
                'quality_numeric' => $quality,
            ];
        })->values();

        return [
            'title' => 'Indicadores de Conflitos e Qualidade',
            'subtitle' => 'Avaliação de integridade, cobertura curricular e choques detectados por curso',
            'kpis' => [
                ['label' => 'Conflitos Activos', 'value' => count($conflicts)],
                ['label' => 'Cursos Analisados', 'value' => $rows->count()],
                ['label' => 'Docentes em Falta', 'value' => $rows->sum('missing_teachers')],
                ['label' => 'Qualidade Média', 'value' => ($rows->count() > 0 ? round($rows->avg('quality_numeric'), 1) : 0) . '%'],
            ],
            'chart_data' => $rows->map(fn ($r) => ['label' => explode(' · ', $r['course'])[0], 'value' => $r['quality_numeric']])->values()->all(),
            'columns' => [
                ['key' => 'course', 'label' => 'Curso'],
                ['key' => 'required_lessons', 'label' => 'Aulas Previstas'],
                ['key' => 'scheduled_lessons', 'label' => 'Aulas Alocadas'],
                ['key' => 'missing_teachers', 'label' => 'Sem Docente'],
                ['key' => 'conflicts_count', 'label' => 'Conflitos'],
                ['key' => 'coverage', 'label' => 'Cobertura'],
                ['key' => 'quality_score', 'label' => 'Qualidade'],
            ],
            'rows' => $rows->map(function ($r) {
                unset($r['quality_numeric']);
                return $r;
            })->all(),
        ];
    }

    private function reportTeacherWorkload(User $actor, int $semesterId, ?int $courseId, array $publishedCourseIds): array
    {
        $teachersQuery = Teacher::query()->with('department:id,name')->orderBy('name');
        if ($actor->role === UserRole::CHEFE) {
            $teachersQuery->where('department_id', $actor->department_id ?: -1);
        }

        $teachers = $teachersQuery->get();

        $assignments = $semesterId > 0
            ? Assignment::query()
                ->with(['academicClass:id,course_id'])
                ->withCount('schedules')
                ->where('semester_id', $semesterId)
                ->when($courseId, fn ($q) => $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $courseId)))
                ->when(
                    in_array($actor->role, [UserRole::SECRETARIA, UserRole::DIRECCAO], true),
                    fn ($q) => $q->whereHas('academicClass', fn ($cq) => $cq->whereIn('course_id', $publishedCourseIds ?: [-1]))
                )
                ->get()
                ->groupBy('teacher_id')
            : collect();

        $rows = $teachers->map(function (Teacher $t) use ($assignments) {
            $items = $assignments->get($t->id, collect());
            $planned = (int) $items->sum('weekly_lessons');
            $scheduled = (int) $items->sum('schedules_count');

            return [
                'teacher_code' => $t->code,
                'teacher_name' => $t->name,
                'department' => $t->department?->name ?? '-',
                'assignments_count' => $items->count(),
                'planned_lessons' => $planned,
                'scheduled_lessons' => $scheduled,
                'compliance' => $planned > 0 ? round(($scheduled / $planned) * 100, 1) . '%' : '0%',
            ];
        })->filter(fn ($r) => $r['assignments_count'] > 0 || $actor->role !== UserRole::DIRECTOR)->values();

        return [
            'title' => 'Carga Horária dos Docentes',
            'subtitle' => 'Comparação entre blocos atribuídos no plano curricular e blocos efectivamente agendados',
            'kpis' => [
                ['label' => 'Docentes Avaliados', 'value' => $rows->count()],
                ['label' => 'Blocos Previstos', 'value' => $rows->sum('planned_lessons')],
                ['label' => 'Blocos Agendados', 'value' => $rows->sum('scheduled_lessons')],
                ['label' => 'Média Blocos/Docente', 'value' => $rows->count() > 0 ? round($rows->sum('scheduled_lessons') / $rows->count(), 1) : 0],
            ],
            'chart_data' => $rows->sortByDesc('scheduled_lessons')->take(12)->map(fn ($r) => [
                'label' => mb_strimwidth($r['teacher_name'], 0, 20, '…'),
                'value' => $r['scheduled_lessons'],
                'secondary' => $r['planned_lessons'],
            ])->values()->all(),
            'columns' => [
                ['key' => 'teacher_code', 'label' => 'Código'],
                ['key' => 'teacher_name', 'label' => 'Docente'],
                ['key' => 'department', 'label' => 'Departamento'],
                ['key' => 'assignments_count', 'label' => 'Turmas/Disciplinas'],
                ['key' => 'planned_lessons', 'label' => 'Blocos Previstos'],
                ['key' => 'scheduled_lessons', 'label' => 'Blocos Agendados'],
                ['key' => 'compliance', 'label' => 'Cumprimento'],
            ],
            'rows' => $rows->all(),
        ];
    }

    private function scopeLabelFor(User $actor, ?int $courseId): string
    {
        if ($actor->role === UserRole::DIRECTOR || $courseId) {
            $course = $courseId ? Course::query()->find($courseId) : null;
            return $course ? ('Curso: ' . $course->code . ' · ' . $course->name) : 'Âmbito de Curso';
        }
        if ($actor->role === UserRole::CHEFE) {
            return 'Âmbito Departamental';
        }
        if (in_array($actor->role, [UserRole::SECRETARIA, UserRole::DIRECCAO], true)) {
            return 'Horários Publicados e Indicadores Institucionais';
        }

        return 'Visão Global Institucional';
    }
}
