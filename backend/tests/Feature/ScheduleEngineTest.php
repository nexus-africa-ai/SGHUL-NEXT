<?php

namespace Tests\Feature;

use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Department;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherUnavailability;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ScheduleEngineTest extends TestCase
{
    private function makeAdmin(): User
    {
        return User::create([
            'name' => 'Admin Motor',
            'email' => uniqid('admin_', true) . '@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::ADMIN->value,
            'is_active' => true,
        ]);
    }

    private function seedAcademicFixture(): array
    {
        $dep = Department::create(['name' => 'Ciências e Tecnologia', 'is_active' => true]);
        $course = Course::create([
            'code' => 'LEI',
            'name' => 'Licenciatura em Engenharia Informática',
            'department_id' => $dep->id,
            'duration_years' => 4,
            'is_active' => true,
        ]);
        $semester = Semester::create([
            'name' => '2026 - 1.º Semestre',
            'academic_year' => '2026',
            'is_active' => true,
        ]);

        $teacherA = Teacher::create(['code' => 'DOC-A', 'name' => 'Docente Alfa', 'department_id' => $dep->id]);
        $teacherB = Teacher::create(['code' => 'DOC-B', 'name' => 'Docente Beta', 'department_id' => $dep->id]);

        $classL = AcademicClass::create([
            'code' => 'LEI1L',
            'course_id' => $course->id,
            'year' => 1,
            'regime' => Regime::LABORAL->value,
            'student_count' => 45,
        ]);
        $classL2 = AcademicClass::create([
            'code' => 'LEI2L',
            'course_id' => $course->id,
            'year' => 2,
            'regime' => Regime::LABORAL->value,
            'student_count' => 40,
        ]);

        $roomNormal = Room::create([
            'code' => 'A101',
            'name' => 'Sala A101',
            'capacity' => 60,
            'type' => RoomType::SALA_AULA->value,
            'is_available' => true,
        ]);
        $roomSmall = Room::create([
            'code' => 'A102',
            'name' => 'Sala Pequena',
            'capacity' => 25,
            'type' => RoomType::SALA_AULA->value,
            'is_available' => true,
        ]);
        $roomLab = Room::create([
            'code' => 'LAB1',
            'name' => 'Laboratório Informática 1',
            'capacity' => 50,
            'type' => RoomType::LABORATORIO->value,
            'is_available' => true,
        ]);

        $periodsLaboral = [];

        $officialSlots = [
            ['07:00', '07:45'],
            ['07:45', '08:30'],
            ['08:30', '09:15'],
            ['09:30', '10:15'],
            ['10:15', '11:00'],
            ['11:00', '11:45'],
        ];

        for ($day = 0; $day < 5; $day++) {
            foreach ($officialSlots as [$start, $end]) {
                $periodsLaboral[] = Period::create([
                    'day_of_week' => $day,
                    'start_time' => $start,
                    'end_time' => $end,
                    'regime' => Regime::LABORAL->value,
                ]);
            }
        }


        $periodPosLaboral = Period::create([
            'day_of_week' => 0,
            'start_time' => '17:30',
            'end_time' => '19:00',
            'regime' => Regime::POS_LABORAL->value,
        ]);

        $subjectSala = Subject::create([
            'code' => 'MAT1',
            'name' => 'Matemática Discreta',
            'department_id' => $dep->id,
            'course_id' => $course->id,
            'weekly_hours' => 4,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);
        $subjectLab = Subject::create([
            'code' => 'PRG1',
            'name' => 'Programação I',
            'department_id' => $dep->id,
            'course_id' => $course->id,
            'weekly_hours' => 4,
            'required_room_type' => RoomType::LABORATORIO->value,
        ]);

        return compact(
            'dep',
            'course',
            'semester',
            'teacherA',
            'teacherB',
            'classL',
            'classL2',
            'roomNormal',
            'roomSmall',
            'roomLab',
            'periodsLaboral',
            'periodPosLaboral',
            'subjectSala',
            'subjectLab'
        );
    }

    public function test_hard_constraints_reject_teacher_class_room_overlap_unavailability_capacity_type_and_regime(): void
    {
        $admin = $this->makeAdmin();
        $fx = $this->seedAcademicFixture();

        // Período sobreposto parcialmente a Segunda 07:00-08:30 (08:00-09:30)
        $overlappingPeriod = Period::create([
            'day_of_week' => 0,
            'start_time' => '07:30',
            'end_time' => '08:15',
            'regime' => Regime::LABORAL->value,
        ]);

        $assign1 = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherA']->id,
            'weekly_lessons' => 2,
        ]);

        $assign2SameTeacherOtherClass = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL2']->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherA']->id,
            'weekly_lessons' => 2,
        ]);

        $assign3Lab = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectLab']->id,
            'teacher_id' => $fx['teacherB']->id,
            'weekly_lessons' => 2,
        ]);

        // Aula válida na Segunda 07:00-08:30
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign1->id,
            'period_id' => $fx['periodsLaboral'][0]->id,
            'room_id' => $fx['roomNormal']->id,
        ])->assertCreated();

        // 1. Conflito de docente com período sobreposto (08:00-09:30 != period_id mas sobrepõe 07:00-08:30)
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign2SameTeacherOtherClass->id,
            'period_id' => $overlappingPeriod->id,
            'room_id' => $fx['roomLab']->id,
        ])->assertStatus(422);

        // 2. Conflito de turma (mesma turma em período sobreposto)
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign3Lab->id,
            'period_id' => $overlappingPeriod->id,
            'room_id' => $fx['roomLab']->id,
        ])->assertStatus(422);

        // 3. Conflito de sala (mesma sala em período exacto com outro docente e outra turma)
        $subjectRoomConflict = Subject::create([
            'code' => 'MAT2',
            'name' => 'Matematica Aplicada',
            'department_id' => $fx['dep']->id,
            'course_id' => $fx['course']->id,
            'weekly_hours' => 4,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);

        $assignOtherTeacherClass = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL2']->id,
            'subject_id' => $subjectRoomConflict->id,
            'teacher_id' => $fx['teacherB']->id,
            'weekly_lessons' => 1,
        ]);
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assignOtherTeacherClass->id,
            'period_id' => $fx['periodsLaboral'][0]->id,
            'room_id' => $fx['roomNormal']->id,
        ])->assertStatus(422);

        // 4. Capacidade da sala insuficiente (25 < 45)
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign1->id,
            'period_id' => $fx['periodsLaboral'][2]->id,
            'room_id' => $fx['roomSmall']->id,
        ])->assertStatus(422);

        // 5. Tipo de sala incompatível (Laboratório exigido mas Sala de aula fornecida)
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign3Lab->id,
            'period_id' => $fx['periodsLaboral'][2]->id,
            'room_id' => $fx['roomNormal']->id,
        ])->assertStatus(422);

        // 6. Regime incompatível (turma laboral em período pós-laboral)
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign1->id,
            'period_id' => $fx['periodPosLaboral']->id,
            'room_id' => $fx['roomNormal']->id,
        ])->assertStatus(422);

        // 7. Indisponibilidade docente (incluindo sobreposição)
        TeacherUnavailability::create([
            'teacher_id' => $fx['teacherB']->id,
            'period_id' => $fx['periodsLaboral'][2]->id, // Terça 07:00-08:30
            'reason' => 'Reunião departamental',
        ]);
        $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign3Lab->id,
            'period_id' => $fx['periodsLaboral'][2]->id,
            'room_id' => $fx['roomLab']->id,
        ])->assertStatus(422);
    }

    public function test_two_phase_generator_produces_valid_optimized_schedule_without_conflicts(): void
    {
        $admin = $this->makeAdmin();
        $fx = $this->seedAcademicFixture();

        $assign1 = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherA']->id,
            'weekly_lessons' => 3,
        ]);
        $assign2 = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectLab']->id,
            'teacher_id' => $fx['teacherB']->id,
            'weekly_lessons' => 2,
        ]);

        // Bloquear alguns períodos para testar respeito absoluto à indisponibilidade
        TeacherUnavailability::create([
            'teacher_id' => $fx['teacherA']->id,
            'period_id' => $fx['periodsLaboral'][0]->id,
        ]);

        $response = $this->actingAs($admin)->postJson('/api/v1/schedules/generate', [
            'semester_id' => $fx['semester']->id,
            'course_id' => $fx['course']->id,
            'mode' => 'missing_only',
            'preview_only' => false,
        ])->assertOk();

        $response->assertJsonPath('data.status', 'completed')
            ->assertJsonPath('data.total_lessons', 5)
            ->assertJsonPath('data.placed_lessons', 5)
            ->assertJsonPath('data.unplaced_lessons', 0);

        $this->assertDatabaseCount('schedules', 5);
        $this->assertEquals(
            0,
            Schedule::where('teacher_id', $fx['teacherA']->id)
                ->where('period_id', $fx['periodsLaboral'][0]->id)
                ->count()
        );

        // Todas as aulas de Programação I devem estar em sala Laboratório
        $labSchedules = Schedule::where('assignment_id', $assign2->id)->get();
        $this->assertCount(2, $labSchedules);
        foreach ($labSchedules as $ls) {
            $this->assertEquals($fx['roomLab']->id, $ls->room_id);
        }

        // Endpoint de conflitos deve devolver 0
        $this->actingAs($admin)->getJson('/api/v1/schedules/conflicts?semester_id=' . $fx['semester']->id)
            ->assertOk()
            ->assertJsonPath('meta.total', 0);
    }

    public function test_partial_generation_reports_accurate_status_and_concrete_diagnostics(): void
    {
        $admin = $this->makeAdmin();
        $fx = $this->seedAcademicFixture();

        // Atribuição 1: válida (2 blocos)
        Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherA']->id,
            'weekly_lessons' => 2,
        ]);

        // Atribuição 2: sem docente atribuído (2 blocos)
        Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL2']->id,
            'subject_id' => $fx['subjectLab']->id,
            'teacher_id' => null,
            'weekly_lessons' => 2,
        ]);

        // Atribuição 3: turma gigante sem sala compatível (100 alunos > max capacity 60)
        $bigClass = AcademicClass::create([
            'code' => 'LEI3L',
            'course_id' => $fx['course']->id,
            'year' => 3,
            'regime' => Regime::LABORAL->value,
            'student_count' => 100,
        ]);
        Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $bigClass->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherB']->id,
            'weekly_lessons' => 1,
        ]);

        $res = $this->actingAs($admin)->postJson('/api/v1/schedules/generate', [
            'semester_id' => $fx['semester']->id,
            'course_id' => $fx['course']->id,
            'mode' => 'missing_only',
        ])->assertOk();

        $res->assertJsonPath('data.status', 'partial')
            ->assertJsonPath('data.total_lessons', 5)
            ->assertJsonPath('data.placed_lessons', 2)
            ->assertJsonPath('data.unplaced_lessons', 3);

        $diagnostics = $res->json('data.diagnostics');
        $reasonCodes = array_column($diagnostics, 'reason_code');
        $this->assertContains('sem_docente_atribuido', $reasonCodes);
        $this->assertContains('sem_sala_compativel_capacidade_ou_tipo', $reasonCodes);
    }

    public function test_preview_preserves_database_and_missing_only_preserves_existing_schedules(): void
    {
        $admin = $this->makeAdmin();
        $fx = $this->seedAcademicFixture();

        $assign = Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherA']->id,
            'weekly_lessons' => 3,
        ]);

        // 1 aula existente manualmente
        $existing = Schedule::create([
            'semester_id' => $fx['semester']->id,
            'assignment_id' => $assign->id,
            'academic_class_id' => $fx['classL']->id,
            'teacher_id' => $fx['teacherA']->id,
            'room_id' => $fx['roomNormal']->id,
            'period_id' => $fx['periodsLaboral'][0]->id,
        ]);

        // Preview apenas dos 2 blocos em falta (não grava na BD)
        $previewRes = $this->actingAs($admin)->postJson('/api/v1/schedules/preview', [
            'semester_id' => $fx['semester']->id,
            'course_id' => $fx['course']->id,
            'mode' => 'missing_only',
        ])->assertOk();

        $previewRes->assertJsonPath('data.preview_only', true)
            ->assertJsonPath('data.placed_lessons', 2);

        $this->assertDatabaseCount('schedules', 1);

        $runId = $previewRes->json('data.id');

        // Aplicar simulação grava apenas os 2 em falta mantendo a aula existente
        $this->actingAs($admin)->postJson("/api/v1/schedules/runs/{$runId}/apply", [
            'replace_existing' => false,
        ])->assertOk();

        $this->assertDatabaseCount('schedules', 3);
        $this->assertDatabaseHas('schedules', ['id' => $existing->id]);

        // Modo regenerate sem confirmação explícita deve ser rejeitado
        $this->actingAs($admin)->postJson('/api/v1/schedules/generate', [
            'semester_id' => $fx['semester']->id,
            'course_id' => $fx['course']->id,
            'mode' => 'regenerate',
            'replace_existing' => false,
        ])->assertStatus(422);
    }

    public function test_async_generation_dispatches_job_and_executes_run(): void
    {
        $admin = $this->makeAdmin();
        $fx = $this->seedAcademicFixture();

        Assignment::create([
            'semester_id' => $fx['semester']->id,
            'academic_class_id' => $fx['classL']->id,
            'subject_id' => $fx['subjectSala']->id,
            'teacher_id' => $fx['teacherA']->id,
            'weekly_lessons' => 2,
        ]);

        // Com QUEUE_CONNECTION=sync no ambiente de testes, o Job executa imediatamente
        // e o estado final fica consultável em GET /api/v1/schedules/runs/{id}
        $res = $this->actingAs($admin)->postJson('/api/v1/schedules/generate', [
            'semester_id' => $fx['semester']->id,
            'course_id' => $fx['course']->id,
            'mode' => 'missing_only',
            'async' => true,
        ]);

        $this->assertContains($res->status(), [200, 202]);
        $runId = $res->json('data.id');
        $this->assertNotNull($runId);

        $this->actingAs($admin)->getJson("/api/v1/schedules/runs/{$runId}")
            ->assertOk()
            ->assertJsonPath('data.id', $runId);
    }
}
