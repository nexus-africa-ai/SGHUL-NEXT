<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Requests\Academic\StoreAcademicClassRequest;
use App\Http\Requests\Academic\UpdateAcademicClassRequest;
use App\Models\AcademicClass;
use App\Services\AcademicStructureService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AcademicClassController extends BaseApiController
{
    public function __construct(
        private readonly AcademicStructureService $structure,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', AcademicClass::class);
        $user = $request->user();

        $query = AcademicClass::query()
            ->with('course:id,code,name,department_id,duration_years')
            ->withCount(['assignments', 'schedules']);

        if ($user->role === UserRole::DIRECTOR) {
            $query->where('course_id', $user->course_id);
        } elseif ($courseId = $request->integer('course_id')) {
            $query->where('course_id', $courseId);
        }

        if ($regime = trim((string) $request->query('regime', ''))) {
            $query->where('regime', $regime);
        }

        if ($year = $request->integer('year')) {
            $query->where('year', $year);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where('code', 'like', "%{$search}%");
        }

        $perPage = min(100, max(5, $request->integer('per_page', 15)));
        $paginator = $query->orderBy('code')->paginate($perPage);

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

    public function store(StoreAcademicClassRequest $request): JsonResponse
    {
        $this->authorize('manage', AcademicClass::class);
        $user = $request->user();
        $validated = $request->validated();

        if ($user->role === UserRole::DIRECTOR && (int) $validated['course_id'] !== (int) $user->course_id) {
            abort(403, 'O Director de Curso apenas pode criar turmas no seu próprio curso.');
        }

        $academicClass = AcademicClass::create([
            'code' => strtoupper(trim($validated['code'])),
            'course_id' => (int) $validated['course_id'],
            'year' => (int) $validated['year'],
            'regime' => $validated['regime'],
            'student_count' => (int) $validated['student_count'],
        ]);

        $this->audit->record(
            'class.created',
            AcademicClass::class,
            $academicClass->id,
            null,
            $academicClass->only(['code', 'course_id', 'year', 'regime', 'student_count']),
            $user,
            $request
        );

        return response()->json([
            'data' => $academicClass->load('course:id,code,name,department_id,duration_years')->loadCount(['assignments', 'schedules']),
            'message' => 'Turma criada com sucesso.',
        ], 201);
    }

    public function show(AcademicClass $class): JsonResponse
    {
        $this->authorize('manage', $class);

        $class->load([
            'course:id,code,name,department_id,duration_years',
            'assignments' => fn ($q) => $q->with([
                'semester:id,name,is_active',
                'subject:id,code,name,weekly_hours',
                'teacher:id,code,name',
            ]),
        ])->loadCount(['assignments', 'schedules']);

        return response()->json(['data' => $class]);
    }

    public function update(UpdateAcademicClassRequest $request, AcademicClass $class): JsonResponse
    {
        $this->authorize('manage', $class);
        $user = $request->user();
        $validated = $request->validated();

        if ($user->role === UserRole::DIRECTOR && (int) $validated['course_id'] !== (int) $user->course_id) {
            abort(403, 'Não tem permissão para transferir a turma para outro curso.');
        }

        $old = $class->only(['code', 'course_id', 'year', 'regime', 'student_count']);
        $payload = [
            'code' => strtoupper(trim($validated['code'])),
            'course_id' => (int) $validated['course_id'],
            'year' => (int) $validated['year'],
            'regime' => $validated['regime'],
            'student_count' => (int) $validated['student_count'],
        ];

        $class->update($payload);

        $this->audit->record('class.updated', AcademicClass::class, $class->id, $old, $payload, $user, $request);

        return response()->json([
            'data' => $class->fresh('course:id,code,name,department_id,duration_years')->loadCount(['assignments', 'schedules']),
            'message' => 'Turma actualizada com sucesso.',
        ]);
    }

    public function destroy(Request $request, AcademicClass $class): JsonResponse
    {
        $this->authorize('manage', $class);
        $this->structure->ensureClassCanBeDeleted($class);

        $snapshot = $class->only(['code', 'course_id', 'year', 'regime']);
        $id = $class->id;
        $class->delete();

        $this->audit->record('class.deleted', AcademicClass::class, $id, $snapshot, null, $request->user(), $request);

        return response()->json([
            'message' => 'Turma eliminada com sucesso.',
        ]);
    }
}
