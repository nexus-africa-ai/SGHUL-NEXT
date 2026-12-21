<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Academic\UpdateAvailabilityRequest;
use App\Models\Period;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\Teacher;
use App\Models\TeacherUnavailability;
use App\Services\AssignmentService;
use Illuminate\Http\JsonResponse;

class AvailabilityController extends BaseApiController
{
    public function __construct(private readonly AssignmentService $assignments)
    {
    }

    public function show(Teacher $teacher): JsonResponse
    {
        $this->authorize('manageAvailability', $teacher);

        $teacher->load('department:id,name');

        $periods = Period::query()
            ->orderBy('regime')
            ->orderBy('start_time')
            ->orderBy('day_of_week')
            ->get(['id', 'day_of_week', 'start_time', 'end_time', 'regime']);

        $unavailable = TeacherUnavailability::query()
            ->where('teacher_id', $teacher->id)
            ->orderBy('period_id')
            ->get(['period_id', 'reason']);

        $activeSemesterId = Semester::query()->where('is_active', true)->value('id');
        $scheduledPeriodIds = $activeSemesterId
            ? Schedule::query()
                ->where('semester_id', $activeSemesterId)
                ->where('teacher_id', $teacher->id)
                ->pluck('period_id')
                ->unique()
                ->values()
                ->all()
            : [];

        return response()->json([
            'data' => [
                'teacher' => $teacher->only(['id', 'code', 'name', 'email', 'category', 'department_id']) + [
                    'department' => $teacher->department?->only(['id', 'name']),
                ],
                'periods' => $periods,
                'unavailable' => $unavailable,
                'scheduled_period_ids' => $scheduledPeriodIds,
            ],
        ]);
    }

    public function update(UpdateAvailabilityRequest $request, Teacher $teacher): JsonResponse
    {
        $this->authorize('manageAvailability', $teacher);

        $unavailable = $this->assignments->updateTeacherAvailability(
            $teacher,
            $request->validated()['unavailable'],
            $request->user(),
            $request
        );

        return response()->json([
            'data' => [
                'teacher_id' => $teacher->id,
                'unavailable' => $unavailable,
            ],
            'message' => 'Disponibilidade docente guardada com sucesso.',
        ]);
    }
}
