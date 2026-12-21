<?php

namespace App\Services;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\UserRole;
use App\Jobs\GenerateScheduleJob;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\ScheduleGenerationRun;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ScheduleExecutionService
{
    public function __construct(
        private readonly ConflictDetectorService $conflicts,
        private readonly TimetableGeneratorService $generator,
        private readonly AuditService $audit
    ) {
    }

    /**
     * Inicia uma execução do motor (síncrona em preview, ou via fila / síncrona configurada).
     */
    public function startRun(
        User $actor,
        int $semesterId,
        ?int $courseId,
        ?string $regime,
        string $mode,
        bool $previewOnly,
        bool $replaceExisting,
        bool $async = false,
        ?Request $request = null
    ): ScheduleGenerationRun {
        if ($mode === 'regenerate' && ! $replaceExisting) {
            throw ValidationException::withMessages([
                'replace_existing' => 'Para regenerar e substituir horários existentes é necessário confirmar explicitamente replace_existing=true.',
            ]);
        }

        if (! $previewOnly) {
            $this->ensureScopeEditable($semesterId, $courseId);
        }

        $run = ScheduleGenerationRun::create([
            'semester_id' => $semesterId,
            'course_id' => $courseId,
            'user_id' => $actor->id,
            'regime' => $regime,
            'mode' => $mode,
            'preview_only' => $previewOnly,
            'status' => 'queued',
        ]);

        if ($async && ! $previewOnly) {
            GenerateScheduleJob::dispatch($run->id, $replaceExisting);
            $this->audit->record(
                action: 'schedule.generation_queued',
                auditableType: ScheduleGenerationRun::class,
                auditableId: $run->id,
                newValues: [
                    'semester_id' => $semesterId,
                    'course_id' => $courseId,
                    'regime' => $regime,
                    'mode' => $mode,
                ],
                actor: $actor,
                request: $request
            );

            return $run->fresh(['semester:id,name', 'course:id,code,name']);
        }

        $this->executeRun($run, $replaceExisting, $actor, $request);

        return $run->fresh(['semester:id,name', 'course:id,code,name']);
    }

    public function executeRun(
        ScheduleGenerationRun $run,
        bool $replaceExisting = false,
        ?User $actor = null,
        ?Request $request = null
    ): ScheduleGenerationRun {
        $run->update([
            'status' => 'processing',
            'started_at' => now(),
            'error_message' => null,
        ]);

        try {
            $result = $this->generator->generate(
                semesterId: (int) $run->semester_id,
                courseId: $run->course_id ? (int) $run->course_id : null,
                regime: $run->regime,
                mode: $run->mode
            );

            $run->update([
                'status' => $result['status'],
                'total_lessons' => $result['total_lessons'],
                'placed_lessons' => $result['placed_lessons'],
                'unplaced_lessons' => $result['unplaced_lessons'],
                'quality_score' => $result['quality_score'],
                'quality_metrics' => $result['quality_metrics'],
                'diagnostics' => $result['diagnostics'],
                'proposed_schedules' => $result['proposed_schedules'],
                'finished_at' => now(),
            ]);

            if (! $run->preview_only) {
                $this->applyRun($run, $replaceExisting, $actor ?? $run->user, $request);
            } else {
                $this->audit->record(
                    action: 'schedule.preview_generated',
                    auditableType: ScheduleGenerationRun::class,
                    auditableId: $run->id,
                    newValues: [
                        'semester_id' => $run->semester_id,
                        'course_id' => $run->course_id,
                        'mode' => $run->mode,
                        'status' => $result['status'],
                        'placed_lessons' => $result['placed_lessons'],
                        'unplaced_lessons' => $result['unplaced_lessons'],
                        'quality_score' => $result['quality_score'],
                    ],
                    actor: $actor ?? $run->user,
                    request: $request
                );
            }
        } catch (\Throwable $e) {
            $run->update([
                'status' => 'failed',
                'error_message' => $e->getMessage(),
                'finished_at' => now(),
            ]);

            throw $e;
        }

        return $run->fresh();
    }

    /**
     * Aplica na base de dados as aulas propostas de uma execução validada,
     * preservando horários existentes excepto se mode=regenerate + replace_existing=true.
     */
    public function applyRun(
        ScheduleGenerationRun $run,
        bool $replaceExisting = false,
        ?User $actor = null,
        ?Request $request = null
    ): ScheduleGenerationRun {
        if ($run->applied_at !== null) {
            throw ValidationException::withMessages([
                'run' => 'Esta execução já foi aplicada anteriormente à base de dados.',
            ]);
        }

        if ($run->mode === 'regenerate' && ! $replaceExisting) {
            throw ValidationException::withMessages([
                'replace_existing' => 'Confirme replace_existing=true para substituir os horários existentes no modo de regeneração.',
            ]);
        }

        $this->ensureScopeEditable((int) $run->semester_id, $run->course_id ? (int) $run->course_id : null);

        $proposed = $run->proposed_schedules ?? [];

        DB::transaction(function () use ($run, $replaceExisting, $proposed) {
            if ($run->mode === 'regenerate' && $replaceExisting) {
                $deleteQuery = Schedule::query()
                    ->where('semester_id', $run->semester_id)
                    ->when($run->course_id !== null, function ($q) use ($run) {
                        $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $run->course_id));
                    })
                    ->when($run->regime !== null, function ($q) use ($run) {
                        $q->whereHas('academicClass', fn ($cq) => $cq->where('regime', $run->regime));
                    });

                $deleteQuery->delete();
            }

            $assignmentIds = collect($proposed)->pluck('assignment_id')->filter()->unique()->values()->all();
            $periodIds = collect($proposed)->pluck('period_id')->filter()->unique()->values()->all();
            $roomIds = collect($proposed)->pluck('room_id')->filter()->unique()->values()->all();

            $assignmentsMap = Assignment::query()
                ->with(['academicClass', 'subject', 'teacher'])
                ->whereIn('id', $assignmentIds ?: [-1])
                ->get()
                ->keyBy('id');
            $periodsMap = Period::query()->whereIn('id', $periodIds ?: [-1])->get()->keyBy('id');
            $roomsMap = Room::query()->whereIn('id', $roomIds ?: [-1])->get()->keyBy('id');

            foreach ($proposed as $item) {
                $assignment = $assignmentsMap->get((int) ($item['assignment_id'] ?? 0));
                $period = $periodsMap->get((int) ($item['period_id'] ?? 0));
                $room = $roomsMap->get((int) ($item['room_id'] ?? 0));

                if (! $assignment || ! $period || ! $room) {
                    throw ValidationException::withMessages([
                        'run' => 'Um dos registos académicos da simulação já não existe. Execute nova geração.',
                    ]);
                }

                $conflicts = $this->conflicts->validateCandidate(
                    semesterId: (int) $run->semester_id,
                    assignment: $assignment,
                    period: $period,
                    room: $room,
                    teacherIdOverride: (int) $item['teacher_id']
                );

                if (count($conflicts) > 0) {
                    throw ValidationException::withMessages([
                        'run' => 'Não foi possível aplicar porque surgiram novos conflitos desde a simulação: ' . $conflicts[0]['message'],
                    ]);
                }

                Schedule::create([
                    'semester_id' => (int) $run->semester_id,
                    'assignment_id' => (int) $item['assignment_id'],
                    'academic_class_id' => (int) $item['academic_class_id'],
                    'teacher_id' => (int) $item['teacher_id'],
                    'room_id' => (int) $item['room_id'],
                    'period_id' => (int) $item['period_id'],
                ]);
            }

            $run->update([
                'preview_only' => false,
                'applied_at' => now(),
            ]);
        });

        $this->audit->record(
            action: 'schedule.generated',
            auditableType: ScheduleGenerationRun::class,
            auditableId: $run->id,
            newValues: [
                'semester_id' => $run->semester_id,
                'course_id' => $run->course_id,
                'regime' => $run->regime,
                'mode' => $run->mode,
                'placed_lessons' => count($proposed),
                'unplaced_lessons' => $run->unplaced_lessons,
                'quality_score' => $run->quality_score,
            ],
            actor: $actor,
            request: $request
        );

        return $run->fresh();
    }

    public function createManual(
        User $actor,
        int $semesterId,
        int $assignmentId,
        int $periodId,
        int $roomId,
        ?int $teacherId = null,
        ?Request $request = null
    ): array {
        $assignment = Assignment::query()
            ->with(['academicClass:id,code,course_id,year,regime,student_count', 'subject:id,code,name,department_id,required_room_type', 'teacher:id,code,name'])
            ->findOrFail($assignmentId);

        if ((int) $assignment->semester_id !== $semesterId) {
            throw ValidationException::withMessages([
                'assignment_id' => 'A atribuição seleccionada não pertence ao semestre indicado.',
            ]);
        }

        $this->ensureScopeEditable($semesterId, (int) ($assignment->academicClass?->course_id ?? 0));

        $period = Period::query()->findOrFail($periodId);
        $room = Room::query()->findOrFail($roomId);

        $conflicts = $this->conflicts->validateCandidate(
            semesterId: $semesterId,
            assignment: $assignment,
            period: $period,
            room: $room,
            teacherIdOverride: $teacherId
        );

        if (count($conflicts) > 0) {
            throw ValidationException::withMessages([
                'schedule' => $conflicts[0]['message'],
                'conflicts' => array_map(fn ($c) => $c['message'], $conflicts),
            ]);
        }

        $currentCount = Schedule::query()->where('assignment_id', $assignment->id)->count();
        if ($currentCount >= $assignment->weekly_lessons) {
            throw ValidationException::withMessages([
                'assignment_id' => sprintf(
                    'A atribuição de %s (%s) já atingiu a carga semanal configurada (%d bloco(s)).',
                    $assignment->subject?->name ?? 'disciplina',
                    $assignment->academicClass?->code ?? 'turma',
                    $assignment->weekly_lessons
                ),
            ]);
        }

        $effectiveTeacherId = $teacherId ?? (int) $assignment->teacher_id;

        $schedule = DB::transaction(fn () => Schedule::create([
            'semester_id' => $semesterId,
            'assignment_id' => $assignment->id,
            'academic_class_id' => $assignment->academic_class_id,
            'teacher_id' => $effectiveTeacherId,
            'room_id' => $room->id,
            'period_id' => $period->id,
        ]));

        $this->audit->record(
            action: 'schedule.created',
            auditableType: Schedule::class,
            auditableId: $schedule->id,
            newValues: $schedule->only(['semester_id', 'assignment_id', 'academic_class_id', 'teacher_id', 'room_id', 'period_id']),
            actor: $actor,
            request: $request
        );

        return $this->loadDetailedSchedule($schedule);
    }

    public function updateManual(
        User $actor,
        Schedule $schedule,
        int $periodId,
        int $roomId,
        ?int $teacherId = null,
        ?Request $request = null
    ): array {
        $schedule->loadMissing([
            'assignment.academicClass:id,code,course_id,year,regime,student_count',
            'assignment.subject:id,code,name,department_id,required_room_type',
            'assignment.teacher:id,code,name',
        ]);

        $this->ensureScopeEditable(
            (int) $schedule->semester_id,
            (int) ($schedule->assignment?->academicClass?->course_id ?? 0)
        );

        $assignment = $schedule->assignment;
        $period = Period::query()->findOrFail($periodId);
        $room = Room::query()->findOrFail($roomId);
        $effectiveTeacherId = $teacherId ?? (int) $schedule->teacher_id;

        $conflicts = $this->conflicts->validateCandidate(
            semesterId: (int) $schedule->semester_id,
            assignment: $assignment,
            period: $period,
            room: $room,
            teacherIdOverride: $effectiveTeacherId,
            ignoreScheduleId: $schedule->id
        );

        if (count($conflicts) > 0) {
            throw ValidationException::withMessages([
                'schedule' => $conflicts[0]['message'],
                'conflicts' => array_map(fn ($c) => $c['message'], $conflicts),
            ]);
        }

        $oldValues = $schedule->only(['period_id', 'room_id', 'teacher_id']);

        DB::transaction(function () use ($schedule, $period, $room, $effectiveTeacherId) {
            $schedule->update([
                'period_id' => $period->id,
                'room_id' => $room->id,
                'teacher_id' => $effectiveTeacherId,
            ]);
        });

        $this->audit->record(
            action: 'schedule.updated',
            auditableType: Schedule::class,
            auditableId: $schedule->id,
            oldValues: $oldValues,
            newValues: $schedule->only(['period_id', 'room_id', 'teacher_id']),
            actor: $actor,
            request: $request
        );

        return $this->loadDetailedSchedule($schedule);
    }

    public function deleteManual(User $actor, Schedule $schedule, ?Request $request = null): void
    {
        $schedule->loadMissing('academicClass:id,course_id');
        $this->ensureScopeEditable(
            (int) $schedule->semester_id,
            (int) ($schedule->academicClass?->course_id ?? 0)
        );

        $oldValues = $schedule->only(['id', 'semester_id', 'assignment_id', 'academic_class_id', 'teacher_id', 'room_id', 'period_id']);

        DB::transaction(fn () => $schedule->delete());

        $this->audit->record(
            action: 'schedule.deleted',
            auditableType: Schedule::class,
            auditableId: (int) $oldValues['id'],
            oldValues: $oldValues,
            actor: $actor,
            request: $request
        );
    }

    public function clearScope(
        User $actor,
        int $semesterId,
        ?int $courseId,
        ?string $regime,
        ?Request $request = null
    ): int {
        $this->ensureScopeEditable($semesterId, $courseId);
        $deletedCount = DB::transaction(function () use ($semesterId, $courseId, $regime) {
            return Schedule::query()
                ->where('semester_id', $semesterId)
                ->when($courseId !== null, function ($q) use ($courseId) {
                    $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $courseId));
                })
                ->when($regime !== null, function ($q) use ($regime) {
                    $q->whereHas('academicClass', fn ($cq) => $cq->where('regime', $regime));
                })
                ->delete();
        });

        $this->audit->record(
            action: 'schedule.cleared',
            auditableType: Schedule::class,
            auditableId: null,
            newValues: [
                'semester_id' => $semesterId,
                'course_id' => $courseId,
                'regime' => $regime,
                'deleted_count' => $deletedCount,
            ],
            actor: $actor,
            request: $request
        );

        return $deletedCount;
    }

    /**
     * Consulta de horários respeitando as regras estritas de visibilidade (grelha.php):
     * - Publicados: visíveis a todos os utilizadores autenticados (docente vê apenas os seus).
     * - Rascunhos: visíveis apenas a admin, director do próprio curso e chefe do próprio departamento.
     *
     * @return array<string, mixed>
     */
    public function queryVisibleSchedules(User $user, array $filters): array
    {
        $semesterId = ! empty($filters['semester_id'])
            ? (int) $filters['semester_id']
            : (int) (Semester::query()->where('is_active', true)->value('id')
                ?? Semester::query()->orderByDesc('id')->value('id')
                ?? 0);

        $publishedCourseIds = $semesterId > 0
            ? SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id')
                ->map(fn ($id) => (int) $id)
                ->all()
            : [];

        $query = Schedule::query()
            ->with([
                'semester:id,name,is_active',
                'period:id,day_of_week,start_time,end_time,regime',
                'academicClass:id,code,course_id,year,regime,student_count',
                'academicClass.course:id,code,name,department_id',
                'teacher:id,code,name,department_id',
                'room:id,code,name,capacity,type,is_available',
                'assignment:id,semester_id,academic_class_id,subject_id,teacher_id,weekly_lessons',
                'assignment.subject:id,code,name,department_id,required_room_type',
            ])
            ->when($semesterId > 0, fn (Builder $q) => $q->where('semester_id', $semesterId));

        $this->applyVisibilityScope($query, $user, $publishedCourseIds);

        if (! empty($filters['course_id'])) {
            $courseId = (int) $filters['course_id'];
            $query->whereHas('academicClass', fn ($q) => $q->where('course_id', $courseId));
        }

        if (! empty($filters['academic_class_id'])) {
            $classId = (int) $filters['academic_class_id'];
            $query->where('academic_class_id', $classId);
        }

        if (! empty($filters['teacher_id']) && $user->role !== UserRole::DOCENTE) {
            $teacherId = (int) $filters['teacher_id'];
            $query->where('teacher_id', $teacherId);
        }

        if (! empty($filters['room_id'])) {
            $roomId = (int) $filters['room_id'];
            $query->where('room_id', $roomId);
        }

        if (! empty($filters['regime'])) {
            $regime = (string) $filters['regime'];
            $query->whereHas('academicClass', fn ($q) => $q->where('regime', $regime));
        }

        if (isset($filters['day_of_week']) && $filters['day_of_week'] !== '' && $filters['day_of_week'] !== null) {
            $day = (int) $filters['day_of_week'];
            $query->whereHas('period', fn ($q) => $q->where('day_of_week', $day));
        }

        $schedules = $query->get();

        $formatted = $schedules
            ->map(fn (Schedule $s) => $this->serializeSchedule($s, $publishedCourseIds))
            ->sortBy([
                ['day_of_week', 'asc'],
                ['start_time', 'asc'],
                ['class_code', 'asc'],
            ])
            ->values();

        return [
            'semester_id' => $semesterId ?: null,
            'published_course_ids' => $publishedCourseIds,
            'items' => $formatted,
        ];
    }

    public function buildConsultationGrid(User $user, array $filters): array
    {
        $view = (string) ($filters['view'] ?? ($user->role === UserRole::DOCENTE ? 'teacher' : 'class'));
        if ($user->role === UserRole::DOCENTE) {
            $view = 'teacher';
        }

        $allowedViews = ['class', 'teacher', 'room', 'course', 'general'];
        if (! in_array($view, $allowedViews, true)) {
            $view = 'class';
        }

        $targetId = ! empty($filters['target_id']) ? (int) $filters['target_id'] : null;

        $mappedFilters = [
            'semester_id' => $filters['semester_id'] ?? null,
            'regime' => $filters['regime'] ?? null,
            'day_of_week' => $filters['day_of_week'] ?? null,
        ];

        if ($view === 'class' && $targetId) {
            $mappedFilters['academic_class_id'] = $targetId;
        } elseif ($view === 'teacher' && $targetId) {
            $mappedFilters['teacher_id'] = $targetId;
        } elseif ($view === 'room' && $targetId) {
            $mappedFilters['room_id'] = $targetId;
        } elseif ($view === 'course' && $targetId) {
            $mappedFilters['course_id'] = $targetId;
        } elseif (! empty($filters['course_id'])) {
            $mappedFilters['course_id'] = (int) $filters['course_id'];
        }

        $result = $this->queryVisibleSchedules($user, $mappedFilters);

        $periods = Period::query()
            ->when(! empty($filters['regime']), fn ($q) => $q->where('regime', $filters['regime']))
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get()
            ->map(fn (Period $p) => [
                'id' => $p->id,
                'day_of_week' => $p->day_of_week,
                'start_time' => $this->conflicts->formatTime($p->start_time),
                'end_time' => $this->conflicts->formatTime($p->end_time),
                'regime' => $p->regime instanceof Regime ? $p->regime->value : (string) $p->regime,
            ])
            ->values();

        return [
            'semester_id' => $result['semester_id'],
            'view' => $view,
            'target_id' => $user->role === UserRole::DOCENTE ? $user->teacher_id : $targetId,
            'published_course_ids' => $result['published_course_ids'],
            'periods' => $periods,
            'schedules' => $result['items'],
        ];
    }

    public function serializeSchedule(Schedule $schedule, array $publishedCourseIds = []): array
    {
        $period = $schedule->period;
        $academicClass = $schedule->academicClass;
        $course = $academicClass?->course;
        $subject = $schedule->assignment?->subject;
        $teacher = $schedule->teacher;
        $room = $schedule->room;

        $courseId = (int) ($academicClass?->course_id ?? 0);

        return [
            'id' => $schedule->id,
            'semester_id' => $schedule->semester_id,
            'assignment_id' => $schedule->assignment_id,
            'academic_class_id' => $schedule->academic_class_id,
            'teacher_id' => $schedule->teacher_id,
            'room_id' => $schedule->room_id,
            'period_id' => $schedule->period_id,
            'course_id' => $courseId ?: null,
            'course_code' => $course?->code,
            'course_name' => $course?->name,
            'subject_id' => $subject?->id,
            'subject_code' => $subject?->code,
            'subject_name' => $subject?->name ?? '-',
            'required_room_type' => $subject?->required_room_type?->value ?? $subject?->required_room_type,
            'teacher_name' => $teacher?->name ?? '-',
            'teacher_code' => $teacher?->code,
            'class_code' => $academicClass?->code ?? '-',
            'class_year' => $academicClass?->year,
            'student_count' => $academicClass?->student_count,
            'room_code' => $room?->code ?? '-',
            'room_name' => $room?->name,
            'room_capacity' => $room?->capacity,
            'room_type' => $room?->type?->value ?? $room?->type,
            'day_of_week' => $period?->day_of_week,
            'start_time' => $period ? $this->conflicts->formatTime($period->start_time) : null,
            'end_time' => $period ? $this->conflicts->formatTime($period->end_time) : null,
            'regime' => $period?->regime?->value ?? $period?->regime,
            'is_published' => in_array($courseId, $publishedCourseIds, true),
            'updated_at' => $schedule->updated_at?->toISOString(),
        ];
    }

    public function loadDetailedSchedule(Schedule $schedule): array
    {
        $schedule->load([
            'semester:id,name,is_active',
            'period:id,day_of_week,start_time,end_time,regime',
            'academicClass:id,code,course_id,year,regime,student_count',
            'academicClass.course:id,code,name,department_id',
            'teacher:id,code,name,department_id',
            'room:id,code,name,capacity,type,is_available',
            'assignment:id,semester_id,academic_class_id,subject_id,teacher_id,weekly_lessons',
            'assignment.subject:id,code,name,department_id,required_room_type',
        ]);

        $isPublished = SchedulePublication::query()
            ->where('semester_id', $schedule->semester_id)
            ->where('course_id', $schedule->academicClass?->course_id)
            ->where('status', PublicationStatus::PUBLISHED->value)
            ->exists();

        return $this->serializeSchedule(
            $schedule,
            $isPublished && $schedule->academicClass?->course_id
                ? [(int) $schedule->academicClass->course_id]
                : []
        );
    }

    private function applyVisibilityScope(Builder $query, User $user, array $publishedCourseIds): void
    {
        if ($user->role === UserRole::ADMIN) {
            return;
        }

        if ($user->role === UserRole::DOCENTE) {
            if (! $user->teacher_id || empty($publishedCourseIds)) {
                $query->whereRaw('1 = 0');
                return;
            }

            $query->where('teacher_id', $user->teacher_id)
                ->whereHas('academicClass', fn ($q) => $q->whereIn('course_id', $publishedCourseIds));
            return;
        }

        if ($user->role === UserRole::DIRECTOR) {
            $query->where(function ($q) use ($user, $publishedCourseIds) {
                $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $user->course_id));
                if (! empty($publishedCourseIds)) {
                    $q->orWhereHas('academicClass', fn ($cq) => $cq->whereIn('course_id', $publishedCourseIds));
                }
            });
            return;
        }

        if ($user->role === UserRole::CHEFE) {
            $query->where(function ($q) use ($user, $publishedCourseIds) {
                $q->whereHas('assignment.subject', fn ($sq) => $sq->where('department_id', $user->department_id))
                    ->orWhereHas('academicClass.course', fn ($cq) => $cq->where('department_id', $user->department_id));

                if (! empty($publishedCourseIds)) {
                    $q->orWhereHas('academicClass', fn ($cq) => $cq->whereIn('course_id', $publishedCourseIds));
                }
            });
            return;
        }

        // Secretaria e Direcção: consultam todos os horários publicados
        if (empty($publishedCourseIds)) {
            $query->whereRaw('1 = 0');
            return;
        }

        $query->whereHas('academicClass', fn ($q) => $q->whereIn('course_id', $publishedCourseIds));
    }

    /**
     * Impede alterações directas em horários que estão em validação, aprovados ou publicados.
     * Para modificar um horário publicado/aprovado é obrigatório criar uma nova versão (reabertura para rascunho).
     */
    public function ensureScopeEditable(int $semesterId, ?int $courseId = null): void
    {
        $lockedStatuses = [
            PublicationStatus::IN_VALIDATION->value,
            PublicationStatus::APPROVED->value,
            PublicationStatus::PUBLISHED->value,
        ];

        $lockedQuery = SchedulePublication::query()
            ->with('course:id,code,name')
            ->where('semester_id', $semesterId)
            ->whereIn('status', $lockedStatuses);

        if ($courseId !== null && $courseId > 0) {
            $locked = $lockedQuery->where('course_id', $courseId)->first();
            if ($locked) {
                $statusLabel = $locked->status instanceof PublicationStatus
                    ? $locked->status->label()
                    : (string) $locked->status;

                throw ValidationException::withMessages([
                    'publication' => sprintf(
                        'O horário do curso %s encontra-se no estado "%s" e está bloqueado contra edições directas. Para alterar, solicite correcção ou crie uma nova versão em rascunho no módulo de Publicação e Aprovação.',
                        $locked->course?->name ?? ('#' . $courseId),
                        $statusLabel
                    ),
                ]);
            }

            return;
        }

        $lockedCourses = $lockedQuery->get();
        if ($lockedCourses->isNotEmpty()) {
            $names = $lockedCourses
                ->map(fn ($p) => ($p->course?->code ?? '#' . $p->course_id) . ' (' . ($p->status instanceof PublicationStatus ? $p->status->label() : $p->status) . ')')
                ->implode(', ');

            throw ValidationException::withMessages([
                'publication' => sprintf(
                    'Existem cursos com horários bloqueados neste semestre (%s). Seleccione um curso específico em rascunho ou crie uma nova versão antes de alterar os horários.',
                    $names
                ),
            ]);
        }
    }
}
