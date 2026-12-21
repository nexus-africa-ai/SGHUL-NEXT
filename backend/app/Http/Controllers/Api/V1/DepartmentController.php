<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Requests\Academic\StoreDepartmentRequest;
use App\Http\Requests\Academic\UpdateDepartmentRequest;
use App\Models\Department;
use App\Services\AcademicStructureService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DepartmentController extends BaseApiController
{
    public function __construct(
        private readonly AcademicStructureService $structure,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Department::class);
        $user = $request->user();

        $query = Department::query()
            ->withCount(['courses', 'teachers', 'subjects']);

        if ($user->role === UserRole::CHEFE) {
            $query->where('id', $user->department_id);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('name', 'like', "%{$search}%");
        }

        if ($request->has('is_active') && $request->query('is_active') !== '') {
            $query->where('is_active', filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        $perPage = min(100, max(5, $request->integer('per_page', 15)));
        $paginator = $query->orderBy('name')->paginate($perPage);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function store(StoreDepartmentRequest $request): JsonResponse
    {
        $this->authorize('manage', Department::class);
        $validated = $request->validated();

        $department = Department::create([
            'name' => trim($validated['name']),
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        $this->audit->record(
            'department.created',
            Department::class,
            $department->id,
            null,
            $department->only(['name', 'is_active']),
            $request->user(),
            $request
        );

        return response()->json([
            'data' => $department->loadCount(['courses', 'teachers', 'subjects']),
            'message' => 'Departamento criado com sucesso.',
        ], 201);
    }

    public function show(Department $department): JsonResponse
    {
        $this->authorize('view', $department);

        $department->load([
            'courses:id,code,name,department_id,duration_years,is_active',
            'teachers:id,code,name,email,phone,category,department_id',
            'subjects:id,code,name,department_id,course_id,weekly_hours,required_room_type',
        ])->loadCount(['courses', 'teachers', 'subjects']);

        return response()->json(['data' => $department]);
    }

    public function update(UpdateDepartmentRequest $request, Department $department): JsonResponse
    {
        $this->authorize('manage', Department::class);
        $validated = $request->validated();
        $old = $department->only(['name', 'is_active']);

        $payload = [
            'name' => trim($validated['name']),
            'is_active' => array_key_exists('is_active', $validated)
                ? (bool) $validated['is_active']
                : $department->is_active,
        ];

        $department->update($payload);

        $this->audit->record(
            'department.updated',
            Department::class,
            $department->id,
            $old,
            $payload,
            $request->user(),
            $request
        );

        return response()->json([
            'data' => $department->fresh()->loadCount(['courses', 'teachers', 'subjects']),
            'message' => 'Departamento actualizado com sucesso.',
        ]);
    }

    public function toggleActive(Request $request, Department $department): JsonResponse
    {
        $this->authorize('manage', Department::class);
        $isActive = $request->boolean('is_active', !$department->is_active);
        $updated = $this->structure->toggleDepartmentActive($department, $isActive, $request->user(), $request);

        return response()->json([
            'data' => $updated->loadCount(['courses', 'teachers', 'subjects']),
            'message' => $isActive ? 'Departamento activado com sucesso.' : 'Departamento desactivado com sucesso.',
        ]);
    }

    public function destroy(Request $request, Department $department): JsonResponse
    {
        $this->authorize('manage', Department::class);
        $this->structure->ensureDepartmentCanBeDeleted($department);

        $snapshot = $department->only(['name', 'is_active']);
        $id = $department->id;
        $department->delete();

        $this->audit->record('department.deleted', Department::class, $id, $snapshot, null, $request->user(), $request);

        return response()->json([
            'message' => 'Departamento eliminado com sucesso.',
        ]);
    }
}
