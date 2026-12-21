<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PublicationStatus;
use App\Http\Requests\Publication\RestoreVersionRequest;
use App\Http\Requests\Publication\TransitionPublicationRequest;
use App\Models\Course;
use App\Models\SchedulePublication;
use App\Models\ScheduleVersion;
use App\Models\Semester;
use App\Services\ExportService;
use App\Services\PublicationWorkflowService;
use App\Services\ScheduleExecutionService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class PublicationController extends BaseApiController
{
    public function __construct(
        private readonly PublicationWorkflowService $workflow,
        private readonly ScheduleExecutionService $execution,
        private readonly ExportService $exporter
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', SchedulePublication::class);

        $semesterId = $request->integer('semester_id') ?: null;
        $data = $this->workflow->listPublications($request->user(), $semesterId);

        return response()->json([
            'data' => $data,
        ]);
    }

    public function show(Request $request, Course $course): JsonResponse
    {
        $this->authorize('viewCourse', [SchedulePublication::class, $course]);

        $semesterId = $request->integer('semester_id')
            ?: (int) (Semester::query()->where('is_active', true)->value('id')
                ?? Semester::query()->orderByDesc('id')->value('id')
                ?? 0);

        if ($semesterId === 0) {
            abort(422, 'Nenhum semestre lectivo configurado.');
        }

        $detail = $this->workflow->getPublicationDetail($request->user(), $semesterId, $course->id);

        return response()->json([
            'data' => $detail,
        ]);
    }

    public function transition(TransitionPublicationRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $targetStatus = PublicationStatus::from((string) $validated['target_status']);

        $publication = $this->workflow->transition(
            actor: $request->user(),
            semesterId: (int) $validated['semester_id'],
            courseId: (int) $validated['course_id'],
            targetStatus: $targetStatus,
            notes: $validated['notes'] ?? null,
            request: $request
        );

        return response()->json([
            'data' => $publication,
            'message' => sprintf('Estado actualizado para "%s" (v%d).', $targetStatus->label(), $publication->current_version_number),
        ]);
    }

    public function versions(Request $request): JsonResponse
    {
        $courseId = $request->integer('course_id') ?: null;
        $course = $courseId ? Course::query()->findOrFail($courseId) : null;
        $this->authorize('viewVersions', [SchedulePublication::class, $course]);

        $items = $this->workflow->listVersions(
            actor: $request->user(),
            semesterId: $request->integer('semester_id') ?: null,
            courseId: $courseId
        );

        return response()->json([
            'data' => $items,
        ]);
    }

    public function showVersion(Request $request, ScheduleVersion $version): JsonResponse
    {
        $course = Course::query()->find($version->course_id);
        $this->authorize('viewVersions', [SchedulePublication::class, $course]);

        return response()->json([
            'data' => $this->workflow->showVersion($request->user(), $version),
        ]);
    }

    public function compareVersions(Request $request): JsonResponse
    {
        $request->validate([
            'base_version_id' => ['required', 'integer', 'exists:schedule_versions,id'],
            'target_version_id' => ['required', 'integer', 'exists:schedule_versions,id'],
        ]);

        $base = ScheduleVersion::query()->findOrFail($request->integer('base_version_id'));
        $target = ScheduleVersion::query()->findOrFail($request->integer('target_version_id'));

        return response()->json([
            'data' => $this->workflow->compareVersions($request->user(), $base, $target),
        ]);
    }

    public function restore(RestoreVersionRequest $request, ScheduleVersion $version): JsonResponse
    {
        $this->authorize('restoreVersion', [SchedulePublication::class, $version]);

        $result = $this->workflow->restoreVersion(
            actor: $request->user(),
            version: $version,
            reason: $request->validated('reason'),
            request: $request
        );

        return response()->json([
            'data' => $result,
            'message' => sprintf(
                'Versão v%d restaurada para rascunho (nova versão v%d com %d aula(s)).',
                $version->version_number,
                $result['new_version']['version_number'],
                $result['restored_lessons']
            ),
        ]);
    }

    public function exportCourse(Request $request, Course $course, string $format): Response
    {
        $this->authorize('viewCourse', [SchedulePublication::class, $course]);

        $semesterId = $request->integer('semester_id')
            ?: (int) (Semester::query()->where('is_active', true)->value('id')
                ?? Semester::query()->orderByDesc('id')->value('id')
                ?? 0);

        $semester = Semester::query()->findOrFail($semesterId);
        $publication = SchedulePublication::query()
            ->where('semester_id', $semester->id)
            ->where('course_id', $course->id)
            ->first();

        $visible = $this->execution->queryVisibleSchedules($request->user(), array_filter([
            'semester_id' => $semester->id,
            'course_id' => $course->id,
            'academic_class_id' => $request->integer('academic_class_id') ?: null,
            'regime' => $request->string('regime')->toString() ?: null,
        ]));

        $statusLabel = $publication?->status instanceof PublicationStatus
            ? $publication->status->label()
            : 'Rascunho';
        $versionNum = (int) ($publication?->current_version_number ?? 0);
        $versionLabel = $versionNum > 0
            ? sprintf('v%d (%s)', $versionNum, $statusLabel)
            : $statusLabel;

        return $this->exporter->exportSchedule(
            meta: [
                'title' => 'Horário de Curso — ' . $course->name,
                'course_label' => $course->code . ' · ' . $course->name,
                'class_label' => 'Todas as turmas seleccionadas',
                'regime_label' => $request->string('regime')->toString() ?: 'Laboral / Pós-laboral',
                'semester_label' => ($semester->academic_year ? $semester->academic_year . ' · ' : '') . $semester->name,
                'version_label' => $versionLabel,
                'show_class_in_cell' => true,
            ],
            schedules: $visible['items'],
            format: $format,
            filenameBase: 'horario_' . $course->code . '_v' . $versionNum
        );
    }
}
