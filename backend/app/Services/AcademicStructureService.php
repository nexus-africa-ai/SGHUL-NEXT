<?php

namespace App\Services;

use App\Enums\Regime;
use App\Models\AcademicClass;
use App\Models\Course;
use App\Models\Department;
use App\Models\InstitutionSetting;
use App\Models\Period;
use App\Models\Room;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class AcademicStructureService
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function validatePeriodRules(array $data, ?Period $existing = null): array
    {
        $startTime = $this->normalizeTime($data['start_time']);
        $endTime = $this->normalizeTime($data['end_time']);
        $dayOfWeek = (int) $data['day_of_week'];
        $regime = $data['regime'];

        if ($endTime <= $startTime) {
            throw ValidationException::withMessages([
                'end_time' => ['A hora de fim deve ser posterior à hora de início.'],
            ]);
        }

        $startMinutes = $this->toMinutes($startTime);
        $endMinutes = $this->toMinutes($endTime);
        $duration = $endMinutes - $startMinutes;

        $settings = InstitutionSetting::query()->first();
        $minDuration = $settings?->lesson_duration_minutes ?? 45;

        if ($duration < $minDuration) {
            throw ValidationException::withMessages([
                'end_time' => ["A duração mínima institucional de um período lectivo é de {$minDuration} minutos."],
            ]);
        }

        // Regras institucionais de janela horária por regime (Laboral diurno vs Pós-laboral nocturno)
        if ($regime === Regime::LABORAL->value && $startMinutes >= 18 * 60) {
            throw ValidationException::withMessages([
                'start_time' => ['Períodos do regime laboral devem iniciar antes das 18:00.'],
            ]);
        }

        if ($regime === Regime::POS_LABORAL->value && $startMinutes < 16 * 60) {
            throw ValidationException::withMessages([
                'start_time' => ['Períodos do regime pós-laboral devem iniciar a partir das 16:00.'],
            ]);
        }

        // Impede sobreposição com outro período no mesmo dia (regra preservada do sistema original)
        $overlapping = Period::query()
            ->where('day_of_week', $dayOfWeek)
            ->when($existing, fn ($q) => $q->where('id', '!=', $existing->id))
            ->get()
            ->first(function (Period $other) use ($startTime, $endTime) {
                $otherStart = $this->normalizeTime($other->start_time);
                $otherEnd = $this->normalizeTime($other->end_time);

                return $startTime < $otherEnd && $otherStart < $endTime;
            });

        if ($overlapping) {
            $overlapStart = substr($overlapping->start_time, 0, 5);
            $overlapEnd = substr($overlapping->end_time, 0, 5);

            throw ValidationException::withMessages([
                'start_time' => ["Sobrepõe-se a outro período já existente ({$overlapStart} - {$overlapEnd})."],
            ]);
        }

        return [
            'day_of_week' => $dayOfWeek,
            'start_time' => $startTime,
            'end_time' => $endTime,
            'regime' => $regime,
        ];
    }

    public function savePeriod(array $data, User $actor, Request $request, ?Period $existing = null): Period
    {
        $normalized = $this->validatePeriodRules($data, $existing);
        $oldValues = $existing ? $existing->only(['day_of_week', 'start_time', 'end_time', 'regime']) : null;

        return DB::transaction(function () use ($normalized, $existing, $oldValues, $actor, $request) {
            if ($existing) {
                $existing->update($normalized);
                $period = $existing->fresh();
                $this->audit->record('period.updated', Period::class, $period->id, $oldValues, $normalized, $actor, $request);

                return $period;
            }

            $period = Period::create($normalized);
            $this->audit->record('period.created', Period::class, $period->id, null, $normalized, $actor, $request);

            return $period;
        });
    }

    public function deletePeriod(Period $period, User $actor, Request $request): void
    {
        if ($period->schedules()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar este período porque existem aulas alocadas no mesmo.'],
            ]);
        }

        DB::transaction(function () use ($period, $actor, $request) {
            $snapshot = $period->only(['day_of_week', 'start_time', 'end_time', 'regime']);
            $id = $period->id;
            $period->delete();
            $this->audit->record('period.deleted', Period::class, $id, $snapshot, null, $actor, $request);
        });
    }

    public function saveSemester(array $data, User $actor, Request $request, ?Semester $existing = null): Semester
    {
        $startDate = !empty($data['start_date']) ? Carbon::parse($data['start_date'])->toDateString() : null;
        $endDate = !empty($data['end_date']) ? Carbon::parse($data['end_date'])->toDateString() : null;

        if ($startDate && $endDate && $endDate <= $startDate) {
            throw ValidationException::withMessages([
                'end_date' => ['A data de fim deve ser posterior à data de início do semestre.'],
            ]);
        }

        if ($startDate && $endDate) {
            $overlap = Semester::query()
                ->whereNotNull('start_date')
                ->whereNotNull('end_date')
                ->when($existing, fn ($q) => $q->where('id', '!=', $existing->id))
                ->whereDate('start_date', '<=', $endDate)
                ->whereDate('end_date', '>=', $startDate)
                ->first();

            if ($overlap) {
                throw ValidationException::withMessages([
                    'start_date' => ["As datas colidem com o semestre «{$overlap->name}»."],
                ]);
            }
        }

        $isActive = (bool) ($data['is_active'] ?? ($existing?->is_active ?? false));
        $payload = [
            'name' => trim($data['name']),
            'academic_year' => isset($data['academic_year']) && $data['academic_year'] !== ''
                ? trim((string) $data['academic_year'])
                : null,
            'start_date' => $startDate,
            'end_date' => $endDate,
            'is_active' => $isActive,
        ];

        $oldValues = $existing ? $existing->only(['name', 'academic_year', 'start_date', 'end_date', 'is_active']) : null;

        return DB::transaction(function () use ($payload, $isActive, $existing, $oldValues, $actor, $request) {
            if ($isActive) {
                Semester::query()
                    ->when($existing, fn ($q) => $q->where('id', '!=', $existing->id))
                    ->update(['is_active' => false]);
            }

            if ($existing) {
                $existing->update($payload);
                $semester = $existing->fresh();
                $this->audit->record('semester.updated', Semester::class, $semester->id, $oldValues, $payload, $actor, $request);

                return $semester;
            }

            $semester = Semester::create($payload);
            $this->audit->record('semester.created', Semester::class, $semester->id, null, $payload, $actor, $request);

            return $semester;
        });
    }

    public function activateSemester(Semester $semester, User $actor, Request $request): Semester
    {
        return DB::transaction(function () use ($semester, $actor, $request) {
            Semester::query()->where('id', '!=', $semester->id)->update(['is_active' => false]);
            $semester->update(['is_active' => true]);
            $this->audit->record('semester.activated', Semester::class, $semester->id, null, ['is_active' => true], $actor, $request);

            return $semester->fresh();
        });
    }

    public function deleteSemester(Semester $semester, User $actor, Request $request): void
    {
        if ($semester->is_active) {
            throw ValidationException::withMessages([
                'id' => ['Active outro semestre antes de eliminar o semestre em curso.'],
            ]);
        }

        if ($semester->assignments()->exists() || $semester->schedules()->exists() || $semester->publications()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar um semestre que já possui atribuições, horários ou publicações associadas.'],
            ]);
        }

        DB::transaction(function () use ($semester, $actor, $request) {
            $snapshot = $semester->only(['name', 'academic_year', 'start_date', 'end_date']);
            $id = $semester->id;
            $semester->delete();
            $this->audit->record('semester.deleted', Semester::class, $id, $snapshot, null, $actor, $request);
        });
    }

    public function toggleDepartmentActive(Department $department, bool $isActive, User $actor, Request $request): Department
    {
        $old = ['is_active' => $department->is_active];

        return DB::transaction(function () use ($department, $isActive, $old, $actor, $request) {
            $department->update(['is_active' => $isActive]);
            $this->audit->record(
                $isActive ? 'department.activated' : 'department.deactivated',
                Department::class,
                $department->id,
                $old,
                ['is_active' => $isActive],
                $actor,
                $request
            );

            return $department->fresh();
        });
    }

    public function ensureDepartmentCanBeDeleted(Department $department): void
    {
        if ($department->courses()->exists() || $department->teachers()->exists() || $department->subjects()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar o departamento porque possui cursos, docentes ou disciplinas associadas. Desactive-o em alternativa.'],
            ]);
        }
    }

    public function ensureCourseCanBeDeleted(Course $course): void
    {
        if ($course->classes()->exists() || $course->publications()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar o curso porque possui turmas ou publicações associadas.'],
            ]);
        }
    }

    public function ensureTeacherCanBeDeleted(Teacher $teacher): void
    {
        if ($teacher->assignments()->exists() || $teacher->schedules()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar este docente porque possui atribuições ou aulas registadas.'],
            ]);
        }
    }

    public function ensureSubjectCanBeDeleted(Subject $subject): void
    {
        if ($subject->assignments()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar esta disciplina porque já está atribuída a turmas.'],
            ]);
        }
    }

    public function ensureClassCanBeDeleted(AcademicClass $academicClass): void
    {
        if ($academicClass->assignments()->exists() || $academicClass->schedules()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar esta turma porque possui disciplinas ou horários associados.'],
            ]);
        }
    }

    public function ensureRoomCanBeDeleted(Room $room): void
    {
        if ($room->schedules()->exists()) {
            throw ValidationException::withMessages([
                'id' => ['Não é possível eliminar esta sala porque possui aulas alocadas. Marque-a como indisponível em alternativa.'],
            ]);
        }
    }

    private function normalizeTime(string $time): string
    {
        $trimmed = trim($time);

        return strlen($trimmed) === 5 ? "{$trimmed}:00" : $trimmed;
    }

    private function toMinutes(string $time): int
    {
        [$hours, $minutes] = array_map('intval', explode(':', $time));

        return ($hours * 60) + $minutes;
    }
}
