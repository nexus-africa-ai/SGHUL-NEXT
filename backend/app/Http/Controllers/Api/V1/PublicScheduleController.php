<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Models\AcademicClass;
use App\Models\Course;
use App\Models\InstitutionSetting;
use App\Models\Period;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Teacher;
use App\Services\ConflictDetectorService;
use App\Services\ExportService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;

class PublicScheduleController extends BaseApiController
{
    public function __construct(
        private readonly ConflictDetectorService $conflicts,
        private readonly ExportService $exporter
    ) {
    }

    public function settings(): JsonResponse
    {
        $setting = InstitutionSetting::query()->first();

        return response()->json([
            'data' => [
                'institution_name' => $setting?->institution_name ?? 'Universidade Licungo',
                'system_name' => $setting?->system_name ?? 'SGHUL Next Generation',
                'slogan' => $setting?->slogan ?? 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
                'academic_year_default' => $setting?->academic_year_default ?? (string) now()->year,
                'lesson_duration_minutes' => (int) ($setting?->lesson_duration_minutes ?? 45),
                'min_break_minutes' => (int) ($setting?->min_break_minutes ?? 15),
                'public_teacher_search_enabled' => (bool) ($setting?->public_teacher_search_enabled ?? false),
            ],
        ]);
    }

    public function semesters(Request $request): JsonResponse
    {
        $academicYear = $request->string('academic_year')->trim()->toString();

        $semesters = Semester::query()
            ->whereHas('publications', fn ($q) => $q->where('status', PublicationStatus::PUBLISHED))
            ->when($academicYear !== '', fn ($q) => $q->where('academic_year', $academicYear))
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get(['id', 'name', 'academic_year', 'start_date', 'end_date', 'is_active']);

        return response()->json([
            'data' => $semesters,
        ]);
    }

    public function courses(Request $request): JsonResponse
    {
        $semesterId = $request->integer('semester_id');

        $courses = Course::query()
            ->with('department:id,code,name')
            ->whereHas('publications', function ($q) use ($semesterId) {
                $q->where('status', PublicationStatus::PUBLISHED)
                    ->when($semesterId > 0, fn ($sq) => $sq->where('semester_id', $semesterId));
            })
            ->orderBy('name')
            ->get(['id', 'code', 'name', 'department_id', 'duration_years']);

        return response()->json([
            'data' => $courses,
        ]);
    }

    public function options(Request $request): JsonResponse
    {
        $settings = InstitutionSetting::query()->first();
        $teacherSearchEnabled = (bool) ($settings?->public_teacher_search_enabled ?? false);

        $semesters = Semester::query()
            ->whereHas('publications', fn ($q) => $q->where('status', PublicationStatus::PUBLISHED))
            ->orderByDesc('is_active')
            ->orderByDesc('id')
            ->get(['id', 'name', 'academic_year', 'is_active']);

        $academicYears = $semesters->pluck('academic_year')->filter()->unique()->values();

        $semesterId = $request->integer('semester_id')
            ?: (int) ($semesters->firstWhere('is_active', true)?->id ?? $semesters->first()?->id ?? 0);

        $publishedPublications = $semesterId > 0
            ? SchedulePublication::query()
                ->where('semester_id', $semesterId)
                ->where('status', PublicationStatus::PUBLISHED)
                ->get(['course_id', 'current_version_number', 'published_at'])
                ->keyBy('course_id')
            : collect();

        $publishedCourseIds = $publishedPublications->keys()->map(fn ($id) => (int) $id)->all();

        $courses = ! empty($publishedCourseIds)
            ? Course::query()
                ->with('department:id,name')
                ->whereIn('id', $publishedCourseIds)
                ->orderBy('name')
                ->get(['id', 'code', 'name', 'department_id', 'duration_years'])
                ->map(function (Course $course) use ($publishedPublications) {
                    $pub = $publishedPublications->get($course->id);
                    return [
                        'id' => $course->id,
                        'code' => $course->code,
                        'name' => $course->name,
                        'department_id' => $course->department_id,
                        'department_name' => $course->department?->name,
                        'duration_years' => $course->duration_years,
                        'version_number' => $pub?->current_version_number ?? 1,
                        'published_at' => $pub?->published_at?->toISOString(),
                    ];
                })
            : collect();

        $courseId = $request->integer('course_id') ?: null;
        $targetCourseIds = $courseId && in_array($courseId, $publishedCourseIds, true)
            ? [$courseId]
            : $publishedCourseIds;

        $classes = ! empty($targetCourseIds)
            ? AcademicClass::query()
                ->whereIn('course_id', $targetCourseIds)
                ->orderBy('course_id')
                ->orderBy('year')
                ->orderBy('code')
                ->get(['id', 'code', 'course_id', 'year', 'regime'])
            : collect();

        $teachers = [];
        if ($teacherSearchEnabled && $semesterId > 0 && ! empty($publishedCourseIds)) {
            $teacherIds = Schedule::query()
                ->where('semester_id', $semesterId)
                ->whereHas('academicClass', fn ($q) => $q->whereIn('course_id', $publishedCourseIds))
                ->distinct()
                ->pluck('teacher_id');

            $teachers = Teacher::query()
                ->whereIn('id', $teacherIds)
                ->orderBy('name')
                ->get(['id', 'code', 'name']);
        }

        return response()->json([
            'data' => [
                'public_teacher_search_enabled' => $teacherSearchEnabled,
                'active_semester_id' => $semesterId ?: null,
                'academic_years' => $academicYears,
                'semesters' => $semesters,
                'courses' => $courses->values(),
                'classes' => $classes->values(),
                'teachers' => $teachers,
                'regimes' => [
                    ['value' => Regime::LABORAL->value, 'label' => Regime::LABORAL->label()],
                    ['value' => Regime::POS_LABORAL->value, 'label' => Regime::POS_LABORAL->label()],
                ],
            ],
        ]);
    }

