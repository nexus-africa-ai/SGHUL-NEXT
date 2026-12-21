<?php

namespace App\Services;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
use Illuminate\Database\ConnectionInterface;
use Illuminate\Support\Facades\Hash;
use RuntimeException;

class LegacyMigrationService
{
    public const LEGACY_TABLES = [
        'departamento',
        'curso',
        'docente',
        'disciplina',
        'sala',
        'turma',
        'periodo',
        'semestre',
        'utilizador',
        'atribuicao',
        'horario',
        'indisponivel',
        'publicacao',
    ];

    public const TARGET_TABLES = [
        'departments',
        'courses',
        'teachers',
        'subjects',
        'rooms',
        'classes',
        'periods',
        'semesters',
        'users',
        'assignments',
        'schedules',
        'teacher_unavailabilities',
        'schedule_publications',
    ];

    /**
     * Executa auditoria completa ao schema/dados legados e verifica se a migração pode avançar sem perda de dados.
     *
     * @return array<string, mixed>
     */
    public function audit(
        ConnectionInterface $legacy,
        ConnectionInterface $target,
        ?string $samplePassword = null,
        bool $allowNonEmpty = false,
        bool $skipConflictingSchedules = false
    ): array {
        $errors = [];
        $warnings = [];
        $skippedSchedules = [];

        $schemaBuilderLegacy = $legacy->getSchemaBuilder();
        foreach (self::LEGACY_TABLES as $table) {
            if (! $schemaBuilderLegacy->hasTable($table)) {
                $errors[] = [
                    'table' => $table,
                    'record_id' => null,
                    'type' => 'missing_legacy_table',
                    'message' => "Tabela legada obrigatória '{$table}' não encontrada na ligação legacy_mysql.",
                ];
            }
        }

        if ($errors !== []) {
            return [
                'compatible' => false,
                'checked_at' => now()->toIso8601String(),
                'errors' => $errors,
                'warnings' => $warnings,
                'skipped_schedules' => [],
                'counts' => [],
                'hash_sample_verified' => null,
            ];
        }

        // Protecção contra escrita acidental numa base destino já povoada
        $targetNonEmpty = [];
        foreach (self::TARGET_TABLES as $targetTable) {
            $count = (int) $target->table($targetTable)->count();
            if ($count > 0) {
                $targetNonEmpty[$targetTable] = $count;
            }
        }

        if ($targetNonEmpty !== [] && ! $allowNonEmpty) {
            $errors[] = [
                'table' => 'target_database',
                'record_id' => null,
                'type' => 'target_not_empty',
                'message' => 'A base de dados destino já contém registos (' . implode(', ', array_keys($targetNonEmpty)) . '). Execute sobre uma base limpa migrada ou passe explicitamente --allow-non-empty.',
                'details' => $targetNonEmpty,
            ];
        }

        $datasets = [
            'departamento' => $legacy->table('departamento')->orderBy('id')->get(),
            'curso' => $legacy->table('curso')->orderBy('id')->get(),
            'docente' => $legacy->table('docente')->orderBy('id')->get(),
            'disciplina' => $legacy->table('disciplina')->orderBy('id')->get(),
            'sala' => $legacy->table('sala')->orderBy('id')->get(),
            'turma' => $legacy->table('turma')->orderBy('id')->get(),
            'periodo' => $legacy->table('periodo')->orderBy('id')->get(),
            'semestre' => $legacy->table('semestre')->orderBy('id')->get(),
            'utilizador' => $legacy->table('utilizador')->orderBy('id')->get(),
            'atribuicao' => $legacy->table('atribuicao')->orderBy('id')->get(),
            'horario' => $legacy->table('horario')->orderBy('id')->get(),
            'indisponivel' => $legacy->table('indisponivel')->get(),
            'publicacao' => $legacy->table('publicacao')->get(),
        ];

        $transientAttemptsCount = $schemaBuilderLegacy->hasTable('tentativa')
            ? (int) $legacy->table('tentativa')->count()
            : 0;
        if ($transientAttemptsCount > 0) {
            $warnings[] = [
                'table' => 'tentativa',
                'record_id' => null,
                'type' => 'transient_security_table',
                'message' => "A tabela legada 'tentativa' contém {$transientAttemptsCount} registo(s) temporários de bloqueio de login que não precisam de ser migrados para 'login_attempts'.",
            ];
        }

        // Mapas de IDs e detecção de duplicados / campos inválidos
        $depIds = [];
        $depNames = [];
        foreach ($datasets['departamento'] as $row) {
            $id = (int) $row->id;
            $name = trim((string) ($row->nome ?? ''));
            if ($id <= 0 || $name === '') {
                $errors[] = ['table' => 'departamento', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Departamento ID {$row->id} com ID inválido ou nome em falta."];
            }
            $norm = mb_strtolower($name);
            if ($norm !== '' && isset($depNames[$norm])) {
                $errors[] = ['table' => 'departamento', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Departamento duplicado '{$name}' (IDs {$depNames[$norm]} e {$row->id})."];
            }
            $depNames[$norm] = $id;
            $depIds[$id] = $row;
        }

        $courseIds = [];
        $courseCodes = [];
        foreach ($datasets['curso'] as $row) {
            $id = (int) $row->id;
            $code = trim((string) ($row->codigo ?? ''));
            $name = trim((string) ($row->nome ?? ''));
            if ($id <= 0 || $code === '' || $name === '' || (int) $row->duracao <= 0) {
                $errors[] = ['table' => 'curso', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Curso ID {$row->id} com código, nome ou duração inválidos."];
            }
            if (! isset($depIds[(int) $row->id_departamento])) {
                $errors[] = ['table' => 'curso', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Curso ID {$row->id} referencia departamento inexistente ({$row->id_departamento})."];
            }
            $normCode = mb_strtolower($code);
            if ($normCode !== '' && isset($courseCodes[$normCode])) {
                $errors[] = ['table' => 'curso', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Código de curso duplicado '{$code}'."];
            }
            $courseCodes[$normCode] = $id;
            $courseIds[$id] = $row;
        }

        $teacherIds = [];
        $teacherCodes = [];
        foreach ($datasets['docente'] as $row) {
            $id = (int) $row->id;
            $code = trim((string) ($row->codigo ?? ''));
            $name = trim((string) ($row->nome ?? ''));
            if ($id <= 0 || $code === '' || $name === '') {
                $errors[] = ['table' => 'docente', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Docente ID {$row->id} com código ou nome em falta."];
            }
            if (! isset($depIds[(int) $row->id_departamento])) {
                $errors[] = ['table' => 'docente', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Docente ID {$row->id} referencia departamento inexistente ({$row->id_departamento})."];
            }
            $normCode = mb_strtolower($code);
            if ($normCode !== '' && isset($teacherCodes[$normCode])) {
                $errors[] = ['table' => 'docente', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Código de docente duplicado '{$code}'."];
            }
            $teacherCodes[$normCode] = $id;
            $teacherIds[$id] = $row;
        }

        $subjectIds = [];
        $subjectCodes = [];
        foreach ($datasets['disciplina'] as $row) {
            $id = (int) $row->id;
            $code = trim((string) ($row->codigo ?? ''));
            $name = trim((string) ($row->nome ?? ''));
            if ($id <= 0 || $code === '' || $name === '' || (int) $row->carga_horaria <= 0) {
                $errors[] = ['table' => 'disciplina', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Disciplina ID {$row->id} com código, nome ou carga horária inválidos."];
            }
            if (! isset($depIds[(int) $row->id_departamento])) {
                $errors[] = ['table' => 'disciplina', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Disciplina ID {$row->id} referencia departamento inexistente ({$row->id_departamento})."];
            }
            $normCode = mb_strtolower($code);
            if ($normCode !== '' && isset($subjectCodes[$normCode])) {
                $errors[] = ['table' => 'disciplina', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Código de disciplina duplicado '{$code}'."];
            }
            $subjectCodes[$normCode] = $id;
            $subjectIds[$id] = $row;
        }

        $roomIds = [];
        $roomCodes = [];
        foreach ($datasets['sala'] as $row) {
            $id = (int) $row->id;
            $code = trim((string) ($row->codigo ?? ''));
            $normalizedType = $this->normalizeRoomType((string) ($row->tipo ?? ''));
            if ($id <= 0 || $code === '' || (int) $row->capacidade <= 0) {
                $errors[] = ['table' => 'sala', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Sala ID {$row->id} com código ou capacidade inválidos."];
            }
            if ($normalizedType === null) {
                $errors[] = ['table' => 'sala', 'record_id' => $row->id, 'type' => 'invalid_enum_value', 'message' => "Sala '{$code}' possui tipo não reconhecido ('{$row->tipo}'). Esperado: " . implode(', ', RoomType::values()) . '.'];
            }
            $normCode = mb_strtolower($code);
            if ($normCode !== '' && isset($roomCodes[$normCode])) {
                $errors[] = ['table' => 'sala', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Código de sala duplicado '{$code}'."];
            }
            $roomCodes[$normCode] = $id;
            $roomIds[$id] = $row;
        }

        $classIds = [];
        $classCodes = [];
        foreach ($datasets['turma'] as $row) {
            $id = (int) $row->id;
            $code = trim((string) ($row->codigo ?? ''));
            $regime = trim((string) ($row->regime ?? ''));
            if ($id <= 0 || $code === '' || (int) $row->ano <= 0 || (int) $row->num_alunos < 0) {
                $errors[] = ['table' => 'turma', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Turma ID {$row->id} com código, ano ou número de alunos inválidos."];
            }
            if (! in_array($regime, Regime::values(), true)) {
                $errors[] = ['table' => 'turma', 'record_id' => $row->id, 'type' => 'invalid_enum_value', 'message' => "Turma '{$code}' possui regime inválido ('{$regime}')."];
            }
            if (! isset($courseIds[(int) $row->id_curso])) {
                $errors[] = ['table' => 'turma', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Turma ID {$row->id} referencia curso inexistente ({$row->id_curso})."];
            }
            $normCode = mb_strtolower($code);
            if ($normCode !== '' && isset($classCodes[$normCode])) {
                $errors[] = ['table' => 'turma', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Código de turma duplicado '{$code}'."];
            }
            $classCodes[$normCode] = $id;
            $classIds[$id] = $row;
        }

        $periodIds = [];
        $periodKeys = [];
        foreach ($datasets['periodo'] as $row) {
            $id = (int) $row->id;
            $day = (int) $row->dia;
            $start = $this->normalizeTime((string) $row->hora_inicio);
            $end = $this->normalizeTime((string) $row->hora_fim);
            $regime = trim((string) ($row->regime ?? ''));

            if ($id <= 0 || $day < 0 || $day > 5 || $start >= $end) {
                $errors[] = ['table' => 'periodo', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Período ID {$row->id} com dia ({$day}) ou intervalo horário ({$start}-{$end}) inválidos."];
            }
            if (! in_array($regime, Regime::values(), true)) {
                $errors[] = ['table' => 'periodo', 'record_id' => $row->id, 'type' => 'invalid_enum_value', 'message' => "Período ID {$row->id} possui regime inválido ('{$regime}')."];
            }
            $uniqueKey = "{$day}|{$start}|{$regime}";
            if (isset($periodKeys[$uniqueKey])) {
                $errors[] = ['table' => 'periodo', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Período duplicado para ({$uniqueKey})."];
            }
            $periodKeys[$uniqueKey] = $id;
            $periodIds[$id] = $row;
        }

        $semesterIds = [];
        $semesterNames = [];
        foreach ($datasets['semestre'] as $row) {
            $id = (int) $row->id;
            $name = trim((string) ($row->nome ?? ''));
            if ($id <= 0 || $name === '') {
                $errors[] = ['table' => 'semestre', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Semestre ID {$row->id} com nome em falta."];
            }
            $norm = mb_strtolower($name);
            if ($norm !== '' && isset($semesterNames[$norm])) {
                $errors[] = ['table' => 'semestre', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Nome de semestre duplicado '{$name}'."];
            }
            $semesterNames[$norm] = $id;
            $semesterIds[$id] = $row;
        }

        $userEmails = [];
        $userTeacherIds = [];
        foreach ($datasets['utilizador'] as $row) {
            $id = (int) $row->id;
            $name = trim((string) ($row->nome ?? ''));
            $email = mb_strtolower(trim((string) ($row->email ?? '')));
            $role = trim((string) ($row->perfil ?? ''));

            if ($id <= 0 || $name === '' || $email === '' || ! filter_var($email, FILTER_VALIDATE_EMAIL)) {
                $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Utilizador ID {$row->id} com nome ou e-mail inválido ('{$row->email}')."];
            }
            if (isset($userEmails[$email])) {
                $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "E-mail duplicado após normalização: '{$email}'."];
            }
            $userEmails[$email] = $id;

            if (! in_array($role, UserRole::values(), true)) {
                $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'invalid_enum_value', 'message' => "Utilizador '{$email}' possui perfil inválido ('{$role}')."];
            }

            $hashInfo = Hash::info((string) ($row->senha ?? ''));
            if (empty($row->senha) || ($hashInfo['algoName'] ?? 'unknown') === 'unknown') {
                $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'incompatible_password_hash', 'message' => "Hash de palavra-passe incompatível no utilizador ID {$row->id} ({$email})."];
            }

            if ($row->id_curso !== null && ! isset($courseIds[(int) $row->id_curso])) {
                $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Utilizador '{$email}' referencia curso inexistente ({$row->id_curso})."];
            }
            if ($row->id_departamento !== null && ! isset($depIds[(int) $row->id_departamento])) {
                $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Utilizador '{$email}' referencia departamento inexistente ({$row->id_departamento})."];
            }
            if ($row->id_docente !== null) {
                $tId = (int) $row->id_docente;
                if (! isset($teacherIds[$tId])) {
                    $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Utilizador '{$email}' referencia docente inexistente ({$tId})."];
                } elseif (isset($userTeacherIds[$tId]) && in_array($role, ['docente', 'director', 'chefe'], true)) {
                    $errors[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Mais de um utilizador associado ao mesmo docente ID {$tId}."];
                }
                if (in_array($role, ['docente', 'director', 'chefe'], true)) {
                    $userTeacherIds[$tId] = $id;
                }
            }

            if ($role === 'director' && $row->id_curso === null) {
                $warnings[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'missing_role_scope', 'message' => "Director de Curso '{$email}' não tem 'id_curso' associado na base legada; associe o curso após a migração."];
            }
            if ($role === 'chefe' && $row->id_departamento === null) {
                $warnings[] = ['table' => 'utilizador', 'record_id' => $row->id, 'type' => 'missing_role_scope', 'message' => "Chefe de Departamento '{$email}' não tem 'id_departamento' associado na base legada; associe o departamento após a migração."];
            }
        }

        $hashSampleVerified = null;
        if ($samplePassword !== null && $samplePassword !== '') {
            $matched = $datasets['utilizador']->first(fn ($u) => Hash::check($samplePassword, (string) $u->senha));
            $hashSampleVerified = $matched ? $matched->email : false;
        }

        $assignmentIds = [];
        $assignmentUniqueKeys = [];
        foreach ($datasets['atribuicao'] as $row) {
            $id = (int) $row->id;
            $semId = (int) $row->id_semestre;
            $clsId = (int) $row->id_turma;
            $subId = (int) $row->id_disciplina;
            $tId = $row->id_docente !== null ? (int) $row->id_docente : null;

            if ($id <= 0 || (int) $row->aulas_semana <= 0) {
                $errors[] = ['table' => 'atribuicao', 'record_id' => $row->id, 'type' => 'invalid_required_field', 'message' => "Atribuição ID {$row->id} com número de aulas semanal inválido ({$row->aulas_semana})."];
            }
            if (! isset($semesterIds[$semId])) {
                $errors[] = ['table' => 'atribuicao', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Atribuição ID {$row->id} referencia semestre inexistente ({$semId})."];
            }
            if (! isset($classIds[$clsId])) {
                $errors[] = ['table' => 'atribuicao', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Atribuição ID {$row->id} referencia turma inexistente ({$clsId})."];
            }
            if (! isset($subjectIds[$subId])) {
                $errors[] = ['table' => 'atribuicao', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Atribuição ID {$row->id} referencia disciplina inexistente ({$subId})."];
            }
            if ($tId !== null && ! isset($teacherIds[$tId])) {
                $errors[] = ['table' => 'atribuicao', 'record_id' => $row->id, 'type' => 'broken_foreign_key', 'message' => "Atribuição ID {$row->id} referencia docente inexistente ({$tId})."];
            }

            $uKey = "{$semId}|{$clsId}|{$subId}";
            if (isset($assignmentUniqueKeys[$uKey])) {
                $errors[] = ['table' => 'atribuicao', 'record_id' => $row->id, 'type' => 'duplicate_record', 'message' => "Atribuição duplicada para (semestre, turma, disciplina) = ({$uKey})."];
            }
            $assignmentUniqueKeys[$uKey] = $id;
            $assignmentIds[$id] = $row;
        }

        // Indisponibilidades
        $unavailMap = [];
        foreach ($datasets['indisponivel'] as $row) {
            $tId = (int) $row->id_docente;
            $pId = (int) $row->id_periodo;
            if (! isset($teacherIds[$tId]) || ! isset($periodIds[$pId])) {
                $errors[] = ['table' => 'indisponivel', 'record_id' => "{$tId}-{$pId}", 'type' => 'broken_foreign_key', 'message' => "Indisponibilidade ({$tId}, {$pId}) referencia docente ou período inexistente."];
                continue;
            }
            $unavailMap[$tId][] = $periodIds[$pId];
        }

        // Publicações
        foreach ($datasets['publicacao'] as $row) {
            if (! isset($semesterIds[(int) $row->id_semestre]) || ! isset($courseIds[(int) $row->id_curso])) {
                $errors[] = ['table' => 'publicacao', 'record_id' => "{$row->id_semestre}-{$row->id_curso}", 'type' => 'broken_foreign_key', 'message' => "Publicação ({$row->id_semestre}, {$row->id_curso}) referencia semestre ou curso inexistente."];
            }
        }

        // Horários e detecção de conflitos (unicidade, sobreposição, lotação, indisponibilidade, regime)
        $seenTeacherPeriod = [];
        $seenClassPeriod = [];
        $seenRoomPeriod = [];
        $semesterSlots = [];

        foreach ($datasets['horario'] as $row) {
            $id = (int) $row->id;
            $semId = (int) $row->id_semestre;
            $assignId = (int) $row->id_atribuicao;
            $clsId = (int) $row->id_turma;
            $tId = (int) $row->id_docente;
            $roomId = (int) $row->id_sala;
            $pId = (int) $row->id_periodo;

            $rowIssues = [];
            if ($id <= 0) {
                $rowIssues[] = ['type' => 'invalid_required_field', 'message' => "Horário ID {$row->id} inválido."];
            }
            if (! isset($semesterIds[$semId]) || ! isset($assignmentIds[$assignId]) || ! isset($classIds[$clsId]) || ! isset($teacherIds[$tId]) || ! isset($roomIds[$roomId]) || ! isset($periodIds[$pId])) {
                $rowIssues[] = ['type' => 'broken_foreign_key', 'message' => "Horário ID {$row->id} referencia chave estrangeira inexistente."];
            } else {
                $assign = $assignmentIds[$assignId];
                $class = $classIds[$clsId];
                $room = $roomIds[$roomId];
                $period = $periodIds[$pId];

                if ((int) $assign->id_semestre !== $semId || (int) $assign->id_turma !== $clsId) {
                    $rowIssues[] = ['type' => 'inconsistent_assignment_scope', 'message' => "Horário ID {$row->id} diverge do semestre/turma da atribuição {$assignId}."];
                }
                if ((int) $room->capacidade < (int) $class->num_alunos) {
                    $rowIssues[] = ['type' => 'room_capacity_exceeded', 'message' => "Horário ID {$row->id}: sala {$room->codigo} ({$room->capacidade} lugares) inferior à turma {$class->codigo} ({$class->num_alunos} alunos)."];
                }
                if ((string) $class->regime !== (string) $period->regime) {
                    $rowIssues[] = ['type' => 'regime_mismatch', 'message' => "Horário ID {$row->id}: turma {$class->codigo} ({$class->regime}) incompatível com período ({$period->regime})."];
                }

                $kTeacher = "{$semId}|{$pId}|{$tId}";
                $kClass = "{$semId}|{$pId}|{$clsId}";
                $kRoom = "{$semId}|{$pId}|{$roomId}";
                if (isset($seenTeacherPeriod[$kTeacher])) {
                    $rowIssues[] = ['type' => 'schedule_conflict_teacher', 'message' => "Horário ID {$row->id} colide com horário ID {$seenTeacherPeriod[$kTeacher]} para o mesmo docente/período."];
                }
                if (isset($seenClassPeriod[$kClass])) {
                    $rowIssues[] = ['type' => 'schedule_conflict_class', 'message' => "Horário ID {$row->id} colide com horário ID {$seenClassPeriod[$kClass]} para a mesma turma/período."];
                }
                if (isset($seenRoomPeriod[$kRoom])) {
                    $rowIssues[] = ['type' => 'schedule_conflict_room', 'message' => "Horário ID {$row->id} colide com horário ID {$seenRoomPeriod[$kRoom]} para a mesma sala/período."];
                }

                // Sobreposição temporal entre períodos distintos (ex: laboral vs pós-laboral)
                foreach ($semesterSlots[$semId] ?? [] as $existing) {
                    if ($this->periodsOverlap($period, $existing['period'])) {
                        if ($existing['teacher_id'] === $tId) {
                            $rowIssues[] = ['type' => 'schedule_overlap_teacher', 'message' => "Horário ID {$row->id} tem sobreposição horária para o docente {$tId} com o horário ID {$existing['id']}."];
                        }
                        if ($existing['class_id'] === $clsId) {
                            $rowIssues[] = ['type' => 'schedule_overlap_class', 'message' => "Horário ID {$row->id} tem sobreposição horária para a turma {$clsId} com o horário ID {$existing['id']}."];
                        }
                        if ($existing['room_id'] === $roomId) {
                            $rowIssues[] = ['type' => 'schedule_overlap_room', 'message' => "Horário ID {$row->id} tem sobreposição horária para a sala {$roomId} com o horário ID {$existing['id']}."];
                        }
                    }
                }

                // Indisponibilidade do docente (directa ou por sobreposição horária)
                foreach ($unavailMap[$tId] ?? [] as $unavailPeriod) {
                    if ($this->periodsOverlap($period, $unavailPeriod)) {
                        $rowIssues[] = ['type' => 'teacher_unavailability_conflict', 'message' => "Horário ID {$row->id} viola indisponibilidade declarada pelo docente {$tId}."];
                        break;
                    }
                }
            }

            if ($rowIssues !== []) {
                if ($skipConflictingSchedules) {
                    $skippedSchedules[$id] = [
                        'schedule_id' => $id,
                        'reasons' => $rowIssues,
                    ];
                    $warnings[] = [
                        'table' => 'horario',
                        'record_id' => $id,
                        'type' => 'skipped_conflicting_schedule',
                        'message' => "Horário ID {$id} ignorado por conflito (--skip-conflicting-schedules): " . $rowIssues[0]['message'],
                    ];
                    continue;
                }

                foreach ($rowIssues as $issue) {
                    $errors[] = [
                        'table' => 'horario',
                        'record_id' => $row->id,
                        'type' => $issue['type'],
                        'message' => $issue['message'],
                    ];
                }
                continue;
            }

            $seenTeacherPeriod["{$semId}|{$pId}|{$tId}"] = $id;
            $seenClassPeriod["{$semId}|{$pId}|{$clsId}"] = $id;
            $seenRoomPeriod["{$semId}|{$pId}|{$roomId}"] = $id;
            $semesterSlots[$semId][] = [
                'id' => $id,
                'teacher_id' => $tId,
                'class_id' => $clsId,
                'room_id' => $roomId,
                'period' => $periodIds[$pId],
            ];
        }

        $counts = [];
        foreach ($datasets as $table => $collection) {
            $counts[$table] = $collection->count();
        }
        $counts['tentativa_transient'] = $transientAttemptsCount;

        return [
            'compatible' => $errors === [],
            'checked_at' => now()->toIso8601String(),
            'errors' => $errors,
            'warnings' => $warnings,
            'skipped_schedules' => array_values($skippedSchedules),
            'counts' => $counts,
            'hash_sample_verified' => $hashSampleVerified,
            'datasets' => $datasets,
        ];
    }

    /**
     * Executa a migração controlada e não-destrutiva dentro de uma única transacção.
     *
     * @param  array{sample_password?: ?string, allow_non_empty?: bool, skip_conflicting_schedules?: bool, dry_run?: bool}  $options
     * @return array<string, mixed>
     */
    public function migrate(
        ConnectionInterface $legacy,
        ConnectionInterface $target,
        array $options = []
    ): array {
        $samplePassword = $options['sample_password'] ?? null;
        $allowNonEmpty = (bool) ($options['allow_non_empty'] ?? false);
        $skipConflictingSchedules = (bool) ($options['skip_conflicting_schedules'] ?? false);
        $dryRun = (bool) ($options['dry_run'] ?? false);

        $audit = $this->audit($legacy, $target, $samplePassword, $allowNonEmpty, $skipConflictingSchedules);

        if (! $audit['compatible']) {
            return [
                'migrated' => false,
                'dry_run' => $dryRun,
                'audit' => $this->stripDatasets($audit),
                'migrated_counts' => [],
            ];
        }

        if ($dryRun) {
            return [
                'migrated' => false,
                'dry_run' => true,
                'audit' => $this->stripDatasets($audit),
                'migrated_counts' => [],
            ];
        }

        $datasets = $audit['datasets'];
        $skippedScheduleIds = array_column($audit['skipped_schedules'], 'schedule_id');
        $skippedLookup = array_flip($skippedScheduleIds);

        $migratedCounts = [];

        $target->transaction(function () use ($target, $datasets, $skippedLookup, &$migratedCounts) {
            $now = now();

            $migratedCounts['departments'] = 0;
            foreach ($datasets['departamento'] as $row) {
                $target->table('departments')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'name' => trim((string) $row->nome),
                        'is_active' => true,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['departments']++;
            }

            $migratedCounts['courses'] = 0;
            foreach ($datasets['curso'] as $row) {
                $target->table('courses')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'code' => trim((string) $row->codigo),
                        'name' => trim((string) $row->nome),
                        'department_id' => (int) $row->id_departamento,
                        'duration_years' => (int) $row->duracao,
                        'is_active' => true,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['courses']++;
            }

            $migratedCounts['teachers'] = 0;
            foreach ($datasets['docente'] as $row) {
                $target->table('teachers')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'code' => trim((string) $row->codigo),
                        'name' => trim((string) $row->nome),
                        'phone' => $row->contacto !== null ? trim((string) $row->contacto) : null,
                        'email' => $row->email !== null ? mb_strtolower(trim((string) $row->email)) : null,
                        'category' => $row->categoria !== null ? trim((string) $row->categoria) : null,
                        'department_id' => (int) $row->id_departamento,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['teachers']++;
            }

            $migratedCounts['subjects'] = 0;
            foreach ($datasets['disciplina'] as $row) {
                $target->table('subjects')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'code' => trim((string) $row->codigo),
                        'name' => trim((string) $row->nome),
                        'department_id' => (int) $row->id_departamento,
                        'course_id' => null,
                        'weekly_hours' => (int) $row->carga_horaria,
                        'required_room_type' => RoomType::SALA_AULA->value,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['subjects']++;
            }

            $migratedCounts['rooms'] = 0;
            foreach ($datasets['sala'] as $row) {
                $code = trim((string) $row->codigo);
                $location = $row->localizacao !== null ? trim((string) $row->localizacao) : null;
                $roomType = $this->normalizeRoomType((string) $row->tipo);
                if ($roomType === null) {
                    throw new RuntimeException("Tipo de sala inválido na sala ID {$row->id}.");
                }

                $target->table('rooms')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'code' => $code,
                        'name' => $location ? "{$code} — {$location}" : $code,
                        'capacity' => (int) $row->capacidade,
                        'location' => $location,
                        'type' => $roomType,
                        'is_available' => true,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['rooms']++;
            }

            $migratedCounts['classes'] = 0;
            foreach ($datasets['turma'] as $row) {
                $target->table('classes')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'code' => trim((string) $row->codigo),
                        'course_id' => (int) $row->id_curso,
                        'year' => (int) $row->ano,
                        'regime' => trim((string) $row->regime),
                        'student_count' => (int) $row->num_alunos,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['classes']++;
            }

            $migratedCounts['periods'] = 0;
            foreach ($datasets['periodo'] as $row) {
                $target->table('periods')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'day_of_week' => (int) $row->dia,
                        'start_time' => $this->normalizeTime((string) $row->hora_inicio),
                        'end_time' => $this->normalizeTime((string) $row->hora_fim),
                        'regime' => trim((string) $row->regime),
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['periods']++;
            }

            $migratedCounts['semesters'] = 0;
            foreach ($datasets['semestre'] as $row) {
                $name = trim((string) $row->nome);
                $academicYear = preg_match('/\b(20\d{2})\b/', $name, $m) ? $m[1] : null;
                $target->table('semesters')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'name' => $name,
                        'academic_year' => $academicYear,
                        'is_active' => (bool) $row->activo,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['semesters']++;
            }

            $migratedCounts['users'] = 0;
            foreach ($datasets['utilizador'] as $row) {
                $role = trim((string) $row->perfil);
                $target->table('users')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'name' => trim((string) $row->nome),
                        'email' => mb_strtolower(trim((string) $row->email)),
                        'password' => $row->senha,
                        'role' => $role,
                        'is_active' => (bool) $row->activo,
                        'course_id' => $role === 'director' ? $row->id_curso : null,
                        'department_id' => $role === 'chefe' ? $row->id_departamento : null,
                        'teacher_id' => in_array($role, ['docente', 'director', 'chefe'], true) ? $row->id_docente : null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['users']++;
            }

            $migratedCounts['assignments'] = 0;
            foreach ($datasets['atribuicao'] as $row) {
                $target->table('assignments')->updateOrInsert(
                    ['id' => $row->id],
                    [
                        'semester_id' => (int) $row->id_semestre,
                        'academic_class_id' => (int) $row->id_turma,
                        'subject_id' => (int) $row->id_disciplina,
                        'teacher_id' => $row->id_docente !== null ? (int) $row->id_docente : null,
                        'weekly_lessons' => (int) $row->aulas_semana,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['assignments']++;
            }

            $migratedCounts['schedules'] = 0;
            $classToCourse = [];
            foreach ($datasets['turma'] as $cls) {
                $classToCourse[(int) $cls->id] = (int) $cls->id_curso;
            }
            $courseSemesterSchedules = [];

            foreach ($datasets['horario'] as $row) {
                $id = (int) $row->id;
                if (isset($skippedLookup[$id])) {
                    continue;
                }

                $target->table('schedules')->updateOrInsert(
                    ['id' => $id],
                    [
                        'semester_id' => (int) $row->id_semestre,
                        'assignment_id' => (int) $row->id_atribuicao,
                        'academic_class_id' => (int) $row->id_turma,
                        'teacher_id' => (int) $row->id_docente,
                        'room_id' => (int) $row->id_sala,
                        'period_id' => (int) $row->id_periodo,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['schedules']++;

                $courseId = $classToCourse[(int) $row->id_turma] ?? null;
                if ($courseId) {
                    $courseSemesterSchedules["{$row->id_semestre}|{$courseId}"][] = [
                        'id' => $id,
                        'semester_id' => (int) $row->id_semestre,
                        'assignment_id' => (int) $row->id_atribuicao,
                        'academic_class_id' => (int) $row->id_turma,
                        'teacher_id' => (int) $row->id_docente,
                        'room_id' => (int) $row->id_sala,
                        'period_id' => (int) $row->id_periodo,
                    ];
                }
            }

            $migratedCounts['teacher_unavailabilities'] = 0;
            foreach ($datasets['indisponivel'] as $row) {
                $target->table('teacher_unavailabilities')->updateOrInsert(
                    ['teacher_id' => (int) $row->id_docente, 'period_id' => (int) $row->id_periodo],
                    ['created_at' => $now, 'updated_at' => $now]
                );
                $migratedCounts['teacher_unavailabilities']++;
            }

            $migratedCounts['schedule_publications'] = 0;
            $migratedCounts['schedule_versions'] = 0;
            foreach ($datasets['publicacao'] as $row) {
                $semId = (int) $row->id_semestre;
                $courseId = (int) $row->id_curso;

                $target->table('schedule_publications')->updateOrInsert(
                    ['semester_id' => $semId, 'course_id' => $courseId],
                    [
                        'status' => PublicationStatus::PUBLISHED->value,
                        'published_at' => $row->quando,
                        'current_version_number' => 1,
                        'notes' => 'Publicação preservada durante a migração do SGHUL legado.',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['schedule_publications']++;

                $snapshotLessons = $courseSemesterSchedules["{$semId}|{$courseId}"] ?? [];
                $target->table('schedule_versions')->updateOrInsert(
                    [
                        'semester_id' => $semId,
                        'course_id' => $courseId,
                        'version_number' => 1,
                    ],
                    [
                        'status' => PublicationStatus::PUBLISHED->value,
                        'action_type' => 'migrated_published',
                        'snapshot_payload' => json_encode($snapshotLessons, JSON_THROW_ON_ERROR),
                        'change_summary' => 'Snapshot inicial migrado do SGHUL legado (' . count($snapshotLessons) . ' aulas)',
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]
                );
                $migratedCounts['schedule_versions']++;
            }

            // Garante registo institucional inicial caso não exista
            if ((int) $target->table('institution_settings')->count() === 0) {
                $target->table('institution_settings')->insert([
                    'institution_name' => 'Universidade Licungo',
                    'system_name' => 'SGHUL Next Generation',
                    'slogan' => 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
                    'academic_year_default' => date('Y'),
                    'lesson_duration_minutes' => 90,
                    'min_break_minutes' => 15,
                    'public_teacher_search_enabled' => false,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
            }

            $target->table('audit_logs')->insert([
                'user_id' => null,
                'action' => 'system.legacy_migration_completed',
                'auditable_type' => 'LegacyMigration',
                'auditable_id' => null,
                'old_values' => null,
                'new_values' => json_encode([
                    'migrated_counts' => $migratedCounts,
                    'skipped_schedules_count' => count($skippedLookup),
                ], JSON_THROW_ON_ERROR),
                'ip_address' => '127.0.0.1',
                'user_agent' => 'artisan sghul:migrate-legacy',
                'created_at' => $now,
            ]);
        });

        return [
            'migrated' => true,
            'dry_run' => false,
            'audit' => $this->stripDatasets($audit),
            'migrated_counts' => $migratedCounts,
        ];
    }

    public function normalizeRoomType(string $raw): ?string
    {
        $trimmed = trim($raw);
        $lower = mb_strtolower($trimmed);

        return match ($lower) {
            'sala de aula', 'sala' => RoomType::SALA_AULA->value,
            'laboratório', 'laboratorio', 'lab' => RoomType::LABORATORIO->value,
            'anfiteatro', 'auditório', 'auditorio' => RoomType::ANFITEATRO->value,
            default => in_array($trimmed, RoomType::values(), true) ? $trimmed : null,
        };
    }

    private function normalizeTime(string $time): string
    {
        $clean = trim($time);
        if (strlen($clean) === 5) {
            return $clean . ':00';
        }

        return substr($clean, 0, 8);
    }

    private function periodsOverlap(object $periodA, object $periodB): bool
    {
        if ((int) $periodA->dia !== (int) $periodB->dia) {
            return false;
        }

        $sA = $this->normalizeTime((string) $periodA->hora_inicio);
        $eA = $this->normalizeTime((string) $periodA->hora_fim);
        $sB = $this->normalizeTime((string) $periodB->hora_inicio);
        $eB = $this->normalizeTime((string) $periodB->hora_fim);

        return $sA < $eB && $sB < $eA;
    }

    /**
     * @param  array<string, mixed>  $audit
     * @return array<string, mixed>
     */
    private function stripDatasets(array $audit): array
    {
        unset($audit['datasets']);

        return $audit;
    }
}
