<?php

namespace App\Services;

use App\Enums\Regime;
use App\Enums\RoomType;
use App\Models\Assignment;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\Teacher;
use App\Models\TeacherUnavailability;
use Illuminate\Support\Collection;

class ConflictDetectorService
{
    public const DAY_LABELS = [
        0 => 'Segunda-feira',
        1 => 'Terça-feira',
        2 => 'Quarta-feira',
        3 => 'Quinta-feira',
        4 => 'Sexta-feira',
        5 => 'Sábado',
    ];

    public function timeToMinutes(string $time): int
    {
        $parts = explode(':', trim($time));
        $hours = (int) ($parts[0] ?? 0);
        $minutes = (int) ($parts[1] ?? 0);

        return ($hours * 60) + $minutes;
    }

    public function formatTime(string $time): string
    {
        return substr($time, 0, 5);
    }

    public function periodsOverlap(
        int $dayA,
        string $startA,
        string $endA,
        int $dayB,
        string $startB,
        string $endB
    ): bool {
        if ($dayA !== $dayB) {
            return false;
        }

        $sA = $this->timeToMinutes($startA);
        $eA = $this->timeToMinutes($endA);
        $sB = $this->timeToMinutes($startB);
        $eB = $this->timeToMinutes($endB);

        return $sA < $eB && $sB < $eA;
    }

    public function formatMoment(Period $period): string
    {
        $dayLabel = self::DAY_LABELS[$period->day_of_week] ?? 'Dia '.$period->day_of_week;

        return sprintf(
            '%s %s-%s',
            $dayLabel,
            $this->formatTime($period->start_time),
            $this->formatTime($period->end_time)
        );
    }

