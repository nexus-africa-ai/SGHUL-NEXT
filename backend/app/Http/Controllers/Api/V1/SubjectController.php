<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Requests\Academic\StoreSubjectRequest;
use App\Http\Requests\Academic\UpdateSubjectRequest;
use App\Models\Subject;
use App\Services\AcademicStructureService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SubjectController extends BaseApiController
{
    public function __construct(
        private readonly AcademicStructureService $structure,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Subject::class);
        $user = $request->user();

        $query = Subject::query()
            ->with(['department:id,name', 'course:id,code,name'])
            ->withCount('assignments');

        if ($user->role === UserRole::CHEFE) {
            $query->where('department_id', $user->department_id);
        } elseif ($departmentId = $request->integer('department_id')) {
            $query->where('department_id', $departmentId);
        }

        if ($courseId = $request->integer('course_id')) {
            $query->where('course_id', $courseId);
        }

        if ($roomType = trim((string) $request->query('required_room_type', ''))) {
            $query->where('required_room_type', $roomType);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%");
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

    public function store(StoreSubjectRequest $request): JsonResponse
    {
        $this->authorize('manage', Subject::class);
        $user = $request->user();
        $validated = $request->validated();

        if ($user->role === UserRole::CHEFE && (int) $validated['department_id'] !== (int) $user->department_id) {
            abort(403, 'O Chefe de Departamento apenas pode criar disciplinas do seu departamento.');
        }

        $subject = Subject::create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'department_id' => (int) $validated['department_id'],
            'course_id' => !empty($validated['course_id']) ? (int) $validated['course_id'] : null,
            'weekly_hours' => (int) $validated['weekly_hours'],
            'required_room_type' => $validated['required_room_type'],
        ]);

        $this->audit->record(
            'subject.created',
            Subject::class,
            $subject->id,
            null,
            $subject->only(['code', 'name', 'department_id', 'course_id', 'weekly_hours', 'required_room_type']),
            $user,
            $request
        );

        return response()->json([
            'data' => $subject->load(['department:id,name', 'course:id,code,name'])->loadCount('assignments'),
            'message' => 'Disciplina criada com sucesso.',
        ], 201);
    }

    public function show(Subject $subject): JsonResponse
    {
        $this->authorize('manage', $subject);

        return response()->json([
            'data' => $subject->load(['department:id,name', 'course:id,code,name'])->loadCount('assignments'),
        ]);
    }

    public function update(UpdateSubjectRequest $request, Subject $subject): JsonResponse
    {
        $this->authorize('manage', $subject);
        $user = $request->user();
        $validated = $request->validated();

        if ($user->role === UserRole::CHEFE && (int) $validated['department_id'] !== (int) $user->department_id) {
            abort(403, 'Não tem permissão para mover a disciplina para outro departamento.');
        }

        $old = $subject->only(['code', 'name', 'department_id', 'course_id', 'weekly_hours', 'required_room_type']);
        $payload = [
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'department_id' => (int) $validated['department_id'],
            'course_id' => !empty($validated['course_id']) ? (int) $validated['course_id'] : null,
            'weekly_hours' => (int) $validated['weekly_hours'],
            'required_room_type' => $validated['required_room_type'],
        ];

        $subject->update($payload);

        $this->audit->record('subject.updated', Subject::class, $subject->id, $old, $payload, $user, $request);

        return response()->json([
            'data' => $subject->fresh(['department:id,name', 'course:id,code,name'])->loadCount('assignments'),
            'message' => 'Disciplina actualizada com sucesso.',
        ]);
    }

    public function destroy(Request $request, Subject $subject): JsonResponse
    {
        $this->authorize('manage', $subject);
        $this->structure->ensureSubjectCanBeDeleted($subject);

        $snapshot = $subject->only(['code', 'name', 'department_id']);
        $id = $subject->id;
        $subject->delete();

        $this->audit->record('subject.deleted', Subject::class, $id, $snapshot, null, $request->user(), $request);

        return response()->json([
            'message' => 'Disciplina eliminada com sucesso.',
        ]);
    }
}
