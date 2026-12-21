<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\UserRole;
use App\Http\Requests\Academic\AssignTeacherRequest;
use App\Http\Requests\Academic\StoreAssignmentRequest;
use App\Http\Requests\Academic\UpdateAssignmentRequest;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Services\AssignmentService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class AssignmentController extends BaseApiController
{
    public function __construct(private readonly AssignmentService $assignments)
    {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Assignment::class);
        $user = $request->user();

        $query = Assignment::query()
            ->with([
                'semester:id,name,is_active',
                'academicClass:id,code,course_id,year,regime,student_count',
                'academicClass.course:id,code,name',
                'subject:id,code,name,department_id,weekly_hours,required_room_type',
                'subject.department:id,name',
                'teacher:id,code,name,department_id',
            ])
            ->withCount('schedules');

        if ($user->role === UserRole::DIRECTOR) {
            $query->whereHas('academicClass', fn ($q) => $q->where('course_id', $user->course_id));
        } elseif ($user->role === UserRole::CHEFE) {
            $query->whereHas('subject', fn ($q) => $q->where('department_id', $user->department_id));
        }

        if ($semesterId = $request->integer('semester_id')) {
            $query->where('semester_id', $semesterId);
        }

        if ($classId = $request->integer('academic_class_id')) {
            $query->where('academic_class_id', $classId);
        }

        if ($request->boolean('unassigned_only')) {
            $query->whereNull('teacher_id');
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->whereHas('subject', fn ($sq) => $sq->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%"))
                    ->orWhereHas('academicClass', fn ($cq) => $cq->where('code', 'like', "%{$search}%"))
                    ->orWhereHas('teacher', fn ($tq) => $tq->where('name', 'like', "%{$search}%"));
            });
        }

        $perPage = min(100, max(5, $request->integer('per_page', 20)));
        $paginator = $query
            ->orderByDesc('semester_id')
            ->orderBy('academic_class_id')
            ->orderBy('id')
            ->paginate($perPage);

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

    public function options(Request $request): JsonResponse
    {
        $this->authorize('viewAny', Assignment::class);
        $user = $request->user();

        $semesters = Semester::query()
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get(['id', 'name', 'academic_year', 'is_active']);

        $classesQuery = AcademicClass::query()
            ->with('course:id,code,name')
            ->orderBy('code');

        if ($user->role === UserRole::DIRECTOR) {
            $classesQuery->where('course_id', $user->course_id);
        }

        $subjectsQuery = Subject::query()
            ->with('department:id,name')
            ->orderBy('name');

        if ($user->role === UserRole::CHEFE) {
            $subjectsQuery->where('department_id', $user->department_id);
        }

        $teachersQuery = Teacher::query()
            ->with('department:id,name')
            ->orderBy('name');

        if ($user->role === UserRole::CHEFE) {
            $teachersQuery->where('department_id', $user->department_id);
        } elseif ($user->role === UserRole::DIRECTOR) {
            $teachersQuery->whereRaw('1 = 0');
        }

        return response()->json([
            'data' => [
                'semesters' => $semesters,
                'classes' => $classesQuery->get(['id', 'code', 'course_id', 'year', 'regime']),
                'subjects' => $subjectsQuery->get(['id', 'code', 'name', 'department_id', 'course_id', 'weekly_hours']),
                'teachers' => $teachersQuery->get(['id', 'code', 'name', 'department_id']),
            ],
        ]);
    }

    public function store(StoreAssignmentRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $academicClass = AcademicClass::query()->findOrFail((int) $validated['academic_class_id']);

        $this->authorize('managePlan', $academicClass);

        if ($request->user()->role !== UserRole::ADMIN) {
            unset($validated['teacher_id']);
        }

        $created = $this->assignments->createPlanItem($validated, $request->user(), $request);

        return response()->json([
            'data' => $created->loadCount('schedules'),
            'message' => 'Disciplina adicionada ao plano da turma.',
        ], 201);
    }

    public function update(UpdateAssignmentRequest $request, Assignment $assignment): JsonResponse
    {
        $assignment->loadMissing('academicClass');
        $this->authorize('managePlan', $assignment->academicClass);

        $updated = $this->assignments->updatePlanItem($assignment, $request->validated(), $request->user(), $request);

        return response()->json([
            'data' => $updated->loadCount('schedules'),
            'message' => 'Carga semanal actualizada com sucesso.',
        ]);
    }

    public function destroy(Request $request, Assignment $assignment): JsonResponse
    {
        $assignment->loadMissing('academicClass');
        $this->authorize('managePlan', $assignment->academicClass);

        $this->assignments->deletePlanItem($assignment, $request->user(), $request);

        return response()->json([
            'message' => 'Atribuição removida do plano curricular.',
        ]);
    }

    public function assignTeacher(AssignTeacherRequest $request, Assignment $assignment): JsonResponse
    {
        $teacherId = $request->input('teacher_id');
        $teacher = $teacherId ? Teacher::query()->findOrFail((int) $teacherId) : null;

        $this->authorize('assignTeacher', [$assignment, $teacher]);

        $updated = $this->assignments->assignTeacher(
            $assignment,
            $teacher?->id,
            $request->user(),
            $request
        );

        return response()->json([
            'data' => $updated->loadCount('schedules'),
            'message' => $teacher
                ? "Docente {$teacher->name} afecto à disciplina com sucesso."
                : 'Afectação docente removida com sucesso.',
        ]);
    }
}
