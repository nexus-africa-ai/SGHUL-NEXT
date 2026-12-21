<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Requests\Academic\StoreCourseRequest;
use App\Http\Requests\Academic\UpdateCourseRequest;
use App\Models\Course;
use App\Services\AcademicStructureService;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class CourseController extends BaseApiController
{
    public function __construct(
        private readonly AcademicStructureService $structure,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Course::class);
        $user = $request->user();

        $query = Course::query()
            ->with([
                'department:id,name',
                'directors:id,name,email,course_id',
            ])
            ->withCount(['classes', 'subjects']);

        if ($user->role === UserRole::DIRECTOR) {
            $query->where('id', $user->course_id);
        } elseif ($user->role === UserRole::CHEFE) {
            $query->where('department_id', $user->department_id);
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%");
            });
        }

        if ($departmentId = $request->integer('department_id')) {
            $query->where('department_id', $departmentId);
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

    public function store(StoreCourseRequest $request): JsonResponse
    {
        $this->authorize('manage', Course::class);
        $validated = $request->validated();

        $course = Course::create([
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'department_id' => (int) $validated['department_id'],
            'duration_years' => (int) $validated['duration_years'],
            'is_active' => array_key_exists('is_active', $validated) ? (bool) $validated['is_active'] : true,
        ]);

        $this->audit->record(
            'course.created',
            Course::class,
            $course->id,
            null,
            $course->only(['code', 'name', 'department_id', 'duration_years', 'is_active']),
            $request->user(),
            $request
        );

        return response()->json([
            'data' => $course->load(['department:id,name', 'directors:id,name,email,course_id'])->loadCount(['classes', 'subjects']),
            'message' => 'Curso criado com sucesso.',
        ], 201);
    }

    public function show(Course $course): JsonResponse
    {
        $this->authorize('view', $course);

        $course->load([
            'department:id,name',
            'directors:id,name,email,course_id',
            'classes:id,code,course_id,year,regime,student_count',
            'subjects:id,code,name,department_id,course_id,weekly_hours,required_room_type',
        ])->loadCount(['classes', 'subjects']);

        return response()->json(['data' => $course]);
    }

    public function update(UpdateCourseRequest $request, Course $course): JsonResponse
    {
        $this->authorize('manage', Course::class);
        $validated = $request->validated();
        $old = $course->only(['code', 'name', 'department_id', 'duration_years', 'is_active']);

        $payload = [
            'code' => strtoupper(trim($validated['code'])),
            'name' => trim($validated['name']),
            'department_id' => (int) $validated['department_id'],
            'duration_years' => (int) $validated['duration_years'],
            'is_active' => array_key_exists('is_active', $validated)
                ? (bool) $validated['is_active']
                : $course->is_active,
        ];

        $course->update($payload);

        $this->audit->record('course.updated', Course::class, $course->id, $old, $payload, $request->user(), $request);

        return response()->json([
            'data' => $course->fresh(['department:id,name', 'directors:id,name,email,course_id'])->loadCount(['classes', 'subjects']),
            'message' => 'Curso actualizado com sucesso.',
        ]);
    }

    public function destroy(Request $request, Course $course): JsonResponse
    {
        $this->authorize('manage', Course::class);
        $this->structure->ensureCourseCanBeDeleted($course);

        $snapshot = $course->only(['code', 'name', 'department_id']);
        $id = $course->id;
        $course->delete();

        $this->audit->record('course.deleted', Course::class, $id, $snapshot, null, $request->user(), $request);

        return response()->json([
            'message' => 'Curso eliminado com sucesso.',
        ]);
    }
}
