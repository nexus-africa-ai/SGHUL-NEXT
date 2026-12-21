<?php

namespace App\Services;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherUnavailability;
use App\Models\User;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    private const DAY_LABELS = [
        0 => 'Segunda',
        1 => 'Terça',
        2 => 'Quarta',
        3 => 'Quinta',
        4 => 'Sexta',
        5 => 'Sábado',
    ];

    public function summary(User $user, ?int $semesterId = null): array
    {
        $semesters = Semester::query()
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get(['id', 'name', 'is_active']);

        $activeSemester = $semesterId
            ? $semesters->firstWhere('id', $semesterId)
            : ($semesters->firstWhere('is_active', true) ?? $semesters->first());

        $targetSemesterId = $activeSemester?->id;

        $user->loadMissing(['course:id,code,name', 'department:id,name', 'teacher:id,code,name']);

        return match ($user->role) {
            UserRole::ADMIN => $this->buildGlobalSummary($user, $semesters, $activeSemester, $targetSemesterId, includeDrafts: true),
            UserRole::DIRECCAO => $this->buildGlobalSummary($user, $semesters, $activeSemester, $targetSemesterId, includeDrafts: true),
            UserRole::DIRECTOR => $this->buildDirectorSummary($user, $semesters, $activeSemester, $targetSemesterId),
            UserRole::CHEFE => $this->buildChefeSummary($user, $semesters, $activeSemester, $targetSemesterId),
            UserRole::SECRETARIA => $this->buildSecretariaSummary($user, $semesters, $activeSemester, $targetSemesterId),
            UserRole::DOCENTE => $this->buildDocenteSummary($user, $semesters, $activeSemester, $targetSemesterId),
        };
    }

    public function charts(User $user, ?int $semesterId = null): array
    {
        $semester = $semesterId
            ? Semester::query()->find($semesterId)
            : (Semester::query()->where('is_active', true)->first() ?? Semester::query()->orderByDesc('id')->first());

        $targetSemesterId = $semester?->id;

        return [
            'semester_id' => $targetSemesterId,
            'publications_by_status' => $this->publicationsByStatus($user, $targetSemesterId),
            'lessons_by_day' => $this->lessonsByDay($user, $targetSemesterId),
            'room_occupancy_by_type' => $this->roomOccupancyByType($user, $targetSemesterId),
            'lessons_by_regime' => $this->lessonsByRegime($user, $targetSemesterId),
        ];
    }

    private function buildGlobalSummary(
        User $user,
        $semesters,
        ?Semester $activeSemester,
        ?int $semesterId,
        bool $includeDrafts
    ): array {
        $roomsTotal = Room::query()->count();
        $periodsTotal = Period::query()->count();

        $pubCounts = $this->publicationStatusCounts($semesterId);
        $scheduledLessons = $semesterId ? Schedule::query()->where('semester_id', $semesterId)->count() : 0;
        $assignedTarget = $semesterId ? (int) Assignment::query()->where('semester_id', $semesterId)->sum('weekly_lessons') : 0;

        $occupancyRate = $this->calculateOccupancyRate($scheduledLessons, $roomsTotal, $periodsTotal);

        $recentPublications = $this->fetchRecentPublications($semesterId, null, $includeDrafts ? null : [PublicationStatus::PUBLISHED->value]);

        return [
            'role' => $user->role->value,
            'scope' => [
                'type' => $user->role === UserRole::ADMIN ? 'global' : 'institutional_readonly',
                'label' => $user->role === UserRole::ADMIN
                    ? 'Visão Global do Sistema'
                    : 'Indicadores Institucionais da Direcção',
                'course' => null,
                'department' => null,
                'teacher' => null,
            ],
            'active_semester' => $activeSemester,
            'semesters' => $semesters->values(),
            'kpis' => [
                'teachers_total' => Teacher::query()->count(),
                'courses_total' => Course::query()->count(),
                'classes_total' => AcademicClass::query()->count(),
                'subjects_total' => Subject::query()->count(),
                'rooms_total' => $roomsTotal,
                'periods_total' => $periodsTotal,
                'semesters_total' => $semesters->count(),
                'published_schedules_count' => $pubCounts[PublicationStatus::PUBLISHED->value] ?? 0,
                'draft_schedules_count' => $pubCounts[PublicationStatus::DRAFT->value] ?? 0,
                'pending_approval_count' => ($pubCounts[PublicationStatus::IN_VALIDATION->value] ?? 0)
                    + ($pubCounts[PublicationStatus::APPROVED->value] ?? 0),
                'scheduled_lessons_count' => $scheduledLessons,
                'assigned_lessons_target' => $assignedTarget,
                'room_occupancy_rate' => $occupancyRate,
                'teacher_unavailability_count' => null,
            ],
            'recent_publications' => $recentPublications,
            'upcoming_lessons' => [],
        ];
    }

    private function buildDirectorSummary(
        User $user,
        $semesters,
        ?Semester $activeSemester,
        ?int $semesterId
    ): array {
        $courseId = $user->course_id;
        $classIds = $courseId
            ? AcademicClass::query()->where('course_id', $courseId)->pluck('id')
            : collect();

        $pubCounts = $courseId
            ? $this->publicationStatusCounts($semesterId, [$courseId])
            : [];

        $assignmentsQuery = Assignment::query()
            ->when($semesterId, fn ($q) => $q->where('semester_id', $semesterId))
            ->whereIn('academic_class_id', $classIds->isEmpty() ? [-1] : $classIds);

        $teachersTotal = (clone $assignmentsQuery)->whereNotNull('teacher_id')->distinct('teacher_id')->count('teacher_id');
        $subjectsTotal = (clone $assignmentsQuery)->distinct('subject_id')->count('subject_id');
        $assignedTarget = (int) (clone $assignmentsQuery)->sum('weekly_lessons');

        $schedulesQuery = Schedule::query()
            ->when($semesterId, fn ($q) => $q->where('semester_id', $semesterId))
            ->whereIn('academic_class_id', $classIds->isEmpty() ? [-1] : $classIds);

        $scheduledLessons = (clone $schedulesQuery)->count();
        $roomsTotal = Room::query()->count();
        $periodsTotal = Period::query()->count();
        $occupancyRate = $this->calculateOccupancyRate($scheduledLessons, $roomsTotal, $periodsTotal);

        return [
            'role' => $user->role->value,
            'scope' => [
                'type' => 'course',
                'label' => $user->course ? "Curso: {$user->course->code} · {$user->course->name}" : 'Director de Curso (sem curso vinculado)',
                'course' => $user->course,
                'department' => null,
                'teacher' => $user->teacher,
            ],
            'active_semester' => $activeSemester,
            'semesters' => $semesters->values(),
            'kpis' => [
                'teachers_total' => $teachersTotal,
                'courses_total' => $courseId ? 1 : 0,
                'classes_total' => $classIds->count(),
                'subjects_total' => $subjectsTotal,
                'rooms_total' => $roomsTotal,
                'periods_total' => $periodsTotal,
                'semesters_total' => $semesters->count(),
                'published_schedules_count' => $pubCounts[PublicationStatus::PUBLISHED->value] ?? 0,
                'draft_schedules_count' => $pubCounts[PublicationStatus::DRAFT->value] ?? 0,
                'pending_approval_count' => ($pubCounts[PublicationStatus::IN_VALIDATION->value] ?? 0)
                    + ($pubCounts[PublicationStatus::APPROVED->value] ?? 0),
                'scheduled_lessons_count' => $scheduledLessons,
                'assigned_lessons_target' => $assignedTarget,
                'room_occupancy_rate' => $occupancyRate,
                'teacher_unavailability_count' => $user->teacher_id
                    ? TeacherUnavailability::query()->where('teacher_id', $user->teacher_id)->count()
                    : null,
            ],
            'recent_publications' => $courseId ? $this->fetchRecentPublications($semesterId, [$courseId]) : [],
            'upcoming_lessons' => [],
        ];
    }

    private function buildChefeSummary(
        User $user,
        $semesters,
        ?Semester $activeSemester,
        ?int $semesterId
    ): array {
        $departmentId = $user->department_id;
        $courseIds = $departmentId
            ? Course::query()->where('department_id', $departmentId)->pluck('id')
            : collect();
        $classIds = $courseIds->isNotEmpty()
            ? AcademicClass::query()->whereIn('course_id', $courseIds)->pluck('id')
            : collect();
        $teacherIds = $departmentId
            ? Teacher::query()->where('department_id', $departmentId)->pluck('id')
            : collect();

        $pubCounts = $courseIds->isNotEmpty()
            ? $this->publicationStatusCounts($semesterId, $courseIds->all())
            : [];

        $scheduledLessons = ($semesterId && $teacherIds->isNotEmpty())
            ? Schedule::query()
                ->where('semester_id', $semesterId)
                ->whereIn('teacher_id', $teacherIds)
                ->count()
            : 0;

        $assignedTarget = ($semesterId && $teacherIds->isNotEmpty())
            ? (int) Assignment::query()
                ->where('semester_id', $semesterId)
                ->whereIn('teacher_id', $teacherIds)
                ->sum('weekly_lessons')
            : 0;

        $unavailabilityCount = $teacherIds->isNotEmpty()
            ? TeacherUnavailability::query()->whereIn('teacher_id', $teacherIds)->count()
            : 0;

        return [
            'role' => $user->role->value,
            'scope' => [
                'type' => 'department',
                'label' => $user->department ? "Departamento: {$user->department->name}" : 'Chefe de Departamento (sem departamento vinculado)',
                'course' => null,
                'department' => $user->department,
                'teacher' => $user->teacher,
            ],
            'active_semester' => $activeSemester,
            'semesters' => $semesters->values(),
            'kpis' => [
                'teachers_total' => $teacherIds->count(),
                'courses_total' => $courseIds->count(),
                'classes_total' => $classIds->count(),
                'subjects_total' => $departmentId ? Subject::query()->where('department_id', $departmentId)->count() : 0,
                'rooms_total' => Room::query()->count(),
                'periods_total' => Period::query()->count(),
                'semesters_total' => $semesters->count(),
                'published_schedules_count' => $pubCounts[PublicationStatus::PUBLISHED->value] ?? 0,
                'draft_schedules_count' => $pubCounts[PublicationStatus::DRAFT->value] ?? 0,
                'pending_approval_count' => ($pubCounts[PublicationStatus::IN_VALIDATION->value] ?? 0)
                    + ($pubCounts[PublicationStatus::APPROVED->value] ?? 0),
                'scheduled_lessons_count' => $scheduledLessons,
                'assigned_lessons_target' => $assignedTarget,
                'room_occupancy_rate' => null,
                'teacher_unavailability_count' => $unavailabilityCount,
            ],
            'recent_publications' => $courseIds->isNotEmpty()
                ? $this->fetchRecentPublications($semesterId, $courseIds->all())
                : [],
            'upcoming_lessons' => [],
        ];
    }

    private function buildSecretariaSummary(
        User $user,
        $semesters,
        ?Semester $activeSemester,
        ?int $semesterId
    ): array {
        $roomsTotal = Room::query()->count();
        $periodsTotal = Period::query()->count();

        $publishedCourseIds = $semesterId
            ? SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id')
            : collect();

        $publishedClassIds = $publishedCourseIds->isNotEmpty()
            ? AcademicClass::query()->whereIn('course_id', $publishedCourseIds)->pluck('id')
            : collect();

        $publishedLessons = ($semesterId && $publishedClassIds->isNotEmpty())
            ? Schedule::query()
                ->where('semester_id', $semesterId)
                ->whereIn('academic_class_id', $publishedClassIds)
                ->count()
            : 0;

        $occupancyRate = $this->calculateOccupancyRate($publishedLessons, $roomsTotal, $periodsTotal);

        return [
            'role' => $user->role->value,
            'scope' => [
                'type' => 'academic_ops',
                'label' => 'Registo Académico · Salas, Períodos e Publicações',
                'course' => null,
                'department' => null,
                'teacher' => null,
            ],
            'active_semester' => $activeSemester,
            'semesters' => $semesters->values(),
            'kpis' => [
                'teachers_total' => Teacher::query()->count(),
                'courses_total' => Course::query()->count(),
                'classes_total' => AcademicClass::query()->count(),
                'subjects_total' => Subject::query()->count(),
                'rooms_total' => $roomsTotal,
                'periods_total' => $periodsTotal,
                'semesters_total' => $semesters->count(),
                'published_schedules_count' => $publishedCourseIds->count(),
                'draft_schedules_count' => 0,
                'pending_approval_count' => 0,
                'scheduled_lessons_count' => $publishedLessons,
                'assigned_lessons_target' => 0,
                'room_occupancy_rate' => $occupancyRate,
                'teacher_unavailability_count' => null,
            ],
            'recent_publications' => $this->fetchRecentPublications($semesterId, null, [PublicationStatus::PUBLISHED->value]),
            'upcoming_lessons' => [],
        ];
    }

    private function buildDocenteSummary(
        User $user,
        $semesters,
        ?Semester $activeSemester,
        ?int $semesterId
    ): array {
        $teacherId = $user->teacher_id;

        $publishedCourseIds = $semesterId
            ? SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id')
            : collect();

        $publishedLessonsQuery = Schedule::query()
            ->where('schedules.semester_id', $semesterId ?? -1)
            ->where('schedules.teacher_id', $teacherId ?? -1)
            ->join('classes', 'classes.id', '=', 'schedules.academic_class_id')
            ->whereIn('classes.course_id', $publishedCourseIds->isEmpty() ? [-1] : $publishedCourseIds);

        $scheduledLessonsCount = ($teacherId && $semesterId) ? (clone $publishedLessonsQuery)->count() : 0;
        $classesTotal = ($teacherId && $semesterId) ? (clone $publishedLessonsQuery)->distinct('schedules.academic_class_id')->count('schedules.academic_class_id') : 0;
        $roomsTotal = ($teacherId && $semesterId) ? (clone $publishedLessonsQuery)->distinct('schedules.room_id')->count('schedules.room_id') : 0;
        $coursesTotal = ($teacherId && $semesterId) ? (clone $publishedLessonsQuery)->distinct('classes.course_id')->count('classes.course_id') : 0;

        $subjectsTotal = ($teacherId && $semesterId)
            ? (clone $publishedLessonsQuery)
                ->join('assignments', 'assignments.id', '=', 'schedules.assignment_id')
                ->distinct('assignments.subject_id')
                ->count('assignments.subject_id')
            : 0;

        $unavailabilityCount = $teacherId
            ? TeacherUnavailability::query()->where('teacher_id', $teacherId)->count()
            : 0;

        $upcomingLessons = ($teacherId && $semesterId && $publishedCourseIds->isNotEmpty())
            ? Schedule::query()
                ->where('schedules.semester_id', $semesterId)
                ->where('schedules.teacher_id', $teacherId)
                ->join('classes', 'classes.id', '=', 'schedules.academic_class_id')
                ->whereIn('classes.course_id', $publishedCourseIds)
                ->join('assignments', 'assignments.id', '=', 'schedules.assignment_id')
                ->join('subjects', 'subjects.id', '=', 'assignments.subject_id')
                ->join('rooms', 'rooms.id', '=', 'schedules.room_id')
                ->join('periods', 'periods.id', '=', 'schedules.period_id')
                ->orderBy('periods.day_of_week')
                ->orderBy('periods.start_time')
                ->limit(12)
                ->get([
                    'schedules.id',
                    'subjects.name as subject_name',
                    'classes.code as class_code',
                    'rooms.code as room_code',
                    'periods.day_of_week',
                    'periods.start_time',
                    'periods.end_time',
                    'periods.regime',
                ])
                ->toArray()
            : [];

        return [
            'role' => $user->role->value,
            'scope' => [
                'type' => 'teacher',
                'label' => $user->teacher ? "Docente: {$user->teacher->code} · {$user->teacher->name}" : 'Docente (sem ficha vinculada)',
                'course' => null,
                'department' => null,
                'teacher' => $user->teacher,
            ],
            'active_semester' => $activeSemester,
            'semesters' => $semesters->values(),
            'kpis' => [
                'teachers_total' => $teacherId ? 1 : 0,
                'courses_total' => $coursesTotal,
                'classes_total' => $classesTotal,
                'subjects_total' => $subjectsTotal,
                'rooms_total' => $roomsTotal,
                'periods_total' => Period::query()->count(),
                'semesters_total' => $semesters->count(),
                'published_schedules_count' => $coursesTotal,
                'draft_schedules_count' => 0,
                'pending_approval_count' => 0,
                'scheduled_lessons_count' => $scheduledLessonsCount,
                'assigned_lessons_target' => $scheduledLessonsCount,
                'room_occupancy_rate' => null,
                'teacher_unavailability_count' => $unavailabilityCount,
            ],
            'recent_publications' => [],
            'upcoming_lessons' => $upcomingLessons,
        ];
    }

    private function publicationStatusCounts(?int $semesterId, ?array $courseIds = null): array
    {
        if (!$semesterId) {
            return [];
        }

        return SchedulePublication::query()
            ->where('semester_id', $semesterId)
            ->when($courseIds !== null, fn ($q) => $q->whereIn('course_id', $courseIds ?: [-1]))
            ->select('status', DB::raw('COUNT(*) as total'))
            ->groupBy('status')
            ->pluck('total', 'status')
            ->map(fn ($v) => (int) $v)
            ->all();
    }

    private function fetchRecentPublications(
        ?int $semesterId,
        ?array $courseIds = null,
        ?array $statuses = null
    ): array {
        return SchedulePublication::query()
            ->with(['course:id,code,name', 'semester:id,name'])
            ->when($semesterId, fn ($q) => $q->where('semester_id', $semesterId))
            ->when($courseIds !== null, fn ($q) => $q->whereIn('course_id', $courseIds ?: [-1]))
            ->when($statuses !== null, fn ($q) => $q->whereIn('status', $statuses))
            ->orderByDesc('updated_at')
            ->limit(8)
            ->get()
            ->map(fn (SchedulePublication $pub) => [
                'id' => $pub->id,
                'course_id' => $pub->course_id,
                'course_code' => $pub->course?->code ?? '',
                'course_name' => $pub->course?->name ?? '',
                'semester_name' => $pub->semester?->name ?? '',
                'status' => $pub->status->value,
                'updated_at' => $pub->updated_at?->toIso8601String(),
            ])
            ->values()
            ->all();
    }

    private function publicationsByStatus(User $user, ?int $semesterId): array
    {
        if (!$semesterId || $user->role === UserRole::DOCENTE) {
            return [];
        }

        $courseIds = null;
        if ($user->role === UserRole::DIRECTOR) {
            $courseIds = $user->course_id ? [$user->course_id] : [-1];
        } elseif ($user->role === UserRole::CHEFE) {
            $courseIds = $user->department_id
                ? (Course::query()->where('department_id', $user->department_id)->pluck('id')->all() ?: [-1])
                : [-1];
        }

        $counts = $this->publicationStatusCounts($semesterId, $courseIds);

        $labels = [
            PublicationStatus::DRAFT->value => 'Rascunho',
            PublicationStatus::IN_VALIDATION->value => 'Em validação',
            PublicationStatus::APPROVED->value => 'Aprovado',
            PublicationStatus::PUBLISHED->value => 'Publicado',
            PublicationStatus::ARCHIVED->value => 'Arquivado',
        ];

        $allowedStatuses = $user->role === UserRole::SECRETARIA
            ? [PublicationStatus::PUBLISHED->value]
            : PublicationStatus::values();

        return collect($allowedStatuses)
            ->map(fn (string $status) => [
                'status' => $status,
                'label' => $labels[$status] ?? $status,
                'count' => $counts[$status] ?? 0,
            ])
            ->values()
            ->all();
    }

    private function lessonsByDay(User $user, ?int $semesterId): array
    {
        if (!$semesterId) {
            return [];
        }

        $query = $this->scopedScheduleQuery($user, $semesterId)
            ->join('periods', 'periods.id', '=', 'schedules.period_id')
            ->select('periods.day_of_week', DB::raw('COUNT(*) as total'))
            ->groupBy('periods.day_of_week')
            ->pluck('total', 'periods.day_of_week');

        $rows = [];
        foreach (self::DAY_LABELS as $dayIndex => $dayLabel) {
            $rows[] = [
                'day_of_week' => $dayIndex,
                'day' => $dayLabel,
                'lessons' => (int) ($query[$dayIndex] ?? 0),
            ];
        }

        return $rows;
    }

    private function roomOccupancyByType(User $user, ?int $semesterId): array
    {
        if (!$semesterId || $user->role === UserRole::DOCENTE) {
            return [];
        }

        $periodsTotal = Period::query()->count();
        if ($periodsTotal === 0) {
            return [];
        }

        $roomsByType = Room::query()
            ->select('type', DB::raw('COUNT(*) as total'))
            ->groupBy('type')
            ->pluck('total', 'type');

        $occupiedByType = $this->scopedScheduleQuery($user, $semesterId)
            ->join('rooms', 'rooms.id', '=', 'schedules.room_id')
            ->select('rooms.type', DB::raw('COUNT(*) as total'))
            ->groupBy('rooms.type')
            ->pluck('total', 'rooms.type');

        return collect(RoomType::values())
            ->map(function (string $type) use ($roomsByType, $occupiedByType, $periodsTotal) {
                $roomsCount = (int) ($roomsByType[$type] ?? 0);
                $occupied = (int) ($occupiedByType[$type] ?? 0);
                $totalSlots = $roomsCount * $periodsTotal;

                return [
                    'type' => $type,
                    'rooms' => $roomsCount,
                    'occupied_slots' => $occupied,
                    'total_slots' => $totalSlots,
                    'occupancy_rate' => $totalSlots > 0 ? round(($occupied / $totalSlots) * 100, 1) : 0.0,
                ];
            })
            ->values()
            ->all();
    }

    private function lessonsByRegime(User $user, ?int $semesterId): array
    {
        if (!$semesterId) {
            return [];
        }

        $counts = $this->scopedScheduleQuery($user, $semesterId)
            ->join('periods', 'periods.id', '=', 'schedules.period_id')
            ->select('periods.regime', DB::raw('COUNT(*) as total'))
            ->groupBy('periods.regime')
            ->pluck('total', 'periods.regime');

        return [
            [
                'regime' => Regime::LABORAL->value,
                'label' => 'Laboral',
                'lessons' => (int) ($counts[Regime::LABORAL->value] ?? 0),
            ],
            [
                'regime' => Regime::POS_LABORAL->value,
                'label' => 'Pós-laboral',
                'lessons' => (int) ($counts[Regime::POS_LABORAL->value] ?? 0),
            ],
        ];
    }

    private function scopedScheduleQuery(User $user, int $semesterId)
    {
        $query = Schedule::query()->where('schedules.semester_id', $semesterId);

        if ($user->role === UserRole::DIRECTOR) {
            $classIds = $user->course_id
                ? AcademicClass::query()->where('course_id', $user->course_id)->pluck('id')->all()
                : [];
            $query->whereIn('schedules.academic_class_id', $classIds ?: [-1]);
        } elseif ($user->role === UserRole::CHEFE) {
            $teacherIds = $user->department_id
                ? Teacher::query()->where('department_id', $user->department_id)->pluck('id')->all()
                : [];
            $query->whereIn('schedules.teacher_id', $teacherIds ?: [-1]);
        } elseif ($user->role === UserRole::SECRETARIA) {
            $publishedCourseIds = SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id');
            $classIds = $publishedCourseIds->isNotEmpty()
                ? AcademicClass::query()->whereIn('course_id', $publishedCourseIds)->pluck('id')->all()
                : [];
            $query->whereIn('schedules.academic_class_id', $classIds ?: [-1]);
        } elseif ($user->role === UserRole::DOCENTE) {
            $publishedCourseIds = SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED->value)
                ->pluck('course_id');
            $query->where('schedules.teacher_id', $user->teacher_id ?? -1)
                ->join('classes', 'classes.id', '=', 'schedules.academic_class_id')
                ->whereIn('classes.course_id', $publishedCourseIds->isEmpty() ? [-1] : $publishedCourseIds);
        }

        return $query;
    }

    private function calculateOccupancyRate(int $occupiedSlots, int $roomsTotal, int $periodsTotal): ?float
    {
        $capacitySlots = $roomsTotal * $periodsTotal;
        if ($capacitySlots <= 0) {
            return null;
        }

        return round(($occupiedSlots / $capacitySlots) * 100, 1);
    }
}
