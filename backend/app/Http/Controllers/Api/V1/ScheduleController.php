<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PublicationStatus;
use App\Enums\UserRole;
use App\Http\Requests\Schedule\ApplyScheduleRunRequest;
use App\Http\Requests\Schedule\ClearScheduleRequest;
use App\Http\Requests\Schedule\GenerateScheduleRequest;
use App\Http\Requests\Schedule\StoreScheduleRequest;
use App\Http\Requests\Schedule\UpdateScheduleRequest;
use App\Http\Requests\Schedule\ValidateScheduleRequest;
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
use App\Services\ConflictDetectorService;
use App\Services\ExportService;
use App\Services\ScheduleExecutionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class ScheduleController extends BaseApiController
{
    public function __construct(
        private readonly ScheduleExecutionService $execution,
        private readonly ConflictDetectorService $conflicts,
        private readonly ExportService $exporter
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Schedule::class);

        $result = $this->execution->queryVisibleSchedules($request->user(), $request->only([
            'semester_id',
            'course_id',
            'academic_class_id',
            'teacher_id',
            'room_id',
            'regime',
            'day_of_week',
        ]));

        return response()->json([
            'data' => $result['items'],
            'meta' => [
                'semester_id' => $result['semester_id'],
                'published_course_ids' => $result['published_course_ids'],
                'total' => $result['items']->count(),
            ],
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Schedule::class);
        $user = $request->user();

        $semesters = Semester::query()
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get(['id', 'name', 'academic_year', 'is_active']);

        $semesterId = $request->integer('semester_id')
            ?: (int) ($semesters->firstWhere('is_active', true)?->id ?? $semesters->first()?->id ?? 0);

        $publishedCourseIds = $semesterId > 0
            ? SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id')
                ->all()
            : [];

        $coursesQuery = Course::query()
            ->with('department:id,name')
            ->orderBy('name');

        if ($user->role === UserRole::DIRECTOR) {
            $coursesQuery->where(function ($q) use ($user, $publishedCourseIds) {
                $q->where('id', $user->course_id);
                if (! empty($publishedCourseIds)) {
                    $q->orWhereIn('id', $publishedCourseIds);
                }
            });
        } elseif ($user->role === UserRole::CHEFE) {
            $coursesQuery->where(function ($q) use ($user, $publishedCourseIds) {
                $q->where('department_id', $user->department_id);
                if (! empty($publishedCourseIds)) {
                    $q->orWhereIn('id', $publishedCourseIds);
                }
            });
        } elseif ($user->role === UserRole::DOCENTE) {
            $coursesQuery->whereIn('id', $publishedCourseIds ?: [-1]);
        } elseif (in_array($user->role, [UserRole::SECRETARIA, UserRole::DIRECCAO], true)) {
            if ($request->boolean('published_only')) {
                $coursesQuery->whereIn('id', $publishedCourseIds ?: [-1]);
            }
        }

        $courses = $coursesQuery->get(['id', 'code', 'name', 'department_id', 'duration_years', 'is_active']);

        $classesQuery = AcademicClass::query()
            ->with('course:id,code,name')
            ->orderBy('code');

        if ($user->role === UserRole::DIRECTOR) {
            $classesQuery->where(function ($q) use ($user, $publishedCourseIds) {
                $q->where('course_id', $user->course_id);
                if (! empty($publishedCourseIds)) {
                    $q->orWhereIn('course_id', $publishedCourseIds);
                }
            });
        } elseif ($user->role === UserRole::DOCENTE) {
            $classesQuery->whereRaw('1 = 0');
        }

        $classes = $classesQuery->get(['id', 'code', 'course_id', 'year', 'regime', 'student_count']);

        $teachersQuery = Teacher::query()
            ->with('department:id,name')
            ->orderBy('name');

        if ($user->role === UserRole::DOCENTE) {
            $teachersQuery->where('id', $user->teacher_id ?: -1);
        }

        $teachers = $teachersQuery->get(['id', 'code', 'name', 'department_id']);

        $rooms = Room::query()
            ->orderBy('code')
            ->get(['id', 'code', 'name', 'capacity', 'location', 'type', 'is_available']);

        $periods = Period::query()
            ->orderBy('regime')
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get()
            ->map(fn (Period $p) => [
                'id' => $p->id,
                'day_of_week' => $p->day_of_week,
                'start_time' => $this->conflicts->formatTime($p->start_time),
                'end_time' => $this->conflicts->formatTime($p->end_time),
                'regime' => $p->regime->value ?? $p->regime,
            ]);

        $assignments = [];
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECTOR) && $semesterId > 0) {
            $assignments = Assignment::query()
                ->with([
                    'academicClass:id,code,course_id,year,regime,student_count',
                    'subject:id,code,name,required_room_type',
                    'teacher:id,code,name',
                ])
                ->withCount('schedules')
                ->where('semester_id', $semesterId)
                ->when($user->role === UserRole::DIRECTOR, function ($q) use ($user) {
                    $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $user->course_id));
                })
                ->orderBy('academic_class_id')
                ->orderBy('id')
                ->get();
        }

        return response()->json([
            'data' => [
                'active_semester_id' => $semesterId ?: null,
                'published_course_ids' => $publishedCourseIds,
                'semesters' => $semesters,
                'courses' => $courses,
                'classes' => $classes,
                'teachers' => $teachers,
                'rooms' => $rooms,
                'periods' => $periods,
                'assignments' => $assignments,
            ],
        ]);
    }

    public function grid(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Schedule::class);

        $data = $this->execution->buildConsultationGrid($request->user(), $request->only([
            'semester_id',
            'view',
            'target_id',
            'course_id',
            'regime',
            'day_of_week',
        ]));

        return response()->json([
            'data' => $data,
        ]);
    }

    public function export(Request $request, string $format): Response|JsonResponse
    {
        $this->authorize('viewAny', Schedule::class);

        $filters = $request->only([
            'semester_id',
            'view',
            'target_id',
            'course_id',
            'regime',
            'day_of_week',
        ]);

        $grid = $this->execution->buildConsultationGrid($request->user(), $filters);
        $schedules = collect($grid['schedules'] ?? []);

        if ($schedules->isEmpty()) {
            return response()->json([
                'message' => 'Não existem aulas visíveis para exportar com os filtros seleccionados.',
            ], 404);
        }

        $semester = ! empty($grid['semester_id'])
            ? Semester::query()->find((int) $grid['semester_id'])
            : null;

        $course = ! empty($filters['course_id'])
            ? Course::query()->find((int) $filters['course_id'])
            : ($grid['view'] === 'course' && ! empty($grid['target_id']) ? Course::query()->find((int) $grid['target_id']) : null);

        $academicClass = $grid['view'] === 'class' && ! empty($grid['target_id'])
            ? AcademicClass::query()->with('course:id,code,name')->find((int) $grid['target_id'])
            : null;

        $teacher = $grid['view'] === 'teacher' && ! empty($grid['target_id'])
            ? Teacher::query()->find((int) $grid['target_id'])
            : null;

        $room = $grid['view'] === 'room' && ! empty($grid['target_id'])
            ? Room::query()->find((int) $grid['target_id'])
            : null;

        $effectiveCourse = $course ?? $academicClass?->course;
        $pub = $semester && $effectiveCourse
            ? SchedulePublication::query()
                ->where('semester_id', $semester->id)
                ->where('course_id', $effectiveCourse->id)
                ->first()
            : null;

        $versionLabel = $pub && $pub->current_version_number > 0
            ? sprintf('v%d (%s)', $pub->current_version_number, $pub->status->label())
            : ($schedules->every(fn ($s) => ! empty($s['is_published'])) ? 'Publicado' : 'Rascunho');

        $title = match ($grid['view']) {
            'teacher' => 'Horário do Docente' . ($teacher ? ' — ' . $teacher->name : ''),
            'room' => 'Ocupação da Sala' . ($room ? ' — ' . $room->code : ''),
            'class' => 'Horário da Turma' . ($academicClass ? ' — ' . $academicClass->code : ''),
            'course' => 'Horário do Curso' . ($effectiveCourse ? ' — ' . $effectiveCourse->name : ''),
            default => 'Horário Académico Geral',
        };

        return $this->exporter->exportSchedule(
            meta: [
                'title' => $title,
                'course_label' => $effectiveCourse ? ($effectiveCourse->code . ' · ' . $effectiveCourse->name) : 'Âmbito Seleccionado',
                'class_label' => $academicClass ? ($academicClass->code . ' (' . $academicClass->year . 'º Ano)') : ($teacher ? $teacher->name : ($room ? $room->code : 'Todas')),
                'regime_label' => ! empty($filters['regime']) ? (string) $filters['regime'] : 'Laboral / Pós-laboral',
                'semester_label' => $semester ? (($semester->academic_year ? $semester->academic_year . ' · ' : '') . $semester->name) : '-',
                'version_label' => $versionLabel,
                'show_class_in_cell' => ! $academicClass,
            ],
            schedules: $schedules,
            format: $format,
            filenameBase: 'horario_' . ($academicClass?->code ?? $effectiveCourse?->code ?? $grid['view'])
        );
    }

    public function conflicts(Request $request): JsonResponse
    {
        $this->authorize('viewConflicts', Schedule::class);
        $user = $request->user();

        $semesterId = $request->integer('semester_id')
            ?: (int) (Semester::query()->where('is_active', true)->value('id')
                ?? Semester::query()->orderByDesc('id')->value('id')
                ?? 0);

        if ($semesterId === 0) {
            return response()->json([
                'data' => [],
                'meta' => ['semester_id' => null, 'total' => 0],
            ]);
        }

        $courseId = $request->integer('course_id') ?: null;
        $departmentId = null;

        if ($user->role === UserRole::DIRECTOR) {
            if ($courseId !== null && $courseId !== (int) $user->course_id) {
                abort(403, 'Não tem permissão para consultar conflitos de outro curso.');
            }
            $courseId = (int) $user->course_id;
        } elseif ($user->role === UserRole::CHEFE) {
            $departmentId = (int) $user->department_id;
        }

        $items = $this->conflicts->detectForSemester($semesterId, $courseId, $departmentId);

        return response()->json([
            'data' => $items,
            'meta' => [
                'semester_id' => $semesterId,
                'course_id' => $courseId,
                'total' => count($items),
            ],
        ]);
    }

    public function generate(GenerateScheduleRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();
        $courseId = $this->resolveAndAuthorizeCourseScope($user, $validated['course_id'] ?? null);

        $mode = $validated['mode'] ?? 'missing_only';
        $previewOnly = (bool) ($validated['preview_only'] ?? false);
        $replaceExisting = (bool) ($validated['replace_existing'] ?? false);
        $async = (bool) ($validated['async'] ?? false);

        $run = $this->execution->startRun(
            actor: $user,
            semesterId: (int) $validated['semester_id'],
            courseId: $courseId,
            regime: $validated['regime'] ?? null,
            mode: $mode,
            previewOnly: $previewOnly,
            replaceExisting: $replaceExisting,
            async: $async,
            request: $request
        );

        $statusCode = $run->status === 'queued' ? 202 : 200;

        return response()->json([
            'data' => $run,
            'message' => $this->messageForRun($run),
        ], $statusCode);
    }

    public function preview(GenerateScheduleRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();
        $courseId = $this->resolveAndAuthorizeCourseScope($user, $validated['course_id'] ?? null);

        $mode = $validated['mode'] ?? 'missing_only';
        $replaceExisting = $mode === 'regenerate' ? true : (bool) ($validated['replace_existing'] ?? false);

        $run = $this->execution->startRun(
            actor: $user,
            semesterId: (int) $validated['semester_id'],
            courseId: $courseId,
            regime: $validated['regime'] ?? null,
            mode: $mode,
            previewOnly: true,
            replaceExisting: $replaceExisting,
            async: false,
            request: $request
        );

        return response()->json([
            'data' => $run,
            'message' => $this->messageForRun($run),
        ]);
    }

    public function runs(Request $request): JsonResponse
    {
        $user = $request->user();
        if (! $user->hasRole(UserRole::ADMIN, UserRole::DIRECTOR)) {
            abort(403, 'Sem permissão para consultar execuções do motor.');
        }

        $runs = ScheduleGenerationRun::query()
            ->with(['semester:id,name', 'course:id,code,name', 'user:id,name'])
            ->when($user->role === UserRole::DIRECTOR, fn ($q) => $q->where('course_id', $user->course_id ?: -1))
            ->when($request->integer('semester_id'), fn ($q, $sid) => $q->where('semester_id', $sid))
            ->when($request->integer('course_id'), fn ($q, $cid) => $q->where('course_id', $cid))
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        return response()->json([
            'data' => $runs,
        ]);
    }

    public function showRun(Request $request, ScheduleGenerationRun $run): JsonResponse
    {
        $this->authorize('viewRun', $run);

        $run->load(['semester:id,name', 'course:id,code,name', 'user:id,name']);

        return response()->json([
            'data' => $run,
        ]);
    }

    public function applyRun(ApplyScheduleRunRequest $request, ScheduleGenerationRun $run): JsonResponse
    {
        $this->authorize('viewRun', $run);
        $user = $request->user();

        if (! $this->execution) {
            abort(500);
        }

        $courseId = $run->course_id ? (int) $run->course_id : null;
        if (! $user->can('manageCourse', [Schedule::class, $courseId])) {
            abort(403, 'Sem permissão para aplicar esta execução.');
        }

        $applied = $this->execution->applyRun(
            run: $run,
            replaceExisting: (bool) ($request->validated('replace_existing') ?? false),
            actor: $user,
            request: $request
        );

        return response()->json([
            'data' => $applied,
            'message' => sprintf(
                'Foram gravadas %d aula(s) no horário oficial.',
                $applied->placed_lessons
            ),
        ]);
    }

    public function validateBeforePublish(ValidateScheduleRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();
        $semesterId = (int) $validated['semester_id'];
        $courseId = $this->resolveAndAuthorizeCourseScope($user, $validated['course_id'] ?? null);

        $conflicts = $this->conflicts->detectForSemester($semesterId, $courseId);

        $assignments = Assignment::query()
            ->with([
                'academicClass:id,code,course_id,regime',
                'subject:id,code,name',
                'teacher:id,code,name',
            ])
            ->withCount('schedules')
            ->where('semester_id', $semesterId)
            ->when($courseId !== null, function ($q) use ($courseId) {
                $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $courseId));
            })
            ->get();

        $incomplete = [];
        foreach ($assignments as $assignment) {
            if (! $assignment->teacher_id || $assignment->schedules_count < $assignment->weekly_lessons) {
                $incomplete[] = [
                    'assignment_id' => $assignment->id,
                    'class_code' => $assignment->academicClass?->code,
                    'subject_name' => $assignment->subject?->name,
                    'teacher_name' => $assignment->teacher?->name,
                    'weekly_lessons' => $assignment->weekly_lessons,
                    'scheduled_lessons' => $assignment->schedules_count,
                    'missing_teacher' => ! $assignment->teacher_id,
                ];
            }
        }

        $scheduledCount = Schedule::query()
            ->where('semester_id', $semesterId)
            ->when($courseId !== null, function ($q) use ($courseId) {
                $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $courseId));
            })
            ->count();

        $valid = count($conflicts) === 0 && $scheduledCount > 0;

        return response()->json([
            'data' => [
                'semester_id' => $semesterId,
                'course_id' => $courseId,
                'valid' => $valid,
                'scheduled_lessons_count' => $scheduledCount,
                'conflicts_count' => count($conflicts),
                'conflicts' => $conflicts,
                'incomplete_assignments_count' => count($incomplete),
                'incomplete_assignments' => $incomplete,
            ],
        ]);
    }

    public function clear(ClearScheduleRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();
        $courseId = $this->resolveAndAuthorizeCourseScope($user, $validated['course_id'] ?? null);

        $deleted = $this->execution->clearScope(
            actor: $user,
            semesterId: (int) $validated['semester_id'],
            courseId: $courseId,
            regime: $validated['regime'] ?? null,
            request: $request
        );

        return response()->json([
            'data' => [
                'deleted_count' => $deleted,
            ],
            'message' => sprintf('Foram removidas %d aula(s) do âmbito seleccionado.', $deleted),
        ]);
    }

    public function store(StoreScheduleRequest $request): JsonResponse
    {
        $user = $request->user();
        $validated = $request->validated();

        $assignment = Assignment::query()
            ->with('academicClass:id,course_id')
            ->findOrFail((int) $validated['assignment_id']);

        $courseId = (int) ($assignment->academicClass?->course_id ?? 0);
        if (! $user->can('manageCourse', [Schedule::class, $courseId])) {
            abort(403, 'Não tem permissão para elaborar horários para este curso.');
        }

        $created = $this->execution->createManual(
            actor: $user,
            semesterId: (int) $validated['semester_id'],
            assignmentId: (int) $validated['assignment_id'],
            periodId: (int) $validated['period_id'],
            roomId: (int) $validated['room_id'],
            teacherId: isset($validated['teacher_id']) ? (int) $validated['teacher_id'] : null,
            request: $request
        );

        return response()->json([
            'data' => $created,
            'message' => 'Aula adicionada ao horário com sucesso.',
        ], 201);
    }

    public function update(UpdateScheduleRequest $request, Schedule $schedule): JsonResponse
    {
        $this->authorize('update', $schedule);
        $validated = $request->validated();

        $updated = $this->execution->updateManual(
            actor: $request->user(),
            schedule: $schedule,
            periodId: (int) $validated['period_id'],
            roomId: (int) $validated['room_id'],
            teacherId: isset($validated['teacher_id']) ? (int) $validated['teacher_id'] : null,
            request: $request
        );

        return response()->json([
            'data' => $updated,
            'message' => 'Aula actualizada com sucesso.',
        ]);
    }

    public function destroy(Request $request, Schedule $schedule): JsonResponse
    {
        $this->authorize('delete', $schedule);

        $this->execution->deleteManual($request->user(), $schedule, $request);

        return response()->json([
            'message' => 'Aula removida do horário com sucesso.',
        ]);
    }

    private function resolveAndAuthorizeCourseScope(User $user, ?int $requestedCourseId): ?int
    {
        if ($user->role === UserRole::ADMIN) {
            return $requestedCourseId ? (int) $requestedCourseId : null;
        }

        if ($user->role === UserRole::DIRECTOR) {
            if (! $user->course_id) {
                abort(403, 'A sua conta de Director não possui curso associado.');
            }
            if ($requestedCourseId !== null && (int) $requestedCourseId !== (int) $user->course_id) {
                abort(403, 'Não tem permissão para gerir horários de outro curso.');
            }

            return (int) $user->course_id;
        }

        abort(403, 'Sem permissão para gerir horários.');
    }

    private function messageForRun(ScheduleGenerationRun $run): string
    {
        return match ($run->status) {
            'queued' => 'Geração de horário colocada em fila para processamento.',
            'completed' => $run->total_lessons === 0
                ? 'Todas as atribuições do âmbito seleccionado já se encontram totalmente agendadas.'
                : ($run->preview_only
                    ? sprintf('Simulação concluída: %d de %d aula(s) alocada(s) com índice %.1f%%.', $run->placed_lessons, $run->total_lessons, $run->quality_score ?? 0)
                    : sprintf('Horário gerado com sucesso: %d aula(s) alocada(s) com índice %.1f%%.', $run->placed_lessons, $run->quality_score ?? 0)),
            'partial' => sprintf(
                'Geração parcial: %d de %d aula(s) alocada(s); %d aula(s) ficaram por alocar.',
                $run->placed_lessons,
                $run->total_lessons,
                $run->unplaced_lessons
            ),
            'failed' => 'Não foi possível alocar aulas devido a restrições obrigatórias. Consulte o diagnóstico.',
            default => 'Estado da execução actualizado.',
        };
    }
}
