<?php

namespace App\Services;

use App\Enums\Regime;
use App\Enums\RoomType;
use App\Models\Assignment;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\TeacherUnavailability;
use Illuminate\Support\Collection;

class TimetableGeneratorService
{
    public function __construct(private readonly ConflictDetectorService $conflicts)
    {
    }

    /**
     * Motor inteligente em 2 fases:
     *  - Fase A: Construção guiada por MRV (Minimum Remaining Values) + grau de restrição.
     *  - Fase B: Otimização por pesquisa local (Hill Climbing + Simulated Annealing)
     *            preservando 100% das restrições obrigatórias e aulas bloqueadas.
     *
     * @return array<string, mixed>
     */
    public function generate(
        int $semesterId,
        ?int $courseId = null,
        ?string $regime = null,
        string $mode = 'missing_only'
    ): array {
        $startTime = microtime(true);

        /** @var Collection<int, Period> $periods */
        $periods = Period::query()
            ->orderBy('day_of_week')
            ->orderBy('start_time')
            ->get();

        /** @var Collection<int, Room> $rooms */
        $rooms = Room::query()
            ->where('is_available', true)
            ->orderBy('capacity')
            ->orderBy('code')
            ->get();

        $periodById = [];
        $periodsByRegime = [
            Regime::LABORAL->value => [],
            Regime::POS_LABORAL->value => [],
        ];
        $timelineOrder = []; // [regime][day_of_week][periodId] => slotIndex
        $daySlots = []; // [regime][day_of_week] => list of periodIds sorted by start_time

        foreach ($periods as $period) {
            $periodById[$period->id] = $period;
            $regVal = $period->regime instanceof Regime ? $period->regime->value : (string) $period->regime;
            $periodsByRegime[$regVal][] = $period;
            $daySlots[$regVal][$period->day_of_week][] = $period->id;
        }

        foreach ($daySlots as $regVal => $days) {
            foreach ($days as $day => $pIds) {
                foreach ($pIds as $idx => $pId) {
                    $timelineOrder[$regVal][$day][$pId] = $idx;
                }
            }
        }

        // Mapa de sobreposição real de horários entre períodos
        $overlapMap = [];
        foreach ($periods as $pA) {
            $overlapMap[$pA->id] = [];
            foreach ($periods as $pB) {
                if ($this->conflicts->periodsOverlap(
                    (int) $pA->day_of_week,
                    $pA->start_time,
                    $pA->end_time,
                    (int) $pB->day_of_week,
                    $pB->start_time,
                    $pB->end_time
                )) {
                    $overlapMap[$pA->id][] = $pB->id;
                }
            }
        }

        // Mapa de indisponibilidade docente expandido para períodos sobrepostos
        $teacherBlocked = [];
        $unavailabilities = TeacherUnavailability::query()
            ->with('period:id,day_of_week,start_time,end_time')
            ->get();

        foreach ($unavailabilities as $u) {
            if (! $u->period) {
                continue;
            }
            $overlaps = $overlapMap[$u->period->id] ?? [$u->period->id];
            foreach ($overlaps as $ovPid) {
                $teacherBlocked[$u->teacher_id][$ovPid] = true;
            }
        }

        // Carregar todas as aulas existentes do semestre para respeitar ocupação real
        $existingSchedules = Schedule::query()
            ->with([
                'period:id,day_of_week,start_time,end_time,regime',
                'academicClass:id,code,course_id,regime,student_count',
                'assignment.subject:id,code,name',
                'teacher:id,code,name',
                'room:id,code,capacity,type',
            ])
            ->where('semester_id', $semesterId)
            ->get();

        $replaceScheduleIds = [];
        $lockedSchedules = [];

        foreach ($existingSchedules as $existing) {
            $belongsToCourse = $courseId === null
                || (int) ($existing->academicClass?->course_id) === $courseId;
            $classRegime = $existing->academicClass?->regime instanceof Regime
                ? $existing->academicClass->regime->value
                : (string) ($existing->academicClass?->regime ?? '');
            $belongsToRegime = $regime === null || $classRegime === $regime;

            if ($mode === 'regenerate' && $belongsToCourse && $belongsToRegime) {
                $replaceScheduleIds[] = $existing->id;
            } else {
                $lockedSchedules[] = $existing;
            }
        }

        // Carregar atribuições no âmbito solicitado
        $assignmentsQuery = Assignment::query()
            ->with([
                'academicClass:id,code,course_id,year,regime,student_count',
                'academicClass.course:id,code,name',
                'subject:id,code,name,department_id,weekly_hours,required_room_type',
                'teacher:id,code,name,department_id',
            ])
            ->where('semester_id', $semesterId)
            ->when($courseId !== null, function ($q) use ($courseId) {
                $q->whereHas('academicClass', fn ($cq) => $cq->where('course_id', $courseId));
            })
            ->when($regime !== null, function ($q) use ($regime) {
                $q->whereHas('academicClass', fn ($cq) => $cq->where('regime', $regime));
            })
            ->orderBy('academic_class_id')
            ->orderBy('id');

        /** @var Collection<int, Assignment> $assignments */
        $assignments = $assignmentsQuery->get();

        // Ocupação inicial pelas aulas bloqueadas
        $teacherBusy = [];
        $classBusy = [];
        $roomBusy = [];
        $lockedCountByAssignment = [];
        $lockedPlacements = [];

        foreach ($lockedSchedules as $locked) {
            $pid = (int) $locked->period_id;
            $overlaps = $overlapMap[$pid] ?? [$pid];

            foreach ($overlaps as $ovPid) {
                $teacherBusy[$locked->teacher_id][$ovPid] = ($teacherBusy[$locked->teacher_id][$ovPid] ?? 0) + 1;
                $classBusy[$locked->academic_class_id][$ovPid] = ($classBusy[$locked->academic_class_id][$ovPid] ?? 0) + 1;
                $roomBusy[$locked->room_id][$ovPid] = ($roomBusy[$locked->room_id][$ovPid] ?? 0) + 1;
            }

            $lockedCountByAssignment[$locked->assignment_id] = ($lockedCountByAssignment[$locked->assignment_id] ?? 0) + 1;

            if ($locked->period) {
                $cRegime = $locked->academicClass?->regime instanceof Regime
                    ? $locked->academicClass->regime->value
                    : (string) ($locked->academicClass?->regime ?? '');
                $lockedPlacements[] = [
                    'locked' => true,
                    'assignment_id' => (int) $locked->assignment_id,
                    'academic_class_id' => (int) $locked->academic_class_id,
                    'teacher_id' => (int) $locked->teacher_id,
                    'room_id' => (int) $locked->room_id,
                    'period_id' => $pid,
                    'day_of_week' => (int) $locked->period->day_of_week,
                    'regime' => $cRegime,
                    'weekly_lessons' => 1,
                ];
            }
        }

        // Construir tarefas por alocar e detectar impossibilidades estruturais precoces
        $tasks = [];
        $earlyUnplaced = [];
        $totalLessons = 0;

        $teacherLoad = [];
        $classLoad = [];

        foreach ($assignments as $assignment) {
            $academicClass = $assignment->academicClass;
            $subject = $assignment->subject;
            if (! $academicClass || ! $subject) {
                continue;
            }

            $alreadyScheduled = $lockedCountByAssignment[$assignment->id] ?? 0;
            $needed = max(0, (int) $assignment->weekly_lessons - $alreadyScheduled);

            if ($needed === 0) {
                continue;
            }

            $totalLessons += $needed;
            $classRegime = $academicClass->regime instanceof Regime
                ? $academicClass->regime->value
                : (string) $academicClass->regime;
            $requiredRoomType = $subject->required_room_type instanceof RoomType
                ? $subject->required_room_type->value
                : (string) $subject->required_room_type;

            if (! $assignment->teacher_id || ! $assignment->teacher) {
                $earlyUnplaced[] = $this->makeDiagnostic(
                    $assignment,
                    $needed,
                    'sem_docente_atribuido',
                    'Sem docente atribuído',
                    sprintf(
                        'A disciplina %s na turma %s necessita de %d aula(s), mas ainda não tem docente afecto.',
                        $subject->name,
                        $academicClass->code,
                        $needed
                    )
                );
                continue;
            }

            $regimePeriods = $periodsByRegime[$classRegime] ?? [];
            if (count($regimePeriods) === 0) {
                $earlyUnplaced[] = $this->makeDiagnostic(
                    $assignment,
                    $needed,
                    'sem_periodos_regime',
                    'Sem períodos no regime',
                    sprintf(
                        'Não existem períodos horários definidos para o regime %s exigido pela turma %s.',
                        $classRegime,
                        $academicClass->code
                    )
                );
                continue;
            }

            $compatibleRooms = [];
            foreach ($rooms as $room) {
                $rType = $room->type instanceof RoomType ? $room->type->value : (string) $room->type;
                if ($rType === $requiredRoomType && (int) $room->capacity >= (int) $academicClass->student_count) {
                    $compatibleRooms[] = $room;
                }
            }

            if (count($compatibleRooms) === 0) {
                $earlyUnplaced[] = $this->makeDiagnostic(
                    $assignment,
                    $needed,
                    'sem_sala_compativel_capacidade_ou_tipo',
                    'Sem sala compatível (tipo ou lotação)',
                    sprintf(
                        'Nenhuma sala disponível do tipo "%s" comporta os %d estudantes da turma %s (%s).',
                        $requiredRoomType,
                        $academicClass->student_count,
                        $academicClass->code,
                        $subject->name
                    )
                );
                continue;
            }

            $teacherId = (int) $assignment->teacher_id;
            $availableRegimePeriods = array_values(array_filter(
                $regimePeriods,
                fn (Period $p) => empty($teacherBlocked[$teacherId][$p->id])
            ));

            if (count($availableRegimePeriods) === 0) {
                $earlyUnplaced[] = $this->makeDiagnostic(
                    $assignment,
                    $needed,
                    'docente_sem_periodos_disponiveis',
                    'Docente indisponível em todo o regime',
                    sprintf(
                        'O docente %s declarou indisponibilidade em todos os períodos do regime %s para %s (%s).',
                        $assignment->teacher->name,
                        $classRegime,
                        $subject->name,
                        $academicClass->code
                    )
                );
                continue;
            }

            $teacherLoad[$teacherId] = ($teacherLoad[$teacherId] ?? 0) + $needed;
            $classLoad[$academicClass->id] = ($classLoad[$academicClass->id] ?? 0) + $needed;

            $roomIds = array_map(fn (Room $r) => (int) $r->id, $compatibleRooms);
            $periodIds = array_map(fn (Period $p) => (int) $p->id, $availableRegimePeriods);

            for ($i = 0; $i < $needed; $i++) {
                $tasks[] = [
                    'assignment' => $assignment,
                    'assignment_id' => (int) $assignment->id,
                    'academic_class_id' => (int) $academicClass->id,
                    'course_id' => (int) $academicClass->course_id,
                    'teacher_id' => $teacherId,
                    'student_count' => (int) $academicClass->student_count,
                    'weekly_lessons' => (int) $assignment->weekly_lessons,
                    'regime' => $classRegime,
                    'candidate_period_ids' => $periodIds,
                    'candidate_room_ids' => $roomIds,
                ];
            }
        }

        // ============================================================
        // FASE A: Construção com MRV (Minimum Remaining Values)
        // ============================================================
        $remaining = $tasks;
        $placed = [];
        $runtimeUnplaced = [];

        $subjectDayCount = [];
        $assignmentRoomCount = [];
        $classDayUsed = [];

        while (count($remaining) > 0) {
            $bestTaskIndex = null;
            $bestDomainSize = PHP_INT_MAX;
            $bestDegreeScore = -1;
            $bestValidCandidates = [];

            foreach ($remaining as $idx => $task) {
                $tid = $task['teacher_id'];
                $cid = $task['academic_class_id'];
                $validSlots = 0;
                $candidates = [];

                foreach ($task['candidate_period_ids'] as $pid) {
                    if (! empty($teacherBusy[$tid][$pid]) || ! empty($classBusy[$cid][$pid])) {
                        continue;
                    }

                    $freeRoomsForPeriod = [];
                    foreach ($task['candidate_room_ids'] as $rid) {
                        if (empty($roomBusy[$rid][$pid])) {
                            $freeRoomsForPeriod[] = $rid;
                        }
                    }

                    if (count($freeRoomsForPeriod) > 0) {
                        $validSlots += count($freeRoomsForPeriod);
                        $candidates[] = [
                            'period_id' => $pid,
                            'room_ids' => $freeRoomsForPeriod,
                        ];
                    }
                }

                $degreeScore = (($teacherLoad[$tid] ?? 0) + ($classLoad[$cid] ?? 0)) * 100
                    + (100 - min(99, count($task['candidate_room_ids']))) * 10
                    + $task['student_count'];

                if (
                    $validSlots < $bestDomainSize
                    || ($validSlots === $bestDomainSize && $degreeScore > $bestDegreeScore)
                ) {
                    $bestDomainSize = $validSlots;
                    $bestDegreeScore = $degreeScore;
                    $bestTaskIndex = $idx;
                    $bestValidCandidates = $candidates;
                }
            }

            $chosenTask = $remaining[$bestTaskIndex];
            array_splice($remaining, $bestTaskIndex, 1);

            if ($bestDomainSize === 0 || count($bestValidCandidates) === 0) {
                $runtimeUnplaced[] = $chosenTask;
                continue;
            }

            // Escolher o melhor par (period, room) para a construção inicial
            $bestSlotScore = PHP_INT_MAX;
            $chosenPeriodId = null;
            $chosenRoomId = null;

            foreach ($bestValidCandidates as $cand) {
                $pid = $cand['period_id'];
                $period = $periodById[$pid];
                $day = (int) $period->day_of_week;
                $slotOrder = $timelineOrder[$chosenTask['regime']][$day][$pid] ?? 0;

                // Penalizar repetições da mesma disciplina no mesmo dia
                $sameDaySubj = $subjectDayCount[$chosenTask['assignment_id']][$day] ?? 0;
                // Preferir dias ainda não saturados mas que evitem buracos para a turma
                $classDayTotal = $classDayUsed[$chosenTask['academic_class_id']][$day] ?? 0;
                $adjacentBonus = $this->hasAdjacentClassLesson(
                    $chosenTask['academic_class_id'],
                    $chosenTask['regime'],
                    $day,
                    $slotOrder,
                    $daySlots,
                    $classBusy
                ) ? -6 : 0;

                foreach ($cand['room_ids'] as $rid) {
                    $sameRoomBonus = (($assignmentRoomCount[$chosenTask['assignment_id']][$rid] ?? 0) > 0) ? -4 : 0;

                    $score = ($sameDaySubj * 40)
                        + ($classDayTotal * 3)
                        + $adjacentBonus
                        + $sameRoomBonus
                        + ($slotOrder * 0.1);

                    if ($score < $bestSlotScore) {
                        $bestSlotScore = $score;
                        $chosenPeriodId = $pid;
                        $chosenRoomId = $rid;
                    }
                }
            }

            // Registar alocação
            $chosenPeriod = $periodById[$chosenPeriodId];
            foreach ($overlapMap[$chosenPeriodId] ?? [$chosenPeriodId] as $ovPid) {
                $teacherBusy[$chosenTask['teacher_id']][$ovPid] = ($teacherBusy[$chosenTask['teacher_id']][$ovPid] ?? 0) + 1;
                $classBusy[$chosenTask['academic_class_id']][$ovPid] = ($classBusy[$chosenTask['academic_class_id']][$ovPid] ?? 0) + 1;
                $roomBusy[$chosenRoomId][$ovPid] = ($roomBusy[$chosenRoomId][$ovPid] ?? 0) + 1;
            }

            $day = (int) $chosenPeriod->day_of_week;
            $subjectDayCount[$chosenTask['assignment_id']][$day] = ($subjectDayCount[$chosenTask['assignment_id']][$day] ?? 0) + 1;
            $classDayUsed[$chosenTask['academic_class_id']][$day] = ($classDayUsed[$chosenTask['academic_class_id']][$day] ?? 0) + 1;
            $assignmentRoomCount[$chosenTask['assignment_id']][$chosenRoomId] = ($assignmentRoomCount[$chosenTask['assignment_id']][$chosenRoomId] ?? 0) + 1;

            $placed[] = [
                'locked' => false,
                'task' => $chosenTask,
                'assignment_id' => $chosenTask['assignment_id'],
                'academic_class_id' => $chosenTask['academic_class_id'],
                'teacher_id' => $chosenTask['teacher_id'],
                'room_id' => $chosenRoomId,
                'period_id' => $chosenPeriodId,
                'day_of_week' => $day,
                'regime' => $chosenTask['regime'],
                'weekly_lessons' => $chosenTask['weekly_lessons'],
            ];
        }

        // ============================================================
        // FASE B: Otimização por Pesquisa Local (Hill Climbing + SA)
        // ============================================================
        $phaseAEval = $this->evaluateSolution($placed, $lockedPlacements, $timelineOrder);
        $phaseAPenalty = $phaseAEval['penalty'];

        $bestPlaced = $placed;
        $bestEval = $phaseAEval;
        $currentEval = $phaseAEval;
        $iterations = 0;
        $improvements = 0;

        $movableCount = count($placed);
        if ($movableCount > 0) {
            $maxIterations = min(500, max(120, $movableCount * 10));
            $temperature = 14.0;
            $cooling = 0.985;
            mt_srand(42);

            for ($iter = 0; $iter < $maxIterations; $iter++) {
                if ((microtime(true) - $startTime) > 7.5) {
                    break;
                }
                $iterations++;

                $idxA = mt_rand(0, $movableCount - 1);
                $itemA = $placed[$idxA];
                $taskA = $itemA['task'];

                $doSwap = $movableCount > 1 && ($iter % 3 === 2);

                if (! $doSwap) {
                    // Operador MOVE: mover aula para outro (period, room) válido sem quebrar restrições rígidas
                    $oldPid = $itemA['period_id'];
                    $oldRid = $itemA['room_id'];

                    $this->toggleOccupancy($itemA, -1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);

                    $candidateMoves = [];
                    foreach ($taskA['candidate_period_ids'] as $candPid) {
                        if (! empty($teacherBusy[$taskA['teacher_id']][$candPid]) || ! empty($classBusy[$taskA['academic_class_id']][$candPid])) {
                            continue;
                        }
                        foreach ($taskA['candidate_room_ids'] as $candRid) {
                            if (empty($roomBusy[$candRid][$candPid]) && ! ($candPid === $oldPid && $candRid === $oldRid)) {
                                $candidateMoves[] = [$candPid, $candRid];
                            }
                        }
                    }

                    if (count($candidateMoves) === 0) {
                        $this->toggleOccupancy($itemA, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                        $temperature *= $cooling;
                        continue;
                    }

                    // Amostragem controlada de até 16 movimentos candidatos
                    shuffle($candidateMoves);
                    $sample = array_slice($candidateMoves, 0, 16);

                    $bestCandMove = null;
                    $bestCandEval = null;

                    foreach ($sample as [$candPid, $candRid]) {
                        $placed[$idxA]['period_id'] = $candPid;
                        $placed[$idxA]['room_id'] = $candRid;
                        $placed[$idxA]['day_of_week'] = (int) $periodById[$candPid]->day_of_week;

                        $eval = $this->evaluateSolution($placed, $lockedPlacements, $timelineOrder);
                        if ($bestCandEval === null || $eval['penalty'] < $bestCandEval['penalty']) {
                            $bestCandEval = $eval;
                            $bestCandMove = [$candPid, $candRid];
                        }
                    }

                    $delta = $bestCandEval['penalty'] - $currentEval['penalty'];
                    $accept = $delta < 0 || ($delta > 0 && $temperature > 0.25 && (mt_rand(1, 1000) / 1000) < exp(-$delta / $temperature));

                    if ($accept && $bestCandMove !== null) {
                        $placed[$idxA]['period_id'] = $bestCandMove[0];
                        $placed[$idxA]['room_id'] = $bestCandMove[1];
                        $placed[$idxA]['day_of_week'] = (int) $periodById[$bestCandMove[0]]->day_of_week;
                        $this->toggleOccupancy($placed[$idxA], 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                        $currentEval = $bestCandEval;

                        if ($currentEval['penalty'] < $bestEval['penalty']) {
                            $bestPlaced = $placed;
                            $bestEval = $currentEval;
                            $improvements++;
                        }
                    } else {
                        $placed[$idxA] = $itemA;
                        $this->toggleOccupancy($itemA, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                    }
                } else {
                    // Operador SWAP: trocar slots de duas aulas móveis se ambos forem compatíveis
                    $idxB = mt_rand(0, $movableCount - 1);
                    if ($idxA === $idxB) {
                        $temperature *= $cooling;
                        continue;
                    }

                    $itemB = $placed[$idxB];
                    $taskB = $itemB['task'];

                    if (
                        ! in_array($itemB['period_id'], $taskA['candidate_period_ids'], true)
                        || ! in_array($itemA['period_id'], $taskB['candidate_period_ids'], true)
                    ) {
                        $temperature *= $cooling;
                        continue;
                    }

                    $this->toggleOccupancy($itemA, -1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                    $this->toggleOccupancy($itemB, -1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);

                    // Verificar disponibilidade de docente/turma após remoção mútua
                    $canAB = empty($teacherBusy[$taskA['teacher_id']][$itemB['period_id']])
                        && empty($classBusy[$taskA['academic_class_id']][$itemB['period_id']]);
                    $canBA = empty($teacherBusy[$taskB['teacher_id']][$itemA['period_id']])
                        && empty($classBusy[$taskB['academic_class_id']][$itemA['period_id']]);

                    $newRoomA = $this->pickAvailableRoom($taskA['candidate_room_ids'], $itemB['period_id'], $roomBusy, $itemB['room_id']);
                    if ($canAB && $canBA && $newRoomA !== null) {
                        // Reservar temporariamente sala A no período B para escolher sala B no período A
                        foreach ($overlapMap[$itemB['period_id']] ?? [$itemB['period_id']] as $ovPid) {
                            $roomBusy[$newRoomA][$ovPid] = ($roomBusy[$newRoomA][$ovPid] ?? 0) + 1;
                        }
                        foreach ($overlapMap[$itemB['period_id']] ?? [$itemB['period_id']] as $ovPid) {
                            $teacherBusy[$taskA['teacher_id']][$ovPid] = ($teacherBusy[$taskA['teacher_id']][$ovPid] ?? 0) + 1;
                            $classBusy[$taskA['academic_class_id']][$ovPid] = ($classBusy[$taskA['academic_class_id']][$ovPid] ?? 0) + 1;
                        }

                        $canBAAfter = empty($teacherBusy[$taskB['teacher_id']][$itemA['period_id']])
                            && empty($classBusy[$taskB['academic_class_id']][$itemA['period_id']]);
                        $newRoomB = $canBAAfter
                            ? $this->pickAvailableRoom($taskB['candidate_room_ids'], $itemA['period_id'], $roomBusy, $itemA['room_id'])
                            : null;

                        // Reverter reserva temporária de A antes de decidir
                        foreach ($overlapMap[$itemB['period_id']] ?? [$itemB['period_id']] as $ovPid) {
                            $roomBusy[$newRoomA][$ovPid]--;
                            $teacherBusy[$taskA['teacher_id']][$ovPid]--;
                            $classBusy[$taskA['academic_class_id']][$ovPid]--;
                        }

                        if ($newRoomB !== null) {
                            $placed[$idxA]['period_id'] = $itemB['period_id'];
                            $placed[$idxA]['room_id'] = $newRoomA;
                            $placed[$idxA]['day_of_week'] = (int) $periodById[$itemB['period_id']]->day_of_week;

                            $placed[$idxB]['period_id'] = $itemA['period_id'];
                            $placed[$idxB]['room_id'] = $newRoomB;
                            $placed[$idxB]['day_of_week'] = (int) $periodById[$itemA['period_id']]->day_of_week;

                            $eval = $this->evaluateSolution($placed, $lockedPlacements, $timelineOrder);
                            $delta = $eval['penalty'] - $currentEval['penalty'];
                            $accept = $delta < 0 || ($delta > 0 && $temperature > 0.25 && (mt_rand(1, 1000) / 1000) < exp(-$delta / $temperature));

                            if ($accept) {
                                $this->toggleOccupancy($placed[$idxA], 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                                $this->toggleOccupancy($placed[$idxB], 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                                $currentEval = $eval;

                                if ($currentEval['penalty'] < $bestEval['penalty']) {
                                    $bestPlaced = $placed;
                                    $bestEval = $currentEval;
                                    $improvements++;
                                }
                            } else {
                                $placed[$idxA] = $itemA;
                                $placed[$idxB] = $itemB;
                                $this->toggleOccupancy($itemA, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                                $this->toggleOccupancy($itemB, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                            }
                        } else {
                            $this->toggleOccupancy($itemA, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                            $this->toggleOccupancy($itemB, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                        }
                    } else {
                        $this->toggleOccupancy($itemA, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                        $this->toggleOccupancy($itemB, 1, $overlapMap, $teacherBusy, $classBusy, $roomBusy);
                    }
                }

                $temperature *= $cooling;
            }
        }

        // Consolidar aulas propostas
        $roomMap = $rooms->keyBy('id');
        $proposedSchedules = [];

        foreach ($bestPlaced as $item) {
            /** @var Assignment $assignment */
            $assignment = $item['task']['assignment'];
            $period = $periodById[$item['period_id']];
            $room = $roomMap->get($item['room_id']);

            $proposedSchedules[] = [
                'semester_id' => $semesterId,
                'assignment_id' => (int) $assignment->id,
                'academic_class_id' => (int) $assignment->academic_class_id,
                'course_id' => (int) $assignment->academicClass->course_id,
                'course_code' => $assignment->academicClass->course?->code,
                'teacher_id' => (int) $assignment->teacher_id,
                'room_id' => (int) $item['room_id'],
                'period_id' => (int) $item['period_id'],
                'subject_code' => $assignment->subject->code,
                'subject_name' => $assignment->subject->name,
                'class_code' => $assignment->academicClass->code,
                'teacher_name' => $assignment->teacher->name,
                'room_code' => $room?->code ?? '',
                'day_of_week' => (int) $period->day_of_week,
                'start_time' => $this->conflicts->formatTime($period->start_time),
                'end_time' => $this->conflicts->formatTime($period->end_time),
                'regime' => $period->regime instanceof Regime ? $period->regime->value : (string) $period->regime,
            ];
        }

        // Agrupar falhas de alocação em tempo de execução por atribuição com causa real
        $runtimeGrouped = [];
        foreach ($runtimeUnplaced as $task) {
            $aid = $task['assignment_id'];
            if (! isset($runtimeGrouped[$aid])) {
                $runtimeGrouped[$aid] = [
                    'task' => $task,
                    'count' => 0,
                ];
            }
            $runtimeGrouped[$aid]['count']++;
        }

        $diagnostics = $earlyUnplaced;
        foreach ($runtimeGrouped as $entry) {
            $task = $entry['task'];
            $count = $entry['count'];
            $assignment = $task['assignment'];

            $reason = $this->diagnoseRuntimeFailure(
                $task,
                $teacherBusy,
                $classBusy,
                $roomBusy
            );

            $diagnostics[] = $this->makeDiagnostic(
                $assignment,
                $count,
                $reason['code'],
                $reason['label'],
                $reason['details']
            );
        }

        $placedCount = count($proposedSchedules);
        $unplacedCount = max(0, $totalLessons - $placedCount);

        $completionRate = $totalLessons > 0
            ? round(($placedCount / $totalLessons) * 100, 2)
            : 100.0;

        $qualityScore = $this->computeQualityScore(
            $totalLessons,
            $placedCount,
            $bestEval
        );

        $status = 'completed';
        if ($totalLessons > 0 && $placedCount === 0) {
            $status = 'failed';
        } elseif ($unplacedCount > 0) {
            $status = 'partial';
        }

        return [
            'status' => $status,
            'total_lessons' => $totalLessons,
            'placed_lessons' => $placedCount,
            'unplaced_lessons' => $unplacedCount,
            'replace_schedule_ids' => $replaceScheduleIds,
            'proposed_schedules' => $proposedSchedules,
            'diagnostics' => $diagnostics,
            'quality_score' => $qualityScore,
            'quality_metrics' => [
                'completion_rate' => $completionRate,
                'class_gaps' => $bestEval['class_gaps'],
                'teacher_gaps' => $bestEval['teacher_gaps'],
                'excessive_daily_repeats' => $bestEval['excessive_daily_repeats'],
                'room_switches' => $bestEval['room_switches'],
                'phase_a_penalty' => round($phaseAPenalty, 2),
                'phase_b_penalty' => round($bestEval['penalty'], 2),
                'iterations' => $iterations,
                'improvements' => $improvements,
                'duration_ms' => (int) round((microtime(true) - $startTime) * 1000),
            ],
        ];
    }

    /**
     * Contrato legado compatível com Fase 2.
     */
    public function generateForCourse(int $semesterId, int $courseId): array
    {
        return $this->generate($semesterId, $courseId);
    }

    private function toggleOccupancy(
        array $item,
        int $delta,
        array $overlapMap,
        array &$teacherBusy,
        array &$classBusy,
        array &$roomBusy
    ): void {
        $pid = $item['period_id'];
        foreach ($overlapMap[$pid] ?? [$pid] as $ovPid) {
            $teacherBusy[$item['teacher_id']][$ovPid] = max(0, ($teacherBusy[$item['teacher_id']][$ovPid] ?? 0) + $delta);
            $classBusy[$item['academic_class_id']][$ovPid] = max(0, ($classBusy[$item['academic_class_id']][$ovPid] ?? 0) + $delta);
            $roomBusy[$item['room_id']][$ovPid] = max(0, ($roomBusy[$item['room_id']][$ovPid] ?? 0) + $delta);
        }
    }

    private function pickAvailableRoom(array $candidateRoomIds, int $periodId, array $roomBusy, int $preferredRoomId): ?int
    {
        if (in_array($preferredRoomId, $candidateRoomIds, true) && empty($roomBusy[$preferredRoomId][$periodId])) {
            return $preferredRoomId;
        }

        foreach ($candidateRoomIds as $rid) {
            if (empty($roomBusy[$rid][$periodId])) {
                return $rid;
            }
        }

        return null;
    }

    private function hasAdjacentClassLesson(
        int $classId,
        string $regime,
        int $day,
        int $slotOrder,
        array $daySlots,
        array $classBusy
    ): bool {
        $slots = $daySlots[$regime][$day] ?? [];
        foreach ([$slotOrder - 1, $slotOrder + 1] as $neighborIdx) {
            if (isset($slots[$neighborIdx])) {
                $neighborPid = $slots[$neighborIdx];
                if (! empty($classBusy[$classId][$neighborPid])) {
                    return true;
                }
            }
        }

        return false;
    }

    private function evaluateSolution(array $placed, array $lockedPlacements, array $timelineOrder): array
    {
        $classDaySlots = [];
        $teacherDaySlots = [];
        $assignmentDayCounts = [];
        $assignmentMeta = [];
        $classDayTotalCounts = [];

        $all = array_merge($lockedPlacements, $placed);

        foreach ($all as $item) {
            $reg = $item['regime'];
            $day = $item['day_of_week'];
            $pid = $item['period_id'];
            $order = $timelineOrder[$reg][$day][$pid] ?? 0;

            $classDaySlots[$item['academic_class_id']][$day][] = [
                'order' => $order,
                'room_id' => $item['room_id'],
            ];
            $teacherDaySlots[$item['teacher_id']][$day][] = $order;

            if (! $item['locked']) {
                $aid = $item['assignment_id'];
                $assignmentDayCounts[$aid][$day] = ($assignmentDayCounts[$aid][$day] ?? 0) + 1;
                $assignmentMeta[$aid] = [
                    'weekly_lessons' => $item['weekly_lessons'],
                    'days_available' => max(1, count($timelineOrder[$reg] ?? [])),
                ];
            }

            $classDayTotalCounts[$item['academic_class_id']][$day] = ($classDayTotalCounts[$item['academic_class_id']][$day] ?? 0) + 1;
        }

        $classGaps = 0;
        $roomSwitches = 0;
        foreach ($classDaySlots as $days) {
            foreach ($days as $entries) {
                if (count($entries) <= 1) {
                    continue;
                }
                usort($entries, fn ($a, $b) => $a['order'] <=> $b['order']);
                $minOrder = $entries[0]['order'];
                $maxOrder = $entries[count($entries) - 1]['order'];
                $uniqueOrders = count(array_unique(array_column($entries, 'order')));
                $classGaps += max(0, ($maxOrder - $minOrder + 1) - $uniqueOrders);

                for ($i = 1; $i < count($entries); $i++) {
                    if ($entries[$i]['room_id'] !== $entries[$i - 1]['room_id']) {
                        $roomSwitches++;
                    }
                }
            }
        }

        $teacherGaps = 0;
        foreach ($teacherDaySlots as $days) {
            foreach ($days as $orders) {
                if (count($orders) <= 1) {
                    continue;
                }
                sort($orders);
                $minOrder = $orders[0];
                $maxOrder = $orders[count($orders) - 1];
                $uniqueOrders = count(array_unique($orders));
                $teacherGaps += max(0, ($maxOrder - $minOrder + 1) - $uniqueOrders);
            }
        }

        $excessiveRepeats = 0;
        $mildRepeats = 0;
        foreach ($assignmentDayCounts as $aid => $days) {
            $meta = $assignmentMeta[$aid];
            $idealMaxPerDay = max(1, (int) ceil($meta['weekly_lessons'] / $meta['days_available']));
            foreach ($days as $count) {
                if ($count > $idealMaxPerDay) {
                    $excessiveRepeats += ($count - $idealMaxPerDay);
                } elseif ($count > 1) {
                    $mildRepeats += ($count - 1);
                }
            }
        }

        $spreadPenalty = 0;
        foreach ($classDayTotalCounts as $days) {
            $maxDay = max($days);
            $minDay = min($days);
            if ($maxDay - $minDay > 2) {
                $spreadPenalty += ($maxDay - $minDay - 2);
            }
        }

        $penalty = ($classGaps * 10.0)
            + ($teacherGaps * 6.0)
            + ($excessiveRepeats * 14.0)
            + ($mildRepeats * 3.0)
            + ($roomSwitches * 3.0)
            + ($spreadPenalty * 2.0);

        return [
            'penalty' => $penalty,
            'class_gaps' => $classGaps,
            'teacher_gaps' => $teacherGaps,
            'excessive_daily_repeats' => $excessiveRepeats,
            'room_switches' => $roomSwitches,
        ];
    }

    private function computeQualityScore(int $totalLessons, int $placedCount, array $eval): float
    {
        if ($totalLessons === 0) {
            return 100.0;
        }
        if ($placedCount === 0) {
            return 0.0;
        }

        $coverageScore = ($placedCount / $totalLessons) * 65.0;
        $normalizedPenalty = $eval['penalty'] / max(1, $placedCount);
        $softScore = max(0.0, 35.0 * exp(-0.08 * $normalizedPenalty));

        return round(min(100.0, $coverageScore + $softScore), 2);
    }

    private function diagnoseRuntimeFailure(
        array $task,
        array $teacherBusy,
        array $classBusy,
        array $roomBusy
    ): array {
        $tid = $task['teacher_id'];
        $cid = $task['academic_class_id'];

        $teacherFreeCount = 0;
        $classFreeCount = 0;
        $bothFreeCount = 0;
        $roomFreeWhenBothFree = 0;

        foreach ($task['candidate_period_ids'] as $pid) {
            $tFree = empty($teacherBusy[$tid][$pid]);
            $cFree = empty($classBusy[$cid][$pid]);
            if ($tFree) {
                $teacherFreeCount++;
            }
            if ($cFree) {
                $classFreeCount++;
            }
            if ($tFree && $cFree) {
                $bothFreeCount++;
                foreach ($task['candidate_room_ids'] as $rid) {
                    if (empty($roomBusy[$rid][$pid])) {
                        $roomFreeWhenBothFree++;
                    }
                }
            }
        }

        if ($bothFreeCount > 0 && $roomFreeWhenBothFree === 0) {
            return [
                'code' => 'salas_compativeis_ocupadas',
                'label' => 'Salas compatíveis ocupadas',
                'details' => sprintf(
                    'Turma %s e docente possuem %d janela(s) em comum, mas todas as salas compatíveis já estão ocupadas nesses horários.',
                    $task['assignment']->academicClass->code,
                    $bothFreeCount
                ),
            ];
        }

        if ($teacherFreeCount === 0) {
            return [
                'code' => 'docente_sem_horarios_livres',
                'label' => 'Docente sem períodos livres',
                'details' => sprintf(
                    'O docente %s já tem todos os seus períodos disponíveis ocupados noutras aulas.',
                    $task['assignment']->teacher->name
                ),
            ];
        }

        if ($classFreeCount === 0) {
            return [
                'code' => 'turma_sem_horarios_livres',
                'label' => 'Turma sem períodos livres',
                'details' => sprintf(
                    'A turma %s já atingiu a ocupação máxima dos períodos disponíveis do seu regime.',
                    $task['assignment']->academicClass->code
                ),
            ];
        }

        return [
            'code' => 'conflito_horario_turma_docente_sala',
            'label' => 'Sem intersecção livre turma/docente',
            'details' => sprintf(
                'Não houve coincidência entre os horários livres do docente %s e os da turma %s.',
                $task['assignment']->teacher->name,
                $task['assignment']->academicClass->code
            ),
        ];
    }

    private function makeDiagnostic(
        Assignment $assignment,
        int $missingLessons,
        string $reasonCode,
        string $reasonLabel,
        string $details
    ): array {
        return [
            'assignment_id' => $assignment->id,
            'course_id' => $assignment->academicClass?->course_id,
            'course_code' => $assignment->academicClass?->course?->code,
            'class_code' => $assignment->academicClass?->code,
            'subject_code' => $assignment->subject?->code,
            'subject_name' => $assignment->subject?->name,
            'teacher_name' => $assignment->teacher?->name,
            'missing_lessons' => $missingLessons,
            'reason_code' => $reasonCode,
            'reason_label' => $reasonLabel,
            'details' => $details,
        ];
    }
}
