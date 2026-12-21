<?php

namespace Tests\Feature;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\Department;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class ScheduleManagementAndRbacTest extends TestCase
{
    private function makeUser(UserRole $role, array $attrs = []): User
    {
        return User::create(array_merge([
            'name' => 'Utilizador ' . $role->value,
            'email' => uniqid($role->value . '_', true) . '@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => $role->value,
            'is_active' => true,
        ], $attrs));
    }

    public function test_manual_schedule_lifecycle_validation_clear_and_audit(): void
    {
        $admin = $this->makeUser(UserRole::ADMIN);
        $dep = Department::create(['name' => 'Economia', 'is_active' => true]);
        $course = Course::create(['code' => 'LGF', 'name' => 'Gestão', 'department_id' => $dep->id, 'duration_years' => 4]);
        $semester = Semester::create(['name' => '2026 - 1.º Semestre', 'is_active' => true]);
        $teacher = Teacher::create(['code' => 'DOC1', 'name' => 'Docente 1', 'department_id' => $dep->id]);
        $subject = Subject::create([
            'code' => 'CONT1',
            'name' => 'Contabilidade I',
            'department_id' => $dep->id,
            'course_id' => $course->id,
            'weekly_hours' => 4,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);
        $class = AcademicClass::create([
            'code' => 'LGF1L',
            'course_id' => $course->id,
            'year' => 1,
            'regime' => Regime::LABORAL->value,
            'student_count' => 35,
        ]);
        $room1 = Room::create(['code' => 'S1', 'capacity' => 50, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);
        $room2 = Room::create(['code' => 'S2', 'capacity' => 50, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);
        $p1 = Period::create(['day_of_week' => 0, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);
        $p2 = Period::create(['day_of_week' => 1, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);

        $assign = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $class->id,
            'subject_id' => $subject->id,
            'teacher_id' => $teacher->id,
            'weekly_lessons' => 2,
        ]);

        // Criar aula
        $createRes = $this->actingAs($admin)->postJson('/api/v1/schedules', [
            'semester_id' => $semester->id,
            'assignment_id' => $assign->id,
            'period_id' => $p1->id,
            'room_id' => $room1->id,
        ])->assertCreated();

        $scheduleId = $createRes->json('data.id');

        // Mover para p2 e room2
        $this->actingAs($admin)->putJson("/api/v1/schedules/{$scheduleId}", [
            'period_id' => $p2->id,
            'room_id' => $room2->id,
            'teacher_id' => $teacher->id,
        ])->assertOk()
            ->assertJsonPath('data.period_id', $p2->id)
            ->assertJsonPath('data.room_id', $room2->id);

        // Validar antes de publicar
        $this->actingAs($admin)->postJson('/api/v1/schedules/validate', [
            'semester_id' => $semester->id,
            'course_id' => $course->id,
        ])->assertOk()
            ->assertJsonPath('data.valid', true)
            ->assertJsonPath('data.conflicts_count', 0)
            ->assertJsonPath('data.incomplete_assignments_count', 1);

        // Remover aula individual
        $this->actingAs($admin)->deleteJson("/api/v1/schedules/{$scheduleId}")
            ->assertOk();
        $this->assertDatabaseCount('schedules', 0);

        // Verificar registos de auditoria
        $this->assertTrue(AuditLog::where('action', 'schedule.created')->exists());
        $this->assertTrue(AuditLog::where('action', 'schedule.updated')->exists());
        $this->assertTrue(AuditLog::where('action', 'schedule.deleted')->exists());
    }

    public function test_rbac_isolation_and_consultation_visibility_for_all_roles(): void
    {
        $depA = Department::create(['name' => 'Dep A', 'is_active' => true]);
        $depB = Department::create(['name' => 'Dep B', 'is_active' => true]);

        $courseA = Course::create(['code' => 'CA', 'name' => 'Curso A', 'department_id' => $depA->id, 'duration_years' => 4]);
        $courseB = Course::create(['code' => 'CB', 'name' => 'Curso B', 'department_id' => $depB->id, 'duration_years' => 4]);

        $semester = Semester::create(['name' => '2026 - 1.º Semestre', 'is_active' => true]);

        $teacherA = Teacher::create(['code' => 'TA', 'name' => 'Docente A', 'department_id' => $depA->id]);
        $teacherB = Teacher::create(['code' => 'TB', 'name' => 'Docente B', 'department_id' => $depB->id]);

        $directorA = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $courseA->id]);
        $chefeA = $this->makeUser(UserRole::CHEFE, ['department_id' => $depA->id]);
        $docenteUserA = $this->makeUser(UserRole::DOCENTE, ['teacher_id' => $teacherA->id]);
        $secretaria = $this->makeUser(UserRole::SECRETARIA);
        $direccao = $this->makeUser(UserRole::DIRECCAO);

        $subjA = Subject::create(['code' => 'SA', 'name' => 'Disc A', 'department_id' => $depA->id, 'course_id' => $courseA->id, 'weekly_hours' => 2, 'required_room_type' => RoomType::SALA_AULA->value]);
        $subjB = Subject::create(['code' => 'SB', 'name' => 'Disc B', 'department_id' => $depB->id, 'course_id' => $courseB->id, 'weekly_hours' => 2, 'required_room_type' => RoomType::SALA_AULA->value]);

        $classA = AcademicClass::create(['code' => 'CA1L', 'course_id' => $courseA->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 30]);
        $classB = AcademicClass::create(['code' => 'CB1L', 'course_id' => $courseB->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 30]);

        $room = Room::create(['code' => 'R1', 'capacity' => 50, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);
        $p1 = Period::create(['day_of_week' => 0, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);
        $p2 = Period::create(['day_of_week' => 0, 'start_time' => '08:45', 'end_time' => '10:15', 'regime' => Regime::LABORAL->value]);

        $assignA = Assignment::create(['semester_id' => $semester->id, 'academic_class_id' => $classA->id, 'subject_id' => $subjA->id, 'teacher_id' => $teacherA->id, 'weekly_lessons' => 2]);
        $assignB = Assignment::create(['semester_id' => $semester->id, 'academic_class_id' => $classB->id, 'subject_id' => $subjB->id, 'teacher_id' => $teacherB->id, 'weekly_lessons' => 2]);

        // Curso A: rascunho; Curso B: rascunho inicialmente
        $schedA = Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignA->id,
            'academic_class_id' => $classA->id,
            'teacher_id' => $teacherA->id,
            'room_id' => $room->id,
            'period_id' => $p1->id,
        ]);
        $schedB = Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignB->id,
            'academic_class_id' => $classB->id,
            'teacher_id' => $teacherB->id,
            'room_id' => $room->id,
            'period_id' => $p2->id,
        ]);