    /**
     * Valida todas as restrições obrigatórias de uma aula candidata ou existente.
     *
     * @return array<int, array{code: string, message: string, related_schedule_id?: int}>
     */
    public function validateCandidate(
        int $semesterId,
        Assignment $assignment,
        Period $period,
        Room $room,
        ?int $teacherIdOverride = null,
        ?int $ignoreScheduleId = null
    ): array {
        $assignment->loadMissing([
            'academicClass:id,code,course_id,year,regime,student_count',
            'subject:id,code,name,department_id,required_room_type',
            'teacher:id,code,name',
        ]);

        $academicClass = $assignment->academicClass;
        $subject = $assignment->subject;
        $effectiveTeacherId = $teacherIdOverride ?? $assignment->teacher_id;
        $teacher = $effectiveTeacherId
            ? ($effectiveTeacherId === $assignment->teacher_id && $assignment->teacher
                ? $assignment->teacher
                : Teacher::query()->select(['id', 'code', 'name'])->find($effectiveTeacherId))
            : null;

        $conflicts = [];
        $moment = $this->formatMoment($period);

        // 1. Docente atribuído obrigatório
        if (! $teacher) {
            $conflicts[] = [
                'code' => 'missing_teacher',
                'message' => sprintf(
                    'A atribuição de %s (%s) não possui docente válido definido.',
                    $subject?->name ?? 'Disciplina',
                    $academicClass?->code ?? 'Turma'
                ),
            ];
        }

        // 2. Sala operacionalmente disponível
        if (! $room->is_available) {
            $conflicts[] = [
                'code' => 'room_unavailable',
                'message' => sprintf(
                    'A sala %s encontra-se marcada como indisponível.',
                    $room->code
                ),
            ];
        }

        // 3. Tipologia da sala compatível com a disciplina
        $requiredType = $subject?->required_room_type instanceof RoomType
            ? $subject->required_room_type->value
            : (string) ($subject?->required_room_type ?? '');
        $roomType = $room->type instanceof RoomType ? $room->type->value : (string) $room->type;

        if ($requiredType !== '' && $roomType !== $requiredType) {
            $conflicts[] = [
                'code' => 'room_type_mismatch',
                'message' => sprintf(
                    'A disciplina %s exige "%s", mas a sala %s é do tipo "%s".',
                    $subject?->name ?? '',
                    $requiredType,
                    $room->code,
                    $roomType
                ),
            ];
        }

        // 4. Lotação da sala
        if ($academicClass && $room->capacity < $academicClass->student_count) {
            $conflicts[] = [
                'code' => 'room_capacity_exceeded',
                'message' => sprintf(
                    'A sala %s (%d lugares) não comporta a turma %s (%d estudantes).',
                    $room->code,
                    $room->capacity,
                    $academicClass->code,
                    $academicClass->student_count
                ),
            ];
        }

        // 5. Regime da turma vs regime do período
        $classRegime = $academicClass?->regime instanceof Regime
            ? $academicClass->regime->value
            : (string) ($academicClass?->regime ?? '');
        $periodRegime = $period->regime instanceof Regime
            ? $period->regime->value
            : (string) $period->regime;

        if ($classRegime !== '' && $classRegime !== $periodRegime) {
            $conflicts[] = [
                'code' => 'regime_mismatch',
                'message' => sprintf(
                    'A turma %s pertence ao regime %s e o período %s é do regime %s.',
                    $academicClass?->code ?? '',
                    $classRegime,
                    $moment,
                    $periodRegime
                ),
            ];
        }

        // 6. Indisponibilidade do docente (inclui sobreposição real de horários)
        if ($teacher) {
            $unavailabilities = TeacherUnavailability::query()
                ->with('period:id,day_of_week,start_time,end_time')
                ->where('teacher_id', $teacher->id)
                ->get();

            foreach ($unavailabilities as $unavailability) {
                $unavailPeriod = $unavailability->period;
                if (! $unavailPeriod) {
                    continue;
                }

                if ((int) $unavailPeriod->id === (int) $period->id || $this->periodsOverlap(
                    (int) $unavailPeriod->day_of_week,
                    $unavailPeriod->start_time,
                    $unavailPeriod->end_time,
                    (int) $period->day_of_week,
                    $period->start_time,
                    $period->end_time
                )) {
                    $conflicts[] = [
                        'code' => 'teacher_unavailable',
                        'message' => sprintf(
                            'O docente %s declarou indisponibilidade para %s%s.',
                            $teacher->name,
                            $moment,
                            $unavailability->reason ? ' (' . $unavailability->reason . ')' : ''
                        ),
                    ];
                    break;
                }
            }
        }

        // 7. Choques com aulas já agendadas no semestre (sobreposição real de intervalo)
        $existingSchedules = Schedule::query()
            ->with([
                'period:id,day_of_week,start_time,end_time,regime',
                'academicClass:id,code',
                'teacher:id,name',
                'room:id,code',
                'assignment.subject:id,name',
            ])
            ->where('semester_id', $semesterId)
            ->when($ignoreScheduleId !== null, fn ($q) => $q->where('id', '!=', $ignoreScheduleId))
            ->where(function ($q) use ($teacher, $assignment, $room) {
                $q->where('academic_class_id', $assignment->academic_class_id)
                    ->orWhere('room_id', $room->id);
                if ($teacher) {
                    $q->orWhere('teacher_id', $teacher->id);
                }
            })
            ->get();

        foreach ($existingSchedules as $existing) {
            $existingPeriod = $existing->period;
            if (! $existingPeriod) {
                continue;
            }

            if (! $this->periodsOverlap(
                (int) $existingPeriod->day_of_week,
                $existingPeriod->start_time,
                $existingPeriod->end_time,
                (int) $period->day_of_week,
                $period->start_time,
                $period->end_time
            )) {
                continue;
            }

            if ($teacher && (int) $existing->teacher_id === (int) $teacher->id) {
                $conflicts[] = [
                    'code' => 'teacher_conflict',
                    'related_schedule_id' => $existing->id,
                    'message' => sprintf(
                        'O docente %s já tem aula de %s com a turma %s em %s.',
                        $teacher->name,
                        $existing->assignment?->subject?->name ?? 'outra disciplina',
                        $existing->academicClass?->code ?? '',
                        $moment
                    ),
                ];
            }

            if ((int) $existing->academic_class_id === (int) $assignment->academic_class_id) {
                $conflicts[] = [
                    'code' => 'class_conflict',
                    'related_schedule_id' => $existing->id,
                    'message' => sprintf(
                        'A turma %s já tem aula de %s em %s.',
                        $academicClass?->code ?? '',
                        $existing->assignment?->subject?->name ?? 'outra disciplina',
                        $moment
                    ),
                ];
            }

            if ((int) $existing->room_id === (int) $room->id) {
                $conflicts[] = [
                    'code' => 'room_conflict',
                    'related_schedule_id' => $existing->id,
                    'message' => sprintf(
                        'A sala %s já está ocupada pela turma %s (%s) em %s.',
                        $room->code,
                        $existing->academicClass?->code ?? '',
                        $existing->assignment?->subject?->name ?? '',
                        $moment
                    ),
                ];
            }
        }

        return $conflicts;
    }

