<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Academic\StorePeriodRequest;
use App\Http\Requests\Academic\UpdatePeriodRequest;
use App\Models\Period;
use App\Services\AcademicStructureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class PeriodController extends BaseApiController
{
    public function __construct(private readonly AcademicStructureService $structure)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Period::class);

        $query = Period::query()->withCount('schedules');

        if ($regime = trim((string) $request->query('regime', ''))) {
            $query->where('regime', $regime);
        }

        if ($request->has('day_of_week') && $request->query('day_of_week') !== '') {
            $query->where('day_of_week', $request->integer('day_of_week'));
        }

        $periods = $query
            ->orderBy('regime')
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get();

        return response()->json([
            'data' => $periods,
        ]);
    }

    public function store(StorePeriodRequest $request): JsonResponse
    {
        $this->authorize('manage', Period::class);

        $period = $this->structure->savePeriod($request->validated(), $request->user(), $request);

        return response()->json([
            'data' => $period->loadCount('schedules'),
            'message' => 'Período horário criado com sucesso.',
        ], 201);
    }

    public function show(Period $period): JsonResponse
    {
        $this->authorize('viewAny', Period::class);

        return response()->json([
            'data' => $period->loadCount('schedules'),
        ]);
    }

    public function update(UpdatePeriodRequest $request, Period $period): JsonResponse
    {
        $this->authorize('manage', Period::class);

        $updated = $this->structure->savePeriod($request->validated(), $request->user(), $request, $period);

        return response()->json([
            'data' => $updated->loadCount('schedules'),
            'message' => 'Período horário actualizado com sucesso.',
        ]);
    }

    public function destroy(Request $request, Period $period): JsonResponse
    {
        $this->authorize('manage', Period::class);

        $this->structure->deletePeriod($period, $request->user(), $request);

        return response()->json([
            'message' => 'Período horário eliminado com sucesso.',
        ]);
    }
}
