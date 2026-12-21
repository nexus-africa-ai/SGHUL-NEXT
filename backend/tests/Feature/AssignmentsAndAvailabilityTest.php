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

class AssignmentsAndAvailabilityTest extends TestCase
{
    private function makeUser(UserRole $role, array $attrs = []): User
    {
        return User::create(array_merge([
            'name' => 'Utilizador Teste',
            'email' => uniqid('user_', true) . '@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => $role->value,
            'is_active' => true,
        ], $attrs));
    }

    public function test_director_plans_curriculum_and_chefe_assigns_teacher_with_conflict_checks(): void
    {
        $depInf = Department::create(['name' => 'Informática']);
        $depMat = Department::create(['name' => 'Matemática']);

        $courseInf = Course::create(['code' => 'LEI', 'name' => 'Eng. Informática', 'department_id' => $depInf->id, 'duration_years' => 4]);
        $courseMat = Course::create(['code' => 'LMAT', 'name' => 'Matemática', 'department_id' => $depMat->id, 'duration_years' => 4]);

        $classInf = AcademicClass::create(['code' => 'LEI1L', 'course_id' => $courseInf->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 40]);
        $classMat = AcademicClass::create(['code' => 'LMAT1L', 'course_id' => $courseMat->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 30]);

        $subjectInf = Subject::create(['code' => 'PRG1', 'name' => 'Programação I', 'department_id' => $depInf->id, 'weekly_hours' => 4, 'required_room_type' => RoomType::LABORATORIO->value]);

        $teacherInfA = Teacher::create(['code' => 'DI1', 'name' => 'Prof. Inf 1', 'department_id' => $depInf->id]);
        $teacherInfB = Teacher::create(['code' => 'DI2', 'name' => 'Prof. Inf 2', 'department_id' => $depInf->id]);
        $teacherMat = Teacher::create(['code' => 'DM1', 'name' => 'Prof. Mat', 'department_id' => $depMat->id]);

        $semester = Semester::create(['name' => '2027 - 1.º Semestre', 'is_active' => true]);
        $period = Period::create(['day_of_week' => 0, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);
        $room = Room::create(['code' => 'L1', 'capacity' => 45, 'type' => RoomType::LABORATORIO->value]);

        $directorInf = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $courseInf->id]);
        $chefeInf = $this->makeUser(UserRole::CHEFE, ['department_id' => $depInf->id]);

        // Director cria item do plano da turma do seu curso
        $assignResp = $this->actingAs($directorInf)->postJson('/api/v1/assignments', [
            'semester_id' => $semester->id,
            'academic_class_id' => $classInf->id,
            'subject_id' => $subjectInf->id,
            'weekly_lessons' => 4,
        ])->assertCreated();

        $assignmentId = $assignResp->json('data.id');

        // Duplicado na mesma turma e semestre é rejeitado
        $this->actingAs($directorInf)->postJson('/api/v1/assignments', [
            'semester_id' => $semester->id,
            'academic_class_id' => $classInf->id,
            'subject_id' => $subjectInf->id,
            'weekly_lessons' => 4,
        ])->assertStatus(422);

        // Director não pode gerir plano de outro curso
        $this->actingAs($directorInf)->postJson('/api/v1/assignments', [
            'semester_id' => $semester->id,
            'academic_class_id' => $classMat->id,
            'subject_id' => $subjectInf->id,
            'weekly_lessons' => 4,
        ])->assertStatus(403);

        // Chefe de Informática não pode afectar docente de Matemática
        $this->actingAs($chefeInf)->patchJson("/api/v1/assignments/{$assignmentId}/teacher", [
            'teacher_id' => $teacherMat->id,
        ])->assertStatus(403);

        // Chefe afecta docente do seu departamento
        $this->actingAs($chefeInf)->patchJson("/api/v1/assignments/{$assignmentId}/teacher", [
            'teacher_id' => $teacherInfA->id,
        ])->assertOk()->assertJsonPath('data.teacher_id', $teacherInfA->id);

        // Se existir aula marcada no bloco e o novo docente tiver indisponibilidade, troca é bloqueada (422)
        Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignmentId,
            'academic_class_id' => $classInf->id,
            'teacher_id' => $teacherInfA->id,
            'room_id' => $room->id,
            'period_id' => $period->id,
        ]);

        TeacherUnavailability::create([
            'teacher_id' => $teacherInfB->id,
            'period_id' => $period->id,
            'reason' => 'Pós-graduação',
        ]);

        $this->actingAs($chefeInf)->patchJson("/api/v1/assignments/{$assignmentId}/teacher", [
            'teacher_id' => $teacherInfB->id,
        ])->assertStatus(422);
    }

    public function test_teacher_availability_enforces_rbac_and_persists_unavailabilities(): void
    {
        $dep = Department::create(['name' => 'Informática']);
        $teacherA = Teacher::create(['code' => 'T1', 'name' => 'Docente 1', 'department_id' => $dep->id]);
        $teacherB = Teacher::create(['code' => 'T2', 'name' => 'Docente 2', 'department_id' => $dep->id]);

        $period = Period::create(['day_of_week' => 1, 'start_time' => '08:45', 'end_time' => '10:15', 'regime' => Regime::LABORAL->value]);

        $userDocA = $this->makeUser(UserRole::DOCENTE, ['teacher_id' => $teacherA->id]);

        // Docente A não pode consultar nem editar disponibilidade do Docente B
        $this->actingAs($userDocA)->getJson("/api/v1/teachers/{$teacherB->id}/availability")
            ->assertStatus(403);

        $this->actingAs($userDocA)->putJson("/api/v1/teachers/{$teacherB->id}/availability", [
            'unavailable' => [['period_id' => $period->id, 'reason' => 'Teste']],
        ])->assertStatus(403);

        // Docente A actualiza a sua própria disponibilidade
        $this->actingAs($userDocA)->putJson("/api/v1/teachers/{$teacherA->id}/availability", [
            'unavailable' => [['period_id' => $period->id, 'reason' => 'Investigação']],
        ])->assertOk()->assertJsonCount(1, 'data.unavailable');

        $this->actingAs($userDocA)->getJson("/api/v1/teachers/{$teacherA->id}/availability")
            ->assertOk()
            ->assertJsonPath('data.unavailable.0.period_id', $period->id)
            ->assertJsonPath('data.unavailable.0.reason', 'Investigação');
    }
}
