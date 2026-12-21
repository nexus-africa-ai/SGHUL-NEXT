<?php

namespace App\Services;

use App\Enums\PublicationStatus;
use App\Enums\UserRole;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\ScheduleVersion;
use App\Models\Semester;
use App\Models\User;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PublicationWorkflowService
{
    public function __construct(
        private readonly ConflictDetectorService $conflicts,
        private readonly AuditService $audit
    ) {
    }

    /**
     * @return array<int, PublicationStatus>
     */
    public function allowedTransitions(PublicationStatus $current): array
    {
        return match ($current) {
            PublicationStatus::DRAFT => [PublicationStatus::IN_VALIDATION],
            PublicationStatus::IN_VALIDATION => [
                PublicationStatus::DRAFT,
                PublicationStatus::ACADEMICALLY_VALIDATED,
            ],
            PublicationStatus::ACADEMICALLY_VALIDATED => [
                PublicationStatus::IN_VALIDATION,
                PublicationStatus::APPROVED,
            ],
            PublicationStatus::APPROVED => [
                PublicationStatus::ACADEMICALLY_VALIDATED,
                PublicationStatus::PUBLISHED,
            ],
            PublicationStatus::PUBLISHED => [
                PublicationStatus::ARCHIVED,
                PublicationStatus::DRAFT,
            ],
            PublicationStatus::ARCHIVED => [PublicationStatus::DRAFT],
        };
    }

    /**
     * Lista o estado de publicação por curso num determinado semestre, filtrado pelas permissões do utilizador.
     *
     * @return array<string, mixed>
     */
    public function listPublications(User $actor, ?int $semesterId = null): array
    {
        $semester = $semesterId
            ? Semester::query()->findOrFail($semesterId)
            : (Semester::query()->where('is_active', true)->first()
                ?? Semester::query()->orderByDesc('id')->first());

        if (! $semester) {
            return [
                'semester' => null,
                'items' => [],
            ];
        }

        $coursesQuery = Course::query()
            ->with('department:id,name')
            ->where('is_active', true)
            ->orderBy('name');

        if ($actor->role === UserRole::DIRECTOR) {
            $coursesQuery->where('id', $actor->course_id ?: -1);
        }

        $courses = $coursesQuery->get(['id', 'code', 'name', 'department_id', 'duration_years']);

        $publications = SchedulePublication::query()
            ->with([
                'submitter:id,name,email',
                'approver:id,name,email',
                'rejector:id,name,email',
                'publisher:id,name,email',
            ])
            ->where('semester_id', $semester->id)
            ->get()
            ->keyBy('course_id');

        $versionsCountByCourse = ScheduleVersion::query()
            ->selectRaw('course_id, COUNT(*) as total_versions, MAX(version_number) as latest_version')
            ->where('semester_id', $semester->id)
            ->groupBy('course_id')
            ->get()
            ->keyBy('course_id');

        $allConflicts = collect($this->conflicts->detectForSemester($semester->id))
            ->groupBy('course_id');

        $assignmentsByCourse = Assignment::query()
            ->with('academicClass:id,course_id')
            ->withCount('schedules')
            ->where('semester_id', $semester->id)
            ->get()
            ->groupBy(fn (Assignment $a) => (int) ($a->academicClass?->course_id ?? 0));

        $items = $courses->map(function (Course $course) use ($actor, $semester, $publications, $versionsCountByCourse, $allConflicts, $assignmentsByCourse) {
            /** @var SchedulePublication|null $pub */
            $pub = $publications->get($course->id);
            $status = $pub?->status ?? PublicationStatus::DRAFT;
            $metrics = $this->computeCourseMetrics(
                $semester->id,
                $course->id,
                $allConflicts->get($course->id, collect()),
                $assignmentsByCourse->get($course->id, collect())
            );
            $versionMeta = $versionsCountByCourse->get($course->id);

            return [
                'id' => $pub?->id,
                'semester_id' => $semester->id,
                'semester_name' => $semester->name,
                'academic_year' => $semester->academic_year,
                'course_id' => $course->id,
                'course_code' => $course->code,
                'course_name' => $course->name,
                'department_name' => $course->department?->name,
                'status' => $status->value,
                'status_label' => $status->label(),
                'current_version_number' => (int) ($pub?->current_version_number ?? $versionMeta?->latest_version ?? 0),
                'versions_count' => (int) ($versionMeta?->total_versions ?? 0),
                'quality_score' => $pub?->quality_score ?? $metrics['quality_score'],
                'submitted_by' => $pub?->submitted_by,
                'submitted_by_name' => $pub?->submitter?->name,
                'submitted_at' => $pub?->submitted_at?->toISOString(),
                'approved_by' => $pub?->approved_by,
                'approved_by_name' => $pub?->approver?->name,
                'approved_at' => $pub?->approved_at?->toISOString(),
                'rejected_by' => $pub?->rejected_by,
                'rejected_by_name' => $pub?->rejector?->name,
                'rejected_at' => $pub?->rejected_at?->toISOString(),
                'rejection_reason' => $pub?->rejection_reason,
                'published_by' => $pub?->published_by,
                'published_by_name' => $pub?->publisher?->name,
                'published_at' => $pub?->published_at?->toISOString(),
                'archived_at' => $pub?->archived_at?->toISOString(),
                'notes' => $pub?->notes,
                'metrics' => $metrics,
                'available_actions' => $this->availableActionsForUser($actor, $course, $pub, $status, $metrics),
            ];
        })->values();

        return [
            'semester' => [
                'id' => $semester->id,
                'name' => $semester->name,
                'academic_year' => $semester->academic_year,
                'is_active' => $semester->is_active,
            ],
            'items' => $items,
        ];
    }

    /**
     * Detalhe completo de um curso para validação, conferência de conflitos e diagnóstico antes da aprovação/publicação.
     *
     * @return array<string, mixed>
     */
    public function getPublicationDetail(User $actor, int $semesterId, int $courseId): array
    {
        $semester = Semester::query()->findOrFail($semesterId);
        $course = Course::query()->with('department:id,name')->findOrFail($courseId);

        if ($actor->role === UserRole::DIRECTOR && (int) $actor->course_id !== (int) $course->id) {
            throw new AuthorizationException('Não tem permissão para consultar o processo de publicação de outro curso.');
        }

        $publication = SchedulePublication::query()
            ->with(['submitter:id,name', 'approver:id,name', 'rejector:id,name', 'publisher:id,name'])
            ->where('semester_id', $semester->id)
            ->where('course_id', $course->id)
            ->first();

        $status = $publication?->status ?? PublicationStatus::DRAFT;
        $conflicts = $this->conflicts->detectForSemester($semester->id, $course->id);
        $incomplete = $this->findIncompleteAssignments($semester->id, $course->id);
        $metrics = $this->computeCourseMetrics($semester->id, $course->id, collect($conflicts));
        $snapshot = $this->captureCourseSnapshot($semester->id, $course->id);

        $versions = ScheduleVersion::query()
            ->with('creator:id,name,role')
            ->where('semester_id', $semester->id)
            ->where('course_id', $course->id)
            ->orderByDesc('version_number')
            ->get()
            ->map(fn (ScheduleVersion $v) => $this->serializeVersionSummary($v));

        return [
            'semester' => [
                'id' => $semester->id,
                'name' => $semester->name,
                'academic_year' => $semester->academic_year,
            ],
            'course' => [
                'id' => $course->id,
                'code' => $course->code,
                'name' => $course->name,
                'department_name' => $course->department?->name,
            ],
            'status' => $status->value,
            'status_label' => $status->label(),
            'current_version_number' => (int) ($publication?->current_version_number ?? 0),
            'notes' => $publication?->notes,
            'rejection_reason' => $publication?->rejection_reason,
            'submitted_by' => $publication?->submitted_by,
            'submitted_by_name' => $publication?->submitter?->name,
            'submitted_at' => $publication?->submitted_at?->toISOString(),
            'approved_by_name' => $publication?->approver?->name,
            'approved_at' => $publication?->approved_at?->toISOString(),
            'rejected_by_name' => $publication?->rejector?->name,
            'rejected_at' => $publication?->rejected_at?->toISOString(),
            'published_by_name' => $publication?->publisher?->name,
            'published_at' => $publication?->published_at?->toISOString(),
            'archived_at' => $publication?->archived_at?->toISOString(),
            'metrics' => $metrics,
            'conflicts' => $conflicts,
            'incomplete_assignments' => $incomplete,
            'schedules' => $snapshot,
            'versions' => $versions,
            'available_actions' => $this->availableActionsForUser($actor, $course, $publication, $status, $metrics),
        ];
    }

    /**
     * Executa uma transição controlada entre estados do workflow com validação RBAC,
     * segregação de funções, snapshot de versão e registo de auditoria.
     */
    public function transition(
        User $actor,
        int $semesterId,
        int $courseId,
        PublicationStatus $targetStatus,
        ?string $notes = null,
        ?Request $request = null
    ): SchedulePublication {
        $semester = Semester::query()->findOrFail($semesterId);
        $course = Course::query()->findOrFail($courseId);
        $trimmedNotes = $notes !== null ? trim($notes) : null;

        return DB::transaction(function () use ($actor, $semester, $course, $targetStatus, $trimmedNotes, $request) {
            $publication = SchedulePublication::query()
                ->where('semester_id', $semester->id)
                ->where('course_id', $course->id)
                ->lockForUpdate()
                ->first();

            if (! $publication) {
                $publication = SchedulePublication::create([
                    'semester_id' => $semester->id,
                    'course_id' => $course->id,
                    'status' => PublicationStatus::DRAFT,
                    'current_version_number' => 0,
                ]);
            }

            $currentStatus = $publication->status instanceof PublicationStatus
                ? $publication->status
                : PublicationStatus::from((string) $publication->status);

            if ($currentStatus === $targetStatus) {
                throw ValidationException::withMessages([
                    'target_status' => sprintf('O horário já se encontra no estado "%s".', $currentStatus->label()),
                ]);
            }

            if (! in_array($targetStatus, $this->allowedTransitions($currentStatus), true)) {
                throw ValidationException::withMessages([
                    'target_status' => sprintf(
                        'Transição não permitida: "%s" -> "%s".',
                        $currentStatus->label(),
                        $targetStatus->label()
                    ),
                ]);
            }

            $oldSnapshot = [
                'status' => $currentStatus->value,
                'current_version_number' => $publication->current_version_number,
                'notes' => $publication->notes,
            ];

            $actionType = $this->resolveActionType($currentStatus, $targetStatus);

            // Regras por transição
            if ($currentStatus === PublicationStatus::DRAFT && $targetStatus === PublicationStatus::IN_VALIDATION) {
                $this->authorizeSubmit($actor, $course);
                $this->assertCourseReadyForValidation($semester->id, $course->id);

                $publication->status = PublicationStatus::IN_VALIDATION;
                $publication->submitted_by = $actor->id;
                $publication->submitted_at = now();
                $publication->academically_validated_by = null;
                $publication->academically_validated_at = null;
                $publication->approved_by = null;
                $publication->approved_at = null;
                $publication->rejected_by = null;
                $publication->rejected_at = null;
                $publication->rejection_reason = null;
                $publication->notes = $trimmedNotes ?: $publication->notes;
            } elseif ($currentStatus === PublicationStatus::IN_VALIDATION && $targetStatus === PublicationStatus::ACADEMICALLY_VALIDATED) {
                $this->authorizeAcademicValidation($actor, $course, $publication);

                $publication->status = PublicationStatus::ACADEMICALLY_VALIDATED;
                $publication->academically_validated_by = $actor->id;
                $publication->academically_validated_at = now();

                if ($trimmedNotes) {
                    $publication->notes = $trimmedNotes;
                }
            } elseif ($currentStatus === PublicationStatus::IN_VALIDATION && $targetStatus === PublicationStatus::DRAFT) {
                $this->authorizeAcademicValidation($actor, $course, $publication);

                if (! $trimmedNotes) {
                    throw ValidationException::withMessages([
                        'notes' => 'Informe o motivo da devolução para correcção.',
                    ]);
                }

                $publication->status = PublicationStatus::DRAFT;
                $publication->rejected_by = $actor->id;
                $publication->rejected_at = now();
                $publication->rejection_reason = $trimmedNotes;
                $publication->notes = $trimmedNotes;
            } elseif ($currentStatus === PublicationStatus::ACADEMICALLY_VALIDATED && $targetStatus === PublicationStatus::APPROVED) {
                $this->authorizeApprovalOrRejection($actor, $publication);

                $publication->status = PublicationStatus::APPROVED;
                $publication->approved_by = $actor->id;
                $publication->approved_at = now();
                $publication->rejected_by = null;
                $publication->rejected_at = null;
                $publication->rejection_reason = null;

                if ($trimmedNotes) {
                    $publication->notes = $trimmedNotes;
                }
            } elseif ($currentStatus === PublicationStatus::ACADEMICALLY_VALIDATED && $targetStatus === PublicationStatus::IN_VALIDATION) {
                $this->authorizeApprovalOrRejection($actor, $publication);

                if (! $trimmedNotes) {
                    throw ValidationException::withMessages([
                        'notes' => 'Indique o motivo da devolução para nova validação académica.',
                    ]);
                }

                $publication->status = PublicationStatus::IN_VALIDATION;
                $publication->academically_validated_by = null;
                $publication->academically_validated_at = null;
                $publication->notes = $trimmedNotes;
            } elseif ($currentStatus === PublicationStatus::APPROVED && $targetStatus === PublicationStatus::ACADEMICALLY_VALIDATED) {
                $this->authorizeApprovalOrRejection($actor, $publication);

                if (! $trimmedNotes) {
                    throw ValidationException::withMessages([
                        'notes' => 'Indique o motivo da devolução para revisão académica.',
                    ]);
                }

                $publication->status = PublicationStatus::ACADEMICALLY_VALIDATED;
                $publication->approved_by = null;
                $publication->approved_at = null;
                $publication->notes = $trimmedNotes;
            } elseif ($currentStatus === PublicationStatus::APPROVED && $targetStatus === PublicationStatus::PUBLISHED) {
                $this->authorizePublish($actor, $course);
                $this->assertCourseReadyForValidation($semester->id, $course->id);

                $publication->status = PublicationStatus::PUBLISHED;
                $publication->published_by = $actor->id;
                $publication->published_at = now();
                $publication->archived_at = null;

                if ($trimmedNotes) {
                    $publication->notes = $trimmedNotes;
                }
            } elseif (
                in_array($currentStatus, [PublicationStatus::PUBLISHED, PublicationStatus::ARCHIVED], true)
                && $targetStatus === PublicationStatus::DRAFT
            ) {
                $this->authorizeReopen($actor, $course);

                if (! $trimmedNotes) {
                    throw ValidationException::withMessages([
                        'notes' => 'Indique o motivo da abertura de nova versão em rascunho.',
                    ]);
                }

                $publication->status = PublicationStatus::DRAFT;
                $publication->notes = $trimmedNotes;
            } elseif ($currentStatus === PublicationStatus::PUBLISHED && $targetStatus === PublicationStatus::ARCHIVED) {
                $this->authorizeArchive($actor);

                $publication->status = PublicationStatus::ARCHIVED;
                $publication->archived_at = now();

                if ($trimmedNotes) {
                    $publication->notes = $trimmedNotes;
                }
            }

            $metrics = $this->computeCourseMetrics($semester->id, $course->id);
            $publication->quality_score = $metrics['quality_score'];

            $version = $this->createVersionSnapshot(
                semesterId: $semester->id,
                courseId: $course->id,
                status: $targetStatus,
                actionType: $actionType,
                changeSummary: $trimmedNotes ?: $this->defaultSummaryForAction($actionType, $course),
                actor: $actor,
                metrics: $metrics
            );

            $publication->current_version_number = $version->version_number;
            $publication->save();

            $this->audit->record(
                action: 'publication.' . $actionType,
                auditableType: SchedulePublication::class,
                auditableId: $publication->id,
                oldValues: $oldSnapshot,
                newValues: [
                    'semester_id' => $semester->id,
                    'course_id' => $course->id,
                    'status' => $targetStatus->value,
                    'version_number' => $version->version_number,
                    'notes' => $trimmedNotes,
                ],
                actor: $actor,
                request: $request
            );

            return $publication->fresh(['semester:id,name,academic_year', 'course:id,code,name', 'submitter:id,name', 'approver:id,name', 'rejector:id,name', 'publisher:id,name']);
        });
    }

    /**
     * Lista histórico imutável de versões com paginação ou filtro por semestre/curso.
     */
    public function listVersions(User $actor, ?int $semesterId = null, ?int $courseId = null): Collection
    {
        $query = ScheduleVersion::query()
            ->with(['semester:id,name,academic_year', 'course:id,code,name', 'creator:id,name,role'])
            ->when($semesterId, fn ($q) => $q->where('semester_id', $semesterId))
            ->when($courseId, fn ($q) => $q->where('course_id', $courseId))
            ->orderByDesc('semester_id')
            ->orderByDesc('version_number')
            ->orderByDesc('id');

        if ($actor->role === UserRole::DIRECTOR) {
            $query->where('course_id', $actor->course_id ?: -1);
        }

        return $query->get()->map(fn (ScheduleVersion $v) => $this->serializeVersionSummary($v));
    }

    /**
     * @return array<string, mixed>
     */
    public function showVersion(User $actor, ScheduleVersion $version): array
    {
        $this->authorizeVersionAccess($actor, $version);
        $version->loadMissing(['semester:id,name,academic_year', 'course:id,code,name', 'creator:id,name,role']);

        return array_merge($this->serializeVersionSummary($version), [
            'snapshot_payload' => $version->snapshot_payload ?? [],
        ]);
    }

    /**
     * Compara duas versões do mesmo curso/semestre (ou quaisquer duas versões autorizadas)
     * e devolve aulas adicionadas, removidas e alteradas.
     *
     * @return array<string, mixed>
     */
    public function compareVersions(User $actor, ScheduleVersion $baseVersion, ScheduleVersion $targetVersion): array
    {
        $this->authorizeVersionAccess($actor, $baseVersion);
        $this->authorizeVersionAccess($actor, $targetVersion);

        $baseVersion->loadMissing(['semester:id,name,academic_year', 'course:id,code,name', 'creator:id,name']);
        $targetVersion->loadMissing(['semester:id,name,academic_year', 'course:id,code,name', 'creator:id,name']);

        $baseLessons = collect($baseVersion->snapshot_payload ?? []);
        $targetLessons = collect($targetVersion->snapshot_payload ?? []);

        $baseIndexed = $this->indexSnapshotByOccurrence($baseLessons);
        $targetIndexed = $this->indexSnapshotByOccurrence($targetLessons);

        $added = [];
        $removed = [];
        $changed = [];
        $unchangedCount = 0;

        foreach ($targetIndexed as $key => $targetItem) {
            if (! isset($baseIndexed[$key])) {
                $added[] = $targetItem;
                continue;
            }

            $baseItem = $baseIndexed[$key];
            $diffs = [];

            if (($baseItem['period_id'] ?? null) !== ($targetItem['period_id'] ?? null)) {
                $diffs[] = sprintf(
                    'Horário: %s %s-%s -> %s %s-%s',
                    $baseItem['day_label'] ?? '-',
                    $baseItem['start_time'] ?? '',
                    $baseItem['end_time'] ?? '',
                    $targetItem['day_label'] ?? '-',
                    $targetItem['start_time'] ?? '',
                    $targetItem['end_time'] ?? ''
                );
            }
            if (($baseItem['room_id'] ?? null) !== ($targetItem['room_id'] ?? null)) {
                $diffs[] = sprintf(
                    'Sala: %s -> %s',
                    $baseItem['room_code'] ?? '-',
                    $targetItem['room_code'] ?? '-'
                );
            }
            if (($baseItem['teacher_id'] ?? null) !== ($targetItem['teacher_id'] ?? null)) {
                $diffs[] = sprintf(
                    'Docente: %s -> %s',
                    $baseItem['teacher_name'] ?? '-',
                    $targetItem['teacher_name'] ?? '-'
                );
            }

            if (count($diffs) > 0) {
                $changed[] = [
                    'class_code' => $targetItem['class_code'] ?? '-',
                    'subject_name' => $targetItem['subject_name'] ?? '-',
                    'before' => $baseItem,
                    'after' => $targetItem,
                    'changes' => $diffs,
                ];
            } else {
                $unchangedCount++;
            }
        }

        foreach ($baseIndexed as $key => $baseItem) {
            if (! isset($targetIndexed[$key])) {
                $removed[] = $baseItem;
            }
        }

        return [
            'base_version' => $this->serializeVersionSummary($baseVersion),
            'target_version' => $this->serializeVersionSummary($targetVersion),
            'summary' => [
                'added_count' => count($added),
                'removed_count' => count($removed),
                'changed_count' => count($changed),
                'unchanged_count' => $unchangedCount,
            ],
            'added' => array_values($added),
            'removed' => array_values($removed),
            'changed' => array_values($changed),
        ];
    }

    /**
     * Restaura uma versão anterior para o estado de rascunho (`draft`),
     * preservando todas as versões anteriores intactas e criando uma nova entrada de versão.
     *
     * @return array<string, mixed>
     */
    public function restoreVersion(
        User $actor,
        ScheduleVersion $version,
        ?string $reason = null,
        ?Request $request = null
    ): array {
        if ($actor->role === UserRole::DIRECTOR && (int) $actor->course_id !== (int) $version->course_id) {
            throw new AuthorizationException('Não tem permissão para restaurar versões de outro curso.');
        }
        if (! $actor->hasRole(UserRole::ADMIN, UserRole::DIRECTOR)) {
            throw new AuthorizationException('Sem permissão para restaurar versões de horários.');
        }

        $version->loadMissing(['course:id,code,name', 'semester:id,name,academic_year']);
        $trimmedReason = $reason ? trim($reason) : '';

        return DB::transaction(function () use ($actor, $version, $trimmedReason, $request) {
            $publication = SchedulePublication::query()
                ->where('semester_id', $version->semester_id)
                ->where('course_id', $version->course_id)
                ->lockForUpdate()
                ->first();

            $currentStatus = $publication?->status instanceof PublicationStatus
                ? $publication->status
                : PublicationStatus::DRAFT;

            if (in_array($currentStatus, [PublicationStatus::IN_VALIDATION, PublicationStatus::ACADEMICALLY_VALIDATED, PublicationStatus::APPROVED, PublicationStatus::PUBLISHED], true)) {
                throw ValidationException::withMessages([
                    'publication' => sprintf(
                        'O horário actual encontra-se em "%s". Reabra primeiro para rascunho ("Nova versão em rascunho") antes de restaurar a versão v%d.',
                        $currentStatus->label(),
                        $version->version_number
                    ),
                ]);
            }

            $payload = $version->snapshot_payload ?? [];
            if (empty($payload)) {
                throw ValidationException::withMessages([
                    'version' => 'A versão seleccionada não contém aulas gravadas para restaurar.',
                ]);
            }

            // Remover aulas actuais do curso neste semestre e revalidar cada aula do snapshot
            $previousCount = Schedule::query()
                ->where('semester_id', $version->semester_id)
                ->whereHas('academicClass', fn ($q) => $q->where('course_id', $version->course_id))
                ->delete();

            $restoredCount = 0;
            $skipped = [];

            foreach ($payload as $item) {
                $assignment = Assignment::query()
                    ->with(['academicClass', 'subject', 'teacher'])
                    ->find((int) ($item['assignment_id'] ?? 0));
                $period = Period::query()->find((int) ($item['period_id'] ?? 0));
                $room = Room::query()->find((int) ($item['room_id'] ?? 0));
                $teacherId = (int) ($item['teacher_id'] ?? ($assignment?->teacher_id ?? 0));

                if (! $assignment || ! $period || ! $room || $teacherId <= 0) {
                    $skipped[] = [
                        'subject_name' => $item['subject_name'] ?? '-',
                        'class_code' => $item['class_code'] ?? '-',
                        'reason' => 'Registo académico associado (atribuição, período ou sala) já não existe.',
                    ];
                    continue;
                }

                $conflicts = $this->conflicts->validateCandidate(
                    semesterId: (int) $version->semester_id,
                    assignment: $assignment,
                    period: $period,
                    room: $room,
                    teacherIdOverride: $teacherId
                );

                if (count($conflicts) > 0) {
                    $skipped[] = [
                        'subject_name' => $item['subject_name'] ?? $assignment->subject?->name ?? '-',
                        'class_code' => $item['class_code'] ?? $assignment->academicClass?->code ?? '-',
                        'reason' => $conflicts[0]['message'],
                    ];
                    continue;
                }

                Schedule::create([
                    'semester_id' => (int) $version->semester_id,
                    'assignment_id' => $assignment->id,
                    'academic_class_id' => $assignment->academic_class_id,
                    'teacher_id' => $teacherId,
                    'room_id' => $room->id,
                    'period_id' => $period->id,
                ]);
                $restoredCount++;
            }

            if ($restoredCount === 0 && count($skipped) > 0) {
                throw ValidationException::withMessages([
                    'version' => 'Não foi possível restaurar nenhuma aula da versão v' . $version->version_number . ': ' . $skipped[0]['reason'],
                ]);
            }

            if (! $publication) {
                $publication = new SchedulePublication([
                    'semester_id' => $version->semester_id,
                    'course_id' => $version->course_id,
                ]);
            }

            $summary = $trimmedReason !== ''
                ? sprintf('Restauração da versão v%d para rascunho: %s', $version->version_number, $trimmedReason)
                : sprintf('Restauração controlada da versão v%d para rascunho.', $version->version_number);

            $metrics = $this->computeCourseMetrics((int) $version->semester_id, (int) $version->course_id);

            $newVersion = $this->createVersionSnapshot(
                semesterId: (int) $version->semester_id,
                courseId: (int) $version->course_id,
                status: PublicationStatus::DRAFT,
                actionType: 'restored',
                changeSummary: mb_substr($summary, 0, 250),
                actor: $actor,
                metrics: $metrics
            );

            $publication->status = PublicationStatus::DRAFT;
            $publication->submitted_by = null;
            $publication->submitted_at = null;
            $publication->academically_validated_by = null;
            $publication->academically_validated_at = null;
            $publication->approved_by = null;
            $publication->approved_at = null;
            $publication->rejected_by = null;
            $publication->rejected_at = null;
            $publication->rejection_reason = null;
            $publication->published_by = null;
            $publication->published_at = null;
            $publication->archived_at = null;
            $publication->current_version_number = $newVersion->version_number;
            $publication->quality_score = $metrics['quality_score'];
            $publication->notes = $summary;
            $publication->save();

            $this->audit->record(
                action: 'publication.version_restored',
                auditableType: ScheduleVersion::class,
                auditableId: $newVersion->id,
                oldValues: [
                    'source_version_number' => $version->version_number,
                    'replaced_schedules_count' => $previousCount,
                ],
                newValues: [
                    'new_version_number' => $newVersion->version_number,
                    'restored_schedules_count' => $restoredCount,
                    'skipped_count' => count($skipped),
                    'reason' => $summary,
                ],
                actor: $actor,
                request: $request
            );

            return [
                'publication' => $publication->fresh(['course:id,code,name', 'semester:id,name,academic_year']),
                'new_version' => $this->serializeVersionSummary($newVersion),
                'restored_lessons' => $restoredCount,
                'skipped_lessons' => $skipped,
            ];
        });
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public function captureCourseSnapshot(int $semesterId, int $courseId): array
    {
        $schedules = Schedule::query()
            ->with([
                'period:id,day_of_week,start_time,end_time,regime',
                'academicClass:id,code,course_id,year,regime,student_count',
                'academicClass.course:id,code,name',
                'teacher:id,code,name',
                'room:id,code,name,capacity,type',
                'assignment:id,semester_id,academic_class_id,subject_id,teacher_id,weekly_lessons',
                'assignment.subject:id,code,name,required_room_type',
            ])
            ->where('semester_id', $semesterId)
            ->whereHas('academicClass', fn ($q) => $q->where('course_id', $courseId))
            ->get();

        return $schedules->map(function (Schedule $s) {
            $dayOfWeek = (int) ($s->period?->day_of_week ?? 0);

            return [
                'schedule_id' => $s->id,
                'assignment_id' => $s->assignment_id,
                'academic_class_id' => $s->academic_class_id,
                'class_code' => $s->academicClass?->code ?? '-',
                'class_year' => $s->academicClass?->year,
                'regime' => $s->academicClass?->regime?->value ?? $s->academicClass?->regime,
                'subject_id' => $s->assignment?->subject_id,
                'subject_code' => $s->assignment?->subject?->code,
                'subject_name' => $s->assignment?->subject?->name ?? '-',
                'teacher_id' => $s->teacher_id,
                'teacher_code' => $s->teacher?->code,
                'teacher_name' => $s->teacher?->name ?? '-',
                'room_id' => $s->room_id,
                'room_code' => $s->room?->code ?? '-',
                'room_name' => $s->room?->name,
                'period_id' => $s->period_id,
                'day_of_week' => $dayOfWeek,
                'day_label' => ConflictDetectorService::DAY_LABELS[$dayOfWeek] ?? ('Dia ' . $dayOfWeek),
                'start_time' => $s->period ? $this->conflicts->formatTime($s->period->start_time) : null,
                'end_time' => $s->period ? $this->conflicts->formatTime($s->period->end_time) : null,
            ];
        })->sortBy([
            ['class_code', 'asc'],
            ['day_of_week', 'asc'],
            ['start_time', 'asc'],
        ])->values()->all();
    }

    private function createVersionSnapshot(
        int $semesterId,
        int $courseId,
        PublicationStatus $status,
        string $actionType,
        string $changeSummary,
        User $actor,
        array $metrics
    ): ScheduleVersion {
        $nextNumber = (int) (ScheduleVersion::query()
            ->where('semester_id', $semesterId)
            ->where('course_id', $courseId)
            ->max('version_number') ?? 0) + 1;

        return ScheduleVersion::create([
            'semester_id' => $semesterId,
            'course_id' => $courseId,
            'version_number' => $nextNumber,
            'status' => $status,
            'action_type' => $actionType,
            'snapshot_payload' => $this->captureCourseSnapshot($semesterId, $courseId),
            'quality_metrics' => $metrics,
            'change_summary' => mb_substr($changeSummary, 0, 255),
            'created_by' => $actor->id,
        ]);
    }

    private function assertCourseReadyForValidation(int $semesterId, int $courseId): void
    {
        $scheduledCount = Schedule::query()
            ->where('semester_id', $semesterId)
            ->whereHas('academicClass', fn ($q) => $q->where('course_id', $courseId))
            ->count();

        if ($scheduledCount === 0) {
            throw ValidationException::withMessages([
                'schedules' => 'Não existem aulas agendadas para este curso no semestre seleccionado. Elabore ou gere o horário antes de submeter.',
            ]);
        }

        $conflicts = $this->conflicts->detectForSemester($semesterId, $courseId);
        if (count($conflicts) > 0) {
            throw ValidationException::withMessages([
                'conflicts' => sprintf(
                    'Existem %d conflito(s) activo(s) neste curso (%s). Resolva todos os conflitos antes de submeter ou publicar.',
                    count($conflicts),
                    $conflicts[0]['message']
                ),
            ]);
        }

        $incomplete = $this->findIncompleteAssignments($semesterId, $courseId);
        if (count($incomplete) > 0) {
            $first = $incomplete[0];
            $reason = $first['missing_teacher']
                ? sprintf('%s (%s) está sem docente atribuído', $first['subject_name'], $first['class_code'])
                : sprintf(
                    '%s (%s) tem %d/%d aulas agendadas',
                    $first['subject_name'],
                    $first['class_code'],
                    $first['scheduled_lessons'],
                    $first['weekly_lessons']
                );

            throw ValidationException::withMessages([
                'assignments' => sprintf(
                    'Existem %d atribuição(ões) incompleta(s) neste curso (ex.: %s). Complete todas as atribuições antes de submeter.',
                    count($incomplete),
                    $reason
                ),
            ]);
        }
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function findIncompleteAssignments(int $semesterId, int $courseId): array
    {
        $assignments = Assignment::query()
            ->with([
                'academicClass:id,code,course_id,regime',
                'subject:id,code,name',
                'teacher:id,code,name',
            ])
            ->withCount('schedules')
            ->where('semester_id', $semesterId)
            ->whereHas('academicClass', fn ($q) => $q->where('course_id', $courseId))
            ->get();

        $incomplete = [];
        foreach ($assignments as $assignment) {
            if (! $assignment->teacher_id || $assignment->schedules_count < $assignment->weekly_lessons) {
                $incomplete[] = [
                    'assignment_id' => $assignment->id,
                    'class_code' => $assignment->academicClass?->code ?? '-',
                    'subject_name' => $assignment->subject?->name ?? '-',
                    'teacher_name' => $assignment->teacher?->name,
                    'weekly_lessons' => (int) $assignment->weekly_lessons,
                    'scheduled_lessons' => (int) $assignment->schedules_count,
                    'missing_teacher' => ! $assignment->teacher_id,
                ];
            }
        }

        return $incomplete;
    }

    /**
     * @return array<string, mixed>
     */
    private function computeCourseMetrics(
        int $semesterId,
        int $courseId,
        ?Collection $preloadedConflicts = null,
        ?Collection $preloadedAssignments = null
    ): array {
        $assignments = $preloadedAssignments ?? Assignment::query()
            ->withCount('schedules')
            ->where('semester_id', $semesterId)
            ->whereHas('academicClass', fn ($q) => $q->where('course_id', $courseId))
            ->get();

        $requiredLessons = (int) $assignments->sum('weekly_lessons');
        $scheduledLessons = (int) $assignments->sum('schedules_count');
        $missingTeachers = $assignments->whereNull('teacher_id')->count();
        $incompleteCount = $assignments->filter(fn ($a) => ! $a->teacher_id || $a->schedules_count < $a->weekly_lessons)->count();
        $conflictsCount = $preloadedConflicts !== null
            ? $preloadedConflicts->count()
            : count($this->conflicts->detectForSemester($semesterId, $courseId));

        $coveragePct = $requiredLessons > 0
            ? min(100.0, round(($scheduledLessons / $requiredLessons) * 100, 1))
            : 0.0;

        $penalty = min(60.0, $conflictsCount * 15.0 + $missingTeachers * 10.0);
        $qualityScore = $requiredLessons > 0 ? max(0.0, round($coveragePct - $penalty, 1)) : 0.0;

        return [
            'assignments_count' => $assignments->count(),
            'required_lessons' => $requiredLessons,
            'scheduled_lessons' => $scheduledLessons,
            'missing_teachers_count' => $missingTeachers,
            'incomplete_assignments_count' => $incompleteCount,
            'conflicts_count' => $conflictsCount,
            'coverage_percent' => $coveragePct,
            'quality_score' => $qualityScore,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function availableActionsForUser(
        User $actor,
        Course $course,
        ?SchedulePublication $publication,
        PublicationStatus $status,
        array $metrics
    ): array {
        $actions = [];

        $addAction = function (
            PublicationStatus $target,
            string $label,
            bool $notes,
            string $variant,
            bool $allowed = true,
            ?string $reason = null
        ) use (&$actions): void {
            $actions[] = [
                'target_status' => $target->value,
                'label' => $label,
                'requires_notes' => $notes,
                'variant' => $variant,
                'allowed' => $allowed,
                'blocked_reason' => $reason,
            ];
        };

        $isSelfSubmitted = $publication
            && $publication->submitted_by !== null
            && (int) $publication->submitted_by === (int) $actor->id;

        if ($status === PublicationStatus::DRAFT && $this->canSubmit($actor, $course)) {
            $reason = null;

            if ($metrics['scheduled_lessons'] === 0) {
                $reason = 'Nenhuma aula agendada para este curso.';
            } elseif ($metrics['conflicts_count'] > 0) {
                $reason = sprintf('%d conflito(s) por resolver.', $metrics['conflicts_count']);
            } elseif ($metrics['incomplete_assignments_count'] > 0) {
                $reason = sprintf('%d atribuição(ões) incompleta(s).', $metrics['incomplete_assignments_count']);
            }

            $addAction(
                PublicationStatus::IN_VALIDATION,
                'Submeter para validação académica',
                false,
                'primary',
                $reason === null,
                $reason
            );
        } elseif ($status === PublicationStatus::IN_VALIDATION) {
            $canValidate = $this->canValidateAcademic($actor, $course);

            if ($canValidate) {
                $addAction(
                    PublicationStatus::ACADEMICALLY_VALIDATED,
                    'Validar academicamente',
                    false,
                    'primary',
                    ! $isSelfSubmitted,
                    $isSelfSubmitted ? 'Quem submeteu não pode validar a própria submissão.' : null
                );

                $addAction(
                    PublicationStatus::DRAFT,
                    'Devolver para correcção',
                    true,
                    'destructive',
                    ! $isSelfSubmitted,
                    $isSelfSubmitted ? 'Outro responsável deve analisar esta submissão.' : null
                );
            }
        } elseif ($status === PublicationStatus::ACADEMICALLY_VALIDATED) {
            if ($actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
                $addAction(
                    PublicationStatus::APPROVED,
                    'Aprovar institucionalmente',
                    false,
                    'primary',
                    ! $isSelfSubmitted,
                    $isSelfSubmitted ? 'Quem submeteu não pode aprovar a própria submissão.' : null
                );

                $addAction(
                    PublicationStatus::IN_VALIDATION,
                    'Devolver para revisão académica',
                    true,
                    'outline',
                    ! $isSelfSubmitted,
                    $isSelfSubmitted ? 'Outro responsável deve analisar esta submissão.' : null
                );
            }
        } elseif ($status === PublicationStatus::APPROVED) {
            if ($actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
                $addAction(
                    PublicationStatus::PUBLISHED,
                    'Publicar oficialmente',
                    false,
                    'primary'
                );

                $addAction(
                    PublicationStatus::ACADEMICALLY_VALIDATED,
                    'Devolver para revisão',
                    true,
                    'outline',
                    ! $isSelfSubmitted,
                    $isSelfSubmitted ? 'Outro responsável deve analisar esta submissão.' : null
                );
            }
        } elseif ($status === PublicationStatus::PUBLISHED) {
            if ($this->canReopen($actor, $course)) {
                $addAction(
                    PublicationStatus::DRAFT,
                    'Nova versão (reabrir rascunho)',
                    true,
                    'outline'
                );
            }

            if ($actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
                $addAction(
                    PublicationStatus::ARCHIVED,
                    'Arquivar publicação',
                    false,
                    'outline'
                );
            }
        } elseif ($status === PublicationStatus::ARCHIVED && $this->canReopen($actor, $course)) {
            $addAction(
                PublicationStatus::DRAFT,
                'Reabrir em rascunho',
                true,
                'outline'
            );
        }

        return $actions;
    }

    private function canSubmit(User $actor, Course $course): bool
    {
        return $actor->role === UserRole::ADMIN
            || ($actor->role === UserRole::DIRECTOR && (int) $actor->course_id === (int) $course->id);
    }

    private function canValidateAcademic(User $actor, Course $course): bool
    {
        return $actor->role === UserRole::ADMIN
            || $actor->role === UserRole::DIRECCAO
            || ($actor->role === UserRole::DIRECTOR
                && (int) $actor->course_id === (int) $course->id);
    }

    private function canPublish(User $actor, Course $course): bool
    {
        return $actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO);
    }

    private function canReopen(User $actor, Course $course): bool
    {
        return $actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)
            || ($actor->role === UserRole::DIRECTOR && (int) $actor->course_id === (int) $course->id);
    }

    private function authorizeSubmit(User $actor, Course $course): void
    {
        if (! $this->canSubmit($actor, $course)) {
            throw new AuthorizationException('Apenas o Director do curso ou Administrador pode submeter este horário.');
        }
    }

    private function authorizeAcademicValidation(
        User $actor,
        Course $course,
        SchedulePublication $publication
    ): void {
        if (! $this->canValidateAcademic($actor, $course)) {
            throw new AuthorizationException('Sem permissão para validar academicamente este curso.');
        }

        if ($publication->submitted_by !== null
            && (int) $publication->submitted_by === (int) $actor->id) {
            throw new AuthorizationException('Quem submeteu o horário não pode validar a própria submissão.');
        }
    }

    private function authorizeApprovalOrRejection(User $actor, SchedulePublication $publication): void
    {
        if (! $actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            throw new AuthorizationException('Apenas a Direcção da Faculdade ou Administrador pode aprovar ou rejeitar horários.');
        }

        if ($publication->submitted_by !== null && (int) $publication->submitted_by === (int) $actor->id) {
            throw new AuthorizationException('Segregação de funções: o utilizador que submeteu o horário não pode aprovar nem rejeitar a própria submissão.');
        }
    }

    private function authorizePublish(User $actor, Course $course): void
    {
        if (! $this->canPublish($actor, $course)) {
            throw new AuthorizationException('Sem permissão para publicar oficialmente o horário deste curso.');
        }
    }

    private function authorizeReopen(User $actor, Course $course): void
    {
        if (! $this->canReopen($actor, $course)) {
            throw new AuthorizationException('Sem permissão para reabrir uma nova versão deste horário.');
        }
    }

    private function authorizeArchive(User $actor): void
    {
        if (! $actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            throw new AuthorizationException('Apenas a Direcção ou Administrador pode arquivar horários publicados.');
        }
    }

    private function authorizeVersionAccess(User $actor, ScheduleVersion $version): void
    {
        if ($actor->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            return;
        }

        if ($actor->role === UserRole::DIRECTOR && (int) $actor->course_id === (int) $version->course_id) {
            return;
        }

        throw new AuthorizationException('Sem permissão para aceder às versões de horário deste curso.');
    }

    private function resolveActionType(PublicationStatus $from, PublicationStatus $to): string
    {
        return match ([$from, $to]) {
            [PublicationStatus::DRAFT, PublicationStatus::IN_VALIDATION] => 'submitted',
            [PublicationStatus::IN_VALIDATION, PublicationStatus::ACADEMICALLY_VALIDATED] => 'academically_validated',
            [PublicationStatus::IN_VALIDATION, PublicationStatus::DRAFT] => 'correction_requested',
            [PublicationStatus::ACADEMICALLY_VALIDATED, PublicationStatus::APPROVED] => 'approved',
            [PublicationStatus::ACADEMICALLY_VALIDATED, PublicationStatus::IN_VALIDATION] => 'returned_to_academic_validation',
            [PublicationStatus::APPROVED, PublicationStatus::ACADEMICALLY_VALIDATED] => 'returned_to_academic_review',
            [PublicationStatus::APPROVED, PublicationStatus::PUBLISHED] => 'published',
            [PublicationStatus::PUBLISHED, PublicationStatus::DRAFT] => 'new_version_draft',
            [PublicationStatus::ARCHIVED, PublicationStatus::DRAFT] => 'reopened_draft',
            [PublicationStatus::PUBLISHED, PublicationStatus::ARCHIVED] => 'archived',
            default => $to->value,
        };
    }

    private function defaultSummaryForAction(string $actionType, Course $course): string
    {
        return match ($actionType) {
            'submitted' => sprintf('Submissão do horário de %s para validação institucional.', $course->code),
            'approved' => sprintf('Aprovação institucional do horário de %s.', $course->code),
            'correction_requested' => sprintf('Pedido de correcção do horário de %s.', $course->code),
            'published' => sprintf('Publicação oficial do horário de %s.', $course->code),
            'archived' => sprintf('Arquivamento da publicação de %s.', $course->code),
            default => sprintf('Actualização de estado do horário de %s.', $course->code),
        };
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeVersionSummary(ScheduleVersion $version): array
    {
        $status = $version->status instanceof PublicationStatus
            ? $version->status
            : PublicationStatus::from((string) $version->status);

        return [
            'id' => $version->id,
            'semester_id' => $version->semester_id,
            'semester_name' => $version->semester?->name,
            'academic_year' => $version->semester?->academic_year,
            'course_id' => $version->course_id,
            'course_code' => $version->course?->code,
            'course_name' => $version->course?->name,
            'version_number' => $version->version_number,
            'status' => $status->value,
            'status_label' => $status->label(),
            'action_type' => $version->action_type ?? $status->value,
            'change_summary' => $version->change_summary,
            'lessons_count' => is_array($version->snapshot_payload) ? count($version->snapshot_payload) : 0,
            'quality_metrics' => $version->quality_metrics,
            'created_by' => $version->created_by,
            'created_by_name' => $version->creator?->name ?? 'Sistema',
            'created_by_role' => $version->creator?->role?->value ?? $version->creator?->role,
            'created_at' => $version->created_at?->toISOString(),
        ];
    }

    /**
     * Indexa aulas do snapshot por (assignment_id + ordem de ocorrência dentro da atribuição)
     * para detectar mudanças de sala/horário/docente entre versões de forma determinística.
     *
     * @param  Collection<int, array<string, mixed>>  $items
     * @return array<string, array<string, mixed>>
     */
    private function indexSnapshotByOccurrence(Collection $items): array
    {
        $sorted = $items->sortBy([
            ['assignment_id', 'asc'],
            ['day_of_week', 'asc'],
            ['start_time', 'asc'],
            ['room_id', 'asc'],
        ])->values();

        $counters = [];
        $indexed = [];

        foreach ($sorted as $item) {
            $aid = (string) ($item['assignment_id'] ?? '0');
            $counters[$aid] = ($counters[$aid] ?? 0) + 1;
            $indexed[$aid . '#' . $counters[$aid]] = $item;
        }

        return $indexed;
    }
}
