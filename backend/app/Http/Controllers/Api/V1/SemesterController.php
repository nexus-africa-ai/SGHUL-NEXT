<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Academic\StoreSemesterRequest;
use App\Http\Requests\Academic\UpdateSemesterRequest;
use App\Models\Semester;
use App\Services\AcademicStructureService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SemesterController extends BaseApiController
{
    public function __construct(private readonly AcademicStructureService $structure)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Semester::class);

        $query = Semester::query()->withCount(['assignments', 'schedules', 'publications']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('academic_year', 'like', "%{$search}%");
            });
        }

        if ($request->has('is_active') && $request->query('is_active') !== '') {
            $query->where('is_active', filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        $semesters = $query
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get();

        return response()->json([
            'data' => $semesters,
        ]);
    }

    public function store(StoreSemesterRequest $request): JsonResponse
    {
        $this->authorize('manage', Semester::class);

        $semester = $this->structure->saveSemester($request->validated(), $request->user(), $request);

        return response()->json([
            'data' => $semester->loadCount(['assignments', 'schedules', 'publications']),
            'message' => 'Semestre criado com sucesso.',
        ], 201);
    }

    public function show(Semester $semester): JsonResponse
    {
        $this->authorize('viewAny', Semester::class);

        return response()->json([
            'data' => $semester->loadCount(['assignments', 'schedules', 'publications']),
        ]);
    }

    public function update(UpdateSemesterRequest $request, Semester $semester): JsonResponse
    {
        $this->authorize('manage', Semester::class);

        $updated = $this->structure->saveSemester($request->validated(), $request->user(), $request, $semester);

        return response()->json([
            'data' => $updated->loadCount(['assignments', 'schedules', 'publications']),
            'message' => 'Semestre actualizado com sucesso.',
        ]);
    }

    public function activate(Request $request, Semester $semester): JsonResponse
    {
        $this->authorize('manage', Semester::class);

        $activated = $this->structure->activateSemester($semester, $request->user(), $request);

        return response()->json([
            'data' => $activated->loadCount(['assignments', 'schedules', 'publications']),
            'message' => "Semestre «{$activated->name}» definido como semestre activo.",
        ]);
    }

    public function destroy(Request $request, Semester $semester): JsonResponse
    {
        $this->authorize('manage', Semester::class);

        $this->structure->deleteSemester($semester, $request->user(), $request);

        return response()->json([
            'message' => 'Semestre eliminado com sucesso.',
        ]);
    }
}