        // Director A NÃO pode gerar, criar, editar ou remover no Curso B
        $this->actingAs($directorA)->postJson('/api/v1/schedules/generate', [
            'semester_id' => $semester->id,
            'course_id' => $courseB->id,
        ])->assertStatus(403);

        $this->actingAs($directorA)->postJson('/api/v1/schedules', [
            'semester_id' => $semester->id,
            'assignment_id' => $assignB->id,
            'period_id' => $p1->id,
            'room_id' => $room->id,
        ])->assertStatus(403);

        $this->actingAs($directorA)->deleteJson("/api/v1/schedules/{$schedB->id}")
            ->assertStatus(403);

        // Chefe, Docente, Secretaria e Direcção NÃO podem gerar nem editar
        foreach ([$chefeA, $docenteUserA, $secretaria, $direccao] as $nonEditor) {
            $this->actingAs($nonEditor)->postJson('/api/v1/schedules/generate', [
                'semester_id' => $semester->id,
                'course_id' => $courseA->id,
            ])->assertStatus(403);

            $this->actingAs($nonEditor)->postJson('/api/v1/schedules', [
                'semester_id' => $semester->id,
                'assignment_id' => $assignA->id,
                'period_id' => $p2->id,
                'room_id' => $room->id,
            ])->assertStatus(403);
        }

        // Enquanto ambos os cursos estão em rascunho:
        // - Docente A vê 0 aulas (só vê publicados)
        $this->actingAs($docenteUserA)->getJson('/api/v1/schedules/grid?semester_id=' . $semester->id)
            ->assertOk()
            ->assertJsonCount(0, 'data.schedules');

        // - Secretaria vê 0 aulas (só vê publicados)
        $this->actingAs($secretaria)->getJson('/api/v1/schedules/grid?view=general&semester_id=' . $semester->id)
            ->assertOk()
            ->assertJsonCount(0, 'data.schedules');

        // - Chefe A vê rascunho do Dep A (1 aula), não vê Dep B
        $this->actingAs($chefeA)->getJson('/api/v1/schedules/grid?view=general&semester_id=' . $semester->id)
            ->assertOk()
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.id', $schedA->id);

        // Publicar Curso A -> Docente A e Secretaria passam a ver aula de Curso A!
        SchedulePublication::create([
            'semester_id' => $semester->id,
            'course_id' => $courseA->id,
            'status' => PublicationStatus::PUBLISHED->value,
        ]);

        $this->actingAs($docenteUserA)->getJson('/api/v1/schedules/grid?semester_id=' . $semester->id)
            ->assertOk()
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.id', $schedA->id);

        $this->actingAs($direccao)->getJson('/api/v1/schedules/grid?view=general&semester_id=' . $semester->id)
            ->assertOk()
            ->assertJsonCount(1, 'data.schedules');
    }
}
