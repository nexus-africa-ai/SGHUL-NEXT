<?php

namespace App\Services;

use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Period;
use App\Models\Schedule;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherUnavailability;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AssignmentService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly ScheduleExecutionService $execution,
        private readonly ConflictDetectorService $conflicts
    ) {
    }

    public function createPlanItem(array $data, User $actor, Request $request): Assignment
    {
        $semesterId = (int) $data['semester_id'];
        $classId = (int) $data['academic_class_id'];
        $subjectId = (int) $data['subject_id'];

        $academicClass = AcademicClass::query()->findOrFail($classId);
        $this->execution->ensureScopeEditable($semesterId, (int) $academicClass->course_id);

        $exists = Assignment::query()
            ->where('semester_id', $semesterId)
            ->where('academic_class_id', $classId)
            ->where('subject_id', $subjectId)
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'subject_id' => ['Esta turma já tem esta disciplina atribuída no semestre seleccionado.'],
            ]);
        }

        $subject = Subject::query()->findOrFail($subjectId);
        $weeklyLessons = isset($data['weekly_lessons']) && $data['weekly_lessons'] !== ''
            ? (int) $data['weekly_lessons']
            : (int) $subject->weekly_hours;

        $teacherId = !empty($data['teacher_id']) ? (int) $data['teacher_id'] : null;

        $assignment = DB::transaction(function () use ($semesterId, $classId, $subjectId, $teacherId, $weeklyLessons, $actor, $request) {
            $assignment = Assignment::create([
                'semester_id' => $semesterId,
                'academic_class_id' => $classId,
                'subject_id' => $subjectId,
                'teacher_id' => $teacherId,
                'weekly_lessons' => $weeklyLessons,
            ]);

            $this->audit->record(
                'assignment.created',
                Assignment::class,
                $assignment->id,
                null,
                $assignment->only(['semester_id', 'academic_class_id', 'subject_id', 'teacher_id', 'weekly_lessons']),
                $actor,
                $request
            );

            return $assignment;
        });

        return $assignment->load([
            'semester:id,name,is_active',
            'academicClass.course:id,code,name',
            'subject.department:id,name',
            'teacher:id,code,name,department_id',
        ]);
    }

    public function updatePlanItem(Assignment $assignment, array $data, User $actor, Request $request): Assignment
    {
        $assignment->loadMissing('academicClass:id,course_id');
        $this->execution->ensureScopeEditable(
            (int) $assignment->semester_id,
            $assignment->academicClass?->course_id ? (int) $assignment->academicClass->course_id : null
        );

        $weeklyLessons = (int) $data['weekly_lessons'];
        $scheduledCount = $assignment->schedules()->count();

        if ($weeklyLessons < $scheduledCount) {
            throw ValidationException::withMessages([
                'weekly_lessons' => ["Existem {$scheduledCount} aula(s) já marcadas no horário; remova aulas antes de reduzir a carga semanal."],
            ]);
        }

        $old = ['weekly_lessons' => $assignment->weekly_lessons];

        DB::transaction(function () use ($assignment, $weeklyLessons, $old, $actor, $request) {
            $assignment->update(['weekly_lessons' => $weeklyLessons]);
            $this->audit->record(
                'assignment.updated',
                Assignment::class,
                $assignment->id,
                $old,
                ['weekly_lessons' => $weeklyLessons],
                $actor,
                $request
            );
        });

        return $assignment->fresh([
            'semester:id,name,is_active',
            'academicClass.course:id,code,name',
            'subject.department:id,name',
            'teacher:id,code,name,department_id',
        ]);
    }

    public function deletePlanItem(Assignment $assignment, User $actor, Request $request): void
    {
        $assignment->loadMissing('academicClass:id,course_id');
        $this->execution->ensureScopeEditable(
            (int) $assignment->semester_id,
            $assignment->academicClass?->course_id ? (int) $assignment->academicClass->course_id : null
        );

        if ($assignment->schedules()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Remova primeiro as aulas desta disciplina no horário antes de eliminar a atribuição.'],
            ]);
        }

        DB::transaction(function () use ($assignment, $actor, $request) {
            $snapshot = $assignment->only(['semester_id', 'academic_class_id', 'subject_id', 'teacher_id', 'weekly_lessons']);
            $id = $assignment->id;
            $assignment->delete();
            $this->audit->record('assignment.deleted', Assignment::class, $id, $snapshot, null, $actor, $request);
        });
    }

    public function assignTeacher(Assignment $assignment, ?int $teacherId, User $actor, Request $request): Assignment
    {
        $assignment->loadMissing('academicClass:id,course_id');
        $this->execution->ensureScopeEditable(
            (int) $assignment->semester_id,
            $assignment->academicClass?->course_id ? (int) $assignment->academicClass->course_id : null
        );

        $existingSchedules = $assignment->schedules()
            ->with(['period:id,day_of_week,start_time,end_time', 'academicClass:id,code'])
            ->get();

        if ($existingSchedules->isNotEmpty() && !$teacherId) {
            throw ValidationException::withMessages([
                'teacher_id' => ['Existem aulas marcadas para esta atribuição; não pode ficar sem docente.'],
            ]);
        }

        if ($teacherId) {
            $teacher = Teacher::query()->findOrFail($teacherId);
            $unavailabilities = TeacherUnavailability::query()
                ->with('period:id,day_of_week,start_time,end_time')
                ->where('teacher_id', $teacher->id)
                ->get();

            $teacherOtherSchedules = Schedule::query()
                ->where('semester_id', $assignment->semester_id)
                ->where('teacher_id', $teacher->id)
                ->where('assignment_id', '!=', $assignment->id)
                ->with(['period:id,day_of_week,start_time,end_time', 'academicClass:id,code'])
                ->get();

            foreach ($existingSchedules as $slot) {
                $slotPeriod = $slot->period;
                foreach ($unavailabilities as $unavail) {
                    $unavailPeriod = $unavail->period;
                    if (! $unavailPeriod || ! $slotPeriod) {
                        continue;
                    }
                    if ((int) $unavailPeriod->id === (int) $slot->period_id || $this->conflicts->periodsOverlap(
                        (int) $unavailPeriod->day_of_week,
                        $unavailPeriod->start_time,
                        $unavailPeriod->end_time,
                        (int) $slotPeriod->day_of_week,
                        $slotPeriod->start_time,
                        $slotPeriod->end_time
                    )) {
                        $time = substr((string) $slotPeriod->start_time, 0, 5);
                        throw ValidationException::withMessages([
                            'teacher_id' => ["O docente {$teacher->name} declarou indisponibilidade para o bloco das {$time}."],
                        ]);
                    }
                }

                $conflict = $teacherOtherSchedules->first(function (Schedule $other) use ($slot) {
                    if (!$other->period || !$slot->period) {
                        return false;
                    }
                    if ($other->period->day_of_week !== $slot->period->day_of_week) {
                        return false;
                    }

                    return $slot->period->start_time < $other->period->end_time
                        && $other->period->start_time < $slot->period->end_time;
                });

                if ($conflict) {
                    $time = substr((string) $slot->period?->start_time, 0, 5);
                    $classCode = $conflict->academicClass?->code ?? 'outra turma';
                    throw ValidationException::withMessages([
                        'teacher_id' => ["Conflito: o docente {$teacher->name} já lecciona à turma {$classCode} às {$time}."],
                    ]);
                }
            }
        }

        $old = ['teacher_id' => $assignment->teacher_id];

        DB::transaction(function () use ($assignment, $teacherId, $old, $actor, $request) {
            $assignment->update(['teacher_id' => $teacherId]);

            if ($teacherId) {
                Schedule::query()
                    ->where('assignment_id', $assignment->id)
                    ->update(['teacher_id' => $teacherId]);
            }

            $this->audit->record(
                'assignment.teacher_updated',
                Assignment::class,
                $assignment->id,
                $old,
                ['teacher_id' => $teacherId],
                $actor,
                $request
            );
        });

        return $assignment->fresh([
            'semester:id,name,is_active',
            'academicClass.course:id,code,name',
            'subject.department:id,name',
            'teacher:id,code,name,department_id',
        ]);
    }

    public function updateTeacherAvailability(
        Teacher $teacher,
        array $unavailableItems,
        User $actor,
        Request $request
    ): array {
        $oldIds = TeacherUnavailability::query()
            ->where('teacher_id', $teacher->id)
            ->pluck('period_id')
            ->all();

        $validPeriodIds = Period::query()->pluck('id')->all();

        $normalized = [];
        foreach ($unavailableItems as $item) {
            $periodId = (int) ($item['period_id'] ?? $item);
            if (!in_array($periodId, $validPeriodIds, true)) {
                continue;
            }
            $reason = is_array($item) && isset($item['reason']) && trim((string) $item['reason']) !== ''
                ? mb_substr(trim((string) $item['reason']), 0, 180)
                : null;
            $normalized[$periodId] = $reason;
        }

        DB::transaction(function () use ($teacher, $normalized, $oldIds, $actor, $request) {
            TeacherUnavailability::query()->where('teacher_id', $teacher->id)->delete();

            $now = now();
            $rows = [];
            foreach ($normalized as $periodId => $reason) {
                $rows[] = [
                    'teacher_id' => $teacher->id,
                    'period_id' => $periodId,
                    'reason' => $reason,
                    'created_at' => $now,
                    'updated_at' => $now,
                ];
            }

            if (!empty($rows)) {
                TeacherUnavailability::query()->insert($rows);
            }

            $this->audit->record(
                'teacher.availability_updated',
                Teacher::class,
                $teacher->id,
                ['unavailable_period_ids' => $oldIds],
                ['unavailable_period_ids' => array_keys($normalized)],
                $actor,
                $request
            );
        });

        return TeacherUnavailability::query()
            ->where('teacher_id', $teacher->id)
            ->orderBy('period_id')
            ->get(['period_id', 'reason'])
            ->toArray();
    }
}