    public function schedules(Request $request): JsonResponse
    {
        $resolved = $this->resolvePublicQuery($request);

        return response()->json([
            'data' => [
                'semester' => $resolved['semester'],
                'public_teacher_search_enabled' => $resolved['teacher_search_enabled'],
                'published_courses_count' => count($resolved['published_course_ids']),
                'version_label' => $resolved['version_label'],
                'periods' => $resolved['periods'],
                'schedules' => $resolved['schedules'],
            ],
        ]);
    }

    public function export(Request $request, string $format): Response|JsonResponse
    {
        $resolved = $this->resolvePublicQuery($request);

        if ($resolved['schedules']->isEmpty()) {
            return response()->json([
                'message' => 'Não existem aulas publicadas para os filtros seleccionados.',
            ], 404);
        }

        $semester = $resolved['semester'];
        $courseId = $request->integer('course_id') ?: null;
        $classId = $request->integer('academic_class_id') ?: null;
        $regime = $request->string('regime')->trim()->toString();

        $course = $courseId ? Course::query()->find($courseId) : null;
        $academicClass = $classId ? AcademicClass::query()->find($classId) : null;

        $semesterLabel = $semester
            ? (($semester['academic_year'] ? $semester['academic_year'] . ' · ' : '') . $semester['name'])
            : '-';

        return $this->exporter->exportSchedule(
            meta: [
                'title' => $course ? ('Horário Oficial — ' . $course->name) : 'Horário Oficial Publicado',
                'course_label' => $course ? ($course->code . ' · ' . $course->name) : 'Cursos Publicados',
                'class_label' => $academicClass
                    ? ($academicClass->code . ' (' . $academicClass->year . 'º Ano)')
                    : ($request->integer('year') ? ($request->integer('year') . 'º Ano') : 'Todas as turmas'),
                'regime_label' => $regime === Regime::LABORAL->value
                    ? 'Laboral'
                    : ($regime === Regime::POS_LABORAL->value ? 'Pós-laboral' : 'Todos os regimes'),
                'semester_label' => $semesterLabel,
                'version_label' => $resolved['version_label'],
                'show_class_in_cell' => ! $academicClass,
            ],
            schedules: $resolved['schedules'],
            format: $format,
            filenameBase: 'horario_publico_' . ($academicClass?->code ?? $course?->code ?? 'unilicungo')
        );
    }

