<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Requests\Academic\StoreTeacherRequest;
use App\Http\Requests\Academic\UpdateTeacherRequest;
use App\Models\Teacher;
use App\Services\AcademicStructureService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class TeacherController extends BaseApiController
{
    public function __construct(
        private readonly AcademicStructureService $structure,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Teacher::class);
        $user = $request->user();

        $query = Teacher::query()
            ->with('department:id,name')
            ->withCount(['assignments', 'schedules', 'unavailablePeriods']);

        if ($user->role === UserRole::CHEFE) {
            $query->where('department_id', $user->department_id);
        } elseif ($departmentId = $request->integer('department_id')) {
            $query->where('department_id', $departmentId);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%")
                    ->orWhere('category', 'like', "%{$search}%");
            });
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

    public function availabilityOptions(Request $request): JsonResponse
    {
        $user = $request->user();

        $query = Teacher::query()
            ->with('department:id,name')
            ->orderBy('name');

        if ($user->role === UserRole::CHEFE) {
            $query->where(function ($q) use ($user) {
                $q->where('department_id', $user->department_id);
                if ($user->teacher_id) {
                    $q->orWhere('id', $user->teacher_id);
                }
            });
        } elseif ($user->role !== UserRole::ADMIN) {
            if ($user->teacher_id) {
                $query->where('id', $user->teacher_id);
            } else {
                $query->whereRaw('1 = 0');
            }
        }

        return response()->json([
            'data' => $query->get(['id', 'code', 'name', 'department_id']),
        ]);
    }

    public function store(StoreTeacherRequest $request): JsonResponse
    {
        $this->authorize('manage', Teacher::class);
        $user = $request->user();
        $validated = $request->validated();

        if ($user->role === UserRole::CHEFE && (int) $validated['department_id'] !== (int) $user->department_id) {
            abort(403, 'O Chefe de Departamento apenas pode registar docentes no seu departamento.');
        }

        $teacher = Teacher::create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'phone' => !empty($validated['phone']) ? trim($validated['phone']) : null,
            'email' => !empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'category' => !empty($validated['category']) ? trim($validated['category']) : null,
            'department_id' => (int) $validated['department_id'],
        ]);

        $this->audit->record(
            'teacher.created',
            Teacher::class,
            $teacher->id,
            null,
            $teacher->only(['code', 'name', 'department_id', 'email', 'category']),
            $user,
            $request
        );

        return response()->json([
            'data' => $teacher->load('department:id,name')->loadCount(['assignments', 'schedules', 'unavailablePeriods']),
            'message' => 'Docente registado com sucesso.',
        ], 201);
    }

    public function show(Teacher $teacher): JsonResponse
    {
        $this->authorize('manage', $teacher);

        $teacher->load([
            'department:id,name',
            'assignments' => fn ($q) => $q->with([
                'semester:id,name,is_active',
                'academicClass:id,code,year,regime,course_id',
                'academicClass.course:id,code,name',
                'subject:id,code,name,weekly_hours',
            ]),
            'schedules' => fn ($q) => $q->with([
                'semester:id,name,is_active',
                'period:id,day_of_week,start_time,end_time,regime',
                'room:id,code,name',
                'academicClass:id,code',
                'assignment.subject:id,code,name',
            ]),
            'unavailablePeriods:id,day_of_week,start_time,end_time,regime',
        ])->loadCount(['assignments', 'schedules', 'unavailablePeriods']);

        return response()->json(['data' => $teacher]);
    }

    public function update(UpdateTeacherRequest $request, Teacher $teacher): JsonResponse
    {
        $this->authorize('manage', $teacher);
        $user = $request->user();
        $validated = $request->validated();

        if ($user->role === UserRole::CHEFE && (int) $validated['department_id'] !== (int) $user->department_id) {
            abort(403, 'Não tem permissão para transferir o docente para outro departamento.');
        }

        $old = $teacher->only(['code', 'name', 'phone', 'email', 'category', 'department_id']);
        $payload = [
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'phone' => !empty($validated['phone']) ? trim($validated['phone']) : null,
            'email' => !empty($validated['email']) ? strtolower(trim($validated['email'])) : null,
            'category' => !empty($validated['category']) ? trim($validated['category']) : null,
            'department_id' => (int) $validated['department_id'],
        ];

        $teacher->update($payload);

        $this->audit->record('teacher.updated', Teacher::class, $teacher->id, $old, $payload, $user, $request);

        return response()->json([
            'data' => $teacher->fresh('department:id,name')->loadCount(['assignments', 'schedules', 'unavailablePeriods']),
            'message' => 'Dados do docente actualizados com sucesso.',
        ]);
    }

    public function destroy(Request $request, Teacher $teacher): JsonResponse
    {
        $this->authorize('manage', $teacher);
        $this->structure->ensureTeacherCanBeDeleted($teacher);

        $snapshot = $teacher->only(['code', 'name', 'department_id']);
        $id = $teacher->id;
        $teacher->delete();

        $this->audit->record('teacher.deleted', Teacher::class, $id, $snapshot, null, $request->user(), $request);

        return response()->json([
            'message' => 'Docente eliminado com sucesso.',
        ]);
    }
}