    /**
     * Analisa todas as aulas existentes de um semestre (opcionalmente filtradas por curso)
     * e devolve a lista estruturada de conflitos.
     *
     * @return array<int, array<string, mixed>>
     */
    public function detectForSemester(int $semesterId, ?int $courseId = null, ?int $departmentId = null): array
    {
        $schedules = Schedule::query()
            ->with([
                'period:id,day_of_week,start_time,end_time,regime',
                'academicClass:id,code,course_id,year,regime,student_count',
                'academicClass.course:id,code,name,department_id',
                'teacher:id,code,name,department_id',
                'room:id,code,name,capacity,type,is_available',
                'assignment.subject:id,code,name,department_id,required_room_type',
            ])
            ->where('semester_id', $semesterId)
            ->get();

        if ($schedules->isEmpty()) {
            return [];
        }

        $unavailabilitiesByTeacher = TeacherUnavailability::query()
            ->with('period:id,day_of_week,start_time,end_time')
            ->get()
            ->groupBy('teacher_id');

        $results = [];

        foreach ($schedules as $schedule) {
            $classCourseId = (int) ($schedule->academicClass?->course_id ?? 0);
            $subjectDeptId = (int) ($schedule->assignment?->subject?->department_id ?? 0);
            $courseDeptId = (int) ($schedule->academicClass?->course?->department_id ?? 0);

            if ($courseId !== null && $classCourseId !== $courseId) {
                continue;
            }

            if ($departmentId !== null && $subjectDeptId !== $departmentId && $courseDeptId !== $departmentId) {
                continue;
            }

            $period = $schedule->period;
            $academicClass = $schedule->academicClass;
            $room = $schedule->room;
            $teacher = $schedule->teacher;
            $subject = $schedule->assignment?->subject;

            if (! $period || ! $academicClass || ! $room || ! $teacher || ! $subject) {
                continue;
            }

            $moment = $this->formatMoment($period);

            // Comparação de sobreposição real contra todas as aulas do mesmo semestre
            foreach ($schedules as $other) {
                if ((int) $other->id === (int) $schedule->id || ! $other->period) {
                    continue;
                }

                if (! $this->periodsOverlap(
                    (int) $period->day_of_week,
                    $period->start_time,
                    $period->end_time,
                    (int) $other->period->day_of_week,
                    $other->period->start_time,
                    $other->period->end_time
                )) {
                    continue;
                }

                if ((int) $other->teacher_id === (int) $schedule->teacher_id) {
                    $results[] = $this->buildConflictEntry(
                        $schedule,
                        'teacher_conflict',
                        'Choque de Docente',
                        sprintf(
                            'O docente %s tem aula simultânea com a turma %s (%s) em %s.',
                            $teacher->name,
                            $other->academicClass?->code ?? '-',
                            $other->assignment?->subject?->name ?? '-',
                            $moment
                        ),
                        $other->id
                    );
                }

                if ((int) $other->academic_class_id === (int) $schedule->academic_class_id) {
                    $results[] = $this->buildConflictEntry(
                        $schedule,
                        'class_conflict',
                        'Choque de Turma',
                        sprintf(
                            'A turma %s tem outra aula (%s) sobreposta em %s.',
                            $academicClass->code,
                            $other->assignment?->subject?->name ?? '-',
                            $moment
                        ),
                        $other->id
                    );
                }

                if ((int) $other->room_id === (int) $schedule->room_id) {
                    $results[] = $this->buildConflictEntry(
                        $schedule,
                        'room_conflict',
                        'Choque de Sala',
                        sprintf(
                            'A sala %s está partilhada simultaneamente com a turma %s em %s.',
                            $room->code,
                            $other->academicClass?->code ?? '-',
                            $moment
                        ),
                        $other->id
                    );
                }
            }

            // Indisponibilidade docente
            /** @var Collection<int, TeacherUnavailability> $teacherUnavail */
            $teacherUnavail = $unavailabilitiesByTeacher->get($teacher->id, collect());
            foreach ($teacherUnavail as $unavail) {
                if (! $unavail->period) {
                    continue;
                }
                if ((int) $unavail->period->id === (int) $period->id || $this->periodsOverlap(
                    (int) $unavail->period->day_of_week,
                    $unavail->period->start_time,
                    $unavail->period->end_time,
                    (int) $period->day_of_week,
                    $period->start_time,
                    $period->end_time
                )) {
                    $results[] = $this->buildConflictEntry(
                        $schedule,
                        'teacher_unavailable',
                        'Docente Indisponível',
                        sprintf(
                            'O docente %s declarou indisponibilidade em %s.',
                            $teacher->name,
                            $moment
                        )
                    );
                    break;
                }
            }

            // Sala indisponível
            if (! $room->is_available) {
                $results[] = $this->buildConflictEntry(
                    $schedule,
                    'room_unavailable',
                    'Sala Indisponível',
                    sprintf('A sala %s encontra-se desactivada/indisponível.', $room->code)
                );
            }

            // Capacidade da sala
            if ($room->capacity < $academicClass->student_count) {
                $results[] = $this->buildConflictEntry(
                    $schedule,
                    'room_capacity_exceeded',
                    'Lotação Insuficiente',
                    sprintf(
                        'A sala %s (%d lugares) é menor que a turma %s (%d alunos).',
                        $room->code,
                        $room->capacity,
                        $academicClass->code,
                        $academicClass->student_count
                    )
                );
            }

            // Tipologia da sala
            $requiredType = $subject->required_room_type instanceof RoomType
                ? $subject->required_room_type->value
                : (string) $subject->required_room_type;
            $roomType = $room->type instanceof RoomType ? $room->type->value : (string) $room->type;
            if ($requiredType !== $roomType) {
                $results[] = $this->buildConflictEntry(
                    $schedule,
                    'room_type_mismatch',
                    'Tipo de Sala Incompatível',
                    sprintf(
                        'A disciplina %s exige %s, mas está alocada à sala %s (%s).',
                        $subject->name,
                        $requiredType,
                        $room->code,
                        $roomType
                    )
                );
            }

            // Regime turma vs período
            $classRegime = $academicClass->regime instanceof Regime ? $academicClass->regime->value : (string) $academicClass->regime;
            $periodRegime = $period->regime instanceof Regime ? $period->regime->value : (string) $period->regime;
            if ($classRegime !== $periodRegime) {
                $results[] = $this->buildConflictEntry(
                    $schedule,
                    'regime_mismatch',
                    'Incompatibilidade de Regime',
                    sprintf(
                        'A turma %s (%s) foi alocada num período do regime %s (%s).',
                        $academicClass->code,
                        $classRegime,
                        $periodRegime,
                        $moment
                    )
                );
            }
        }

        return $results;
    }

    private function buildConflictEntry(
        Schedule $schedule,
        string $code,
        string $label,
        string $message,
        ?int $relatedScheduleId = null
    ): array {
        $period = $schedule->period;

        return [
            'schedule_id' => $schedule->id,
            'related_schedule_id' => $relatedScheduleId,
            'code' => $code,
            'label' => $label,
            'message' => $message,
            'course_id' => $schedule->academicClass?->course_id,
            'course_code' => $schedule->academicClass?->course?->code,
            'class_code' => $schedule->academicClass?->code,
            'subject_name' => $schedule->assignment?->subject?->name,
            'teacher_name' => $schedule->teacher?->name,
            'room_code' => $schedule->room?->code,
            'day_of_week' => $period?->day_of_week,
            'start_time' => $period ? $this->formatTime($period->start_time) : null,
            'end_time' => $period ? $this->formatTime($period->end_time) : null,
        ];
    }
}