    /**
     * @return array{
     *   semester: array<string, mixed>|null,
     *   teacher_search_enabled: bool,
     *   published_course_ids: array<int, int>,
     *   version_label: string,
     *   periods: Collection,
     *   schedules: Collection
     * }
     */
    private function resolvePublicQuery(Request $request): array
    {
        $settings = InstitutionSetting::query()->first();
        $teacherSearchEnabled = (bool) ($settings?->public_teacher_search_enabled ?? false);

        $teacherId = $request->integer('teacher_id') ?: null;
        if ($teacherId !== null && ! $teacherSearchEnabled) {
            abort(403, 'A pesquisa pública por docente não está autorizada institucionalmente.');
        }

        $academicYear = $request->string('academic_year')->trim()->toString();
        $semesterId = $request->integer('semester_id') ?: null;

        $semester = $semesterId
            ? Semester::query()->find($semesterId)
            : Semester::query()
                ->whereHas('publications', fn ($q) => $q->where('status', PublicationStatus::PUBLISHED))
                ->when($academicYear !== '', fn ($q) => $q->where('academic_year', $academicYear))
                ->orderByDesc('is_active')
                ->orderByDesc('id')
                ->first();

        if (! $semester) {
            return [
                'semester' => null,
                'teacher_search_enabled' => $teacherSearchEnabled,
                'published_course_ids' => [],
                'version_label' => 'Sem publicação',
                'periods' => collect(),
                'schedules' => collect(),
            ];
        }

        $publishedRows = SchedulePublication::query()
            ->where('semester_id', $semester->id)
            ->where('status', PublicationStatus::PUBLISHED)
            ->get(['course_id', 'current_version_number', 'published_at']);

        $publishedCourseIds = $publishedRows->pluck('course_id')->map(fn ($id) => (int) $id)->all();

        $courseId = $request->integer('course_id') ?: null;
        if ($courseId !== null && ! in_array($courseId, $publishedCourseIds, true)) {
            return [
                'semester' => [
                    'id' => $semester->id,
                    'name' => $semester->name,
                    'academic_year' => $semester->academic_year,
                ],
                'teacher_search_enabled' => $teacherSearchEnabled,
                'published_course_ids' => $publishedCourseIds,
                'version_label' => 'Não publicado',
                'periods' => collect(),
                'schedules' => collect(),
            ];
        }

        $regime = $request->string('regime')->trim()->toString();
        $classId = $request->integer('academic_class_id') ?: null;
        $year = $request->integer('year') ?: null;

        $schedules = ! empty($publishedCourseIds)
            ? Schedule::query()
                ->with([
                    'period:id,day_of_week,start_time,end_time,regime',
                    'academicClass:id,code,course_id,year,regime,student_count',
                    'academicClass.course:id,code,name',
                    'teacher:id,code,name',
                    'room:id,code,name',
                    'assignment:id,subject_id',
                    'assignment.subject:id,code,name',
                ])
                ->where('semester_id', $semester->id)
                ->whereHas('academicClass', function (Builder $q) use ($publishedCourseIds, $courseId, $regime, $year) {
                    $q->whereIn('course_id', $publishedCourseIds);
                    if ($courseId) {
                        $q->where('course_id', $courseId);
                    }
                    if ($regime !== '') {
                        $q->where('regime', $regime);
                    }
                    if ($year) {
                        $q->where('year', $year);
                    }
                })
                ->when($classId, fn ($q) => $q->where('academic_class_id', $classId))
                ->when($teacherId && $teacherSearchEnabled, fn ($q) => $q->where('teacher_id', $teacherId))
                ->get()
                ->map(function (Schedule $s) {
                    $period = $s->period;
                    return [
                        'id' => $s->id,
                        'semester_id' => $s->semester_id,
                        'course_id' => $s->academicClass?->course_id,
                        'course_code' => $s->academicClass?->course?->code,
                        'course_name' => $s->academicClass?->course?->name,
                        'academic_class_id' => $s->academic_class_id,
                        'class_code' => $s->academicClass?->code ?? '-',
                        'class_year' => $s->academicClass?->year,
                        'regime' => $s->academicClass?->regime?->value ?? $s->academicClass?->regime,
                        'subject_name' => $s->assignment?->subject?->name ?? '-',
                        'subject_code' => $s->assignment?->subject?->code,
                        'teacher_id' => $s->teacher_id,
                        'teacher_name' => $s->teacher?->name ?? '-',
                        'room_code' => $s->room?->code ?? '-',
                        'room_name' => $s->room?->name,
                        'period_id' => $s->period_id,
                        'day_of_week' => $period?->day_of_week,
                        'start_time' => $period ? $this->conflicts->formatTime($period->start_time) : null,
                        'end_time' => $period ? $this->conflicts->formatTime($period->end_time) : null,
                        'is_published' => true,
                    ];
                })
                ->sortBy([
                    ['day_of_week', 'asc'],
                    ['start_time', 'asc'],
                    ['class_code', 'asc'],
                ])
                ->values()
            : collect();

        $periods = Period::query()
            ->when($regime !== '', fn ($q) => $q->where('regime', $regime))
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get()
            ->map(fn (Period $p) => [
                'id' => $p->id,
                'day_of_week' => $p->day_of_week,
                'start_time' => $this->conflicts->formatTime($p->start_time),
                'end_time' => $this->conflicts->formatTime($p->end_time),
                'regime' => $p->regime->value ?? $p->regime,
            ])
            ->values();

        $selectedPub = $courseId
            ? $publishedRows->firstWhere('course_id', $courseId)
            : null;
        $versionLabel = $selectedPub && $selectedPub->current_version_number > 0
            ? 'v' . $selectedPub->current_version_number . ' (Publicado)'
            : 'Publicação Oficial';

        return [
            'semester' => [
                'id' => $semester->id,
                'name' => $semester->name,
                'academic_year' => $semester->academic_year,
            ],
            'teacher_search_enabled' => $teacherSearchEnabled,
            'published_course_ids' => $publishedCourseIds,
            'version_label' => $versionLabel,
            'periods' => $periods,
            'schedules' => $schedules,
        ];
    }
}
