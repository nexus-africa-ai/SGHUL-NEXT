<?php

namespace Tests\Feature;

use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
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
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class AcademicManagementTest extends TestCase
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

    public function test_departments_and_courses_crud_with_dependency_protection(): void
    {
        $admin = $this->makeUser(UserRole::ADMIN);

        $depResp = $this->actingAs($admin)->postJson('/api/v1/departments', [
            'name' => 'Ciências Exactas',
            'is_active' => true,
        ])->assertCreated();

        $depId = $depResp->json('data.id');

        $this->actingAs($admin)->patchJson("/api/v1/departments/{$depId}/toggle-active", [
            'is_active' => false,
        ])->assertOk()->assertJsonPath('data.is_active', false);

        $courseResp = $this->actingAs($admin)->postJson('/api/v1/courses', [
            'code' => 'LEI',
            'name' => 'Engenharia Informática',
            'department_id' => $depId,
            'duration_years' => 4,
            'is_active' => true,
        ])->assertCreated();

        $courseId = $courseResp->json('data.id');

        // Departamento com curso associado não pode ser eliminado
        $this->actingAs($admin)->deleteJson("/api/v1/departments/{$depId}")
            ->assertStatus(422);

        $this->actingAs($admin)->getJson("/api/v1/courses/{$courseId}")
            ->assertOk()
            ->assertJsonPath('data.code', 'LEI');

        $this->actingAs($admin)->deleteJson("/api/v1/courses/{$courseId}")->assertOk();
        $this->actingAs($admin)->deleteJson("/api/v1/departments/{$depId}")->assertOk();
    }

    public function test_chefe_department_isolation_for_teachers_and_subjects(): void
    {
        $depA = Department::create(['name' => 'Informática']);
        $depB = Department::create(['name' => 'Economia']);

        $chefeA = $this->makeUser(UserRole::CHEFE, ['department_id' => $depA->id]);

        // Chefe A cria docente e disciplina no seu departamento
        $this->actingAs($chefeA)->postJson('/api/v1/teachers', [
            'code' => 'DOC1',
            'name' => 'Docente A',
            'department_id' => $depA->id,
        ])->assertCreated();

        $this->actingAs($chefeA)->postJson('/api/v1/subjects', [
            'code' => 'PRG1',
            'name' => 'Programação I',
            'department_id' => $depA->id,
            'weekly_hours' => 4,
            'required_room_type' => RoomType::LABORATORIO->value,
        ])->assertCreated();

        // Chefe A não pode criar em departamento B
        $this->actingAs($chefeA)->postJson('/api/v1/teachers', [
            'code' => 'DOC2',
            'name' => 'Docente B',
            'department_id' => $depB->id,
        ])->assertStatus(403);

        $teacherB = Teacher::create(['code' => 'DB1', 'name' => 'Outro', 'department_id' => $depB->id]);
        $this->actingAs($chefeA)->putJson("/api/v1/teachers/{$teacherB->id}", [
            'code' => 'DB1',
            'name' => 'Alterado',
            'department_id' => $depB->id,
        ])->assertStatus(403);
    }

    public function test_classes_validate_course_duration_and_director_isolation(): void
    {
        $dep = Department::create(['name' => 'Ciências']);
        $courseA = Course::create(['code' => 'C1', 'name' => 'Curso A', 'department_id' => $dep->id, 'duration_years' => 3]);
        $courseB = Course::create(['code' => 'C2', 'name' => 'Curso B', 'department_id' => $dep->id, 'duration_years' => 4]);

        $directorA = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $courseA->id]);

        // Ano excede duração de 3 anos do curso A
        $this->actingAs($directorA)->postJson('/api/v1/classes', [
            'code' => 'C1-4L',
            'course_id' => $courseA->id,
            'year' => 4,
            'regime' => Regime::LABORAL->value,
            'student_count' => 30,
        ])->assertStatus(422)->assertJsonValidationErrors('year');

        // Criação válida no próprio curso
        $this->actingAs($directorA)->postJson('/api/v1/classes', [
            'code' => 'C1-2L',
            'course_id' => $courseA->id,
            'year' => 2,
            'regime' => Regime::LABORAL->value,
            'student_count' => 35,
        ])->assertCreated();

        // Bloqueado em curso B
        $this->actingAs($directorA)->postJson('/api/v1/classes', [
            'code' => 'C2-1L',
            'course_id' => $courseB->id,
            'year' => 1,
            'regime' => Regime::LABORAL->value,
            'student_count' => 35,
        ])->assertStatus(403);
    }

    public function test_rooms_periods_semesters_and_settings_validation(): void
    {
        InstitutionSetting::create([
            'institution_name' => 'Universidade Licungo',
            'system_name' => 'SGHUL Next Generation',
            'slogan' => 'Lema',
            'academic_year_default' => '2027',
            'lesson_duration_minutes' => 90,
            'min_break_minutes' => 15,
        ]);

        $secretaria = $this->makeUser(UserRole::SECRETARIA);
        $admin = $this->makeUser(UserRole::ADMIN);

        // Capacidade inválida rejeitada
        $this->actingAs($secretaria)->postJson('/api/v1/rooms', [
            'code' => 'A101',
            'capacity' => 0,
            'type' => RoomType::SALA_AULA->value,
        ])->assertStatus(422)->assertJsonValidationErrors('capacity');

        $roomResp = $this->actingAs($secretaria)->postJson('/api/v1/rooms', [
            'code' => 'A101',
            'name' => 'Sala Principal',
            'capacity' => 50,
            'type' => RoomType::SALA_AULA->value,
            'is_available' => true,
        ])->assertCreated();

        $roomId = $roomResp->json('data.id');
        $this->actingAs($secretaria)->patchJson("/api/v1/rooms/{$roomId}/toggle-available", [
            'is_available' => false,
        ])->assertOk()->assertJsonPath('data.is_available', false);

        // Período válido
        $this->actingAs($secretaria)->postJson('/api/v1/periods', [
            'day_of_week' => 0,
            'start_time' => '07:00',
            'end_time' => '08:30',
            'regime' => Regime::LABORAL->value,
        ])->assertCreated();

        // Sobreposição no mesmo dia rejeitada
        $this->actingAs($secretaria)->postJson('/api/v1/periods', [
            'day_of_week' => 0,
            'start_time' => '08:00',
            'end_time' => '09:30',
            'regime' => Regime::LABORAL->value,
        ])->assertStatus(422);

        // Duração inferior ao mínimo institucional (90 min) rejeitada
        $this->actingAs($secretaria)->postJson('/api/v1/periods', [
            'day_of_week' => 1,
            'start_time' => '07:00',
            'end_time' => '07:45',
            'regime' => Regime::LABORAL->value,
        ])->assertStatus(422);

        // Semestres e activação transaccional
        $s1 = $this->actingAs($secretaria)->postJson('/api/v1/semesters', [
            'name' => '2027 - 1.º Semestre',
            'academic_year' => '2027',
            'start_date' => '2027-02-01',
            'end_date' => '2027-06-30',
            'is_active' => true,
        ])->assertCreated()->json('data.id');

        $s2 = $this->actingAs($secretaria)->postJson('/api/v1/semesters', [
            'name' => '2027 - 2.º Semestre',
            'academic_year' => '2027',
            'start_date' => '2027-08-01',
            'end_date' => '2027-12-15',
            'is_active' => false,
        ])->assertCreated()->json('data.id');

        // Sobreposição de datas rejeitada
        $this->actingAs($secretaria)->postJson('/api/v1/semesters', [
            'name' => 'Conflito',
            'start_date' => '2027-06-01',
            'end_date' => '2027-09-01',
            'is_active' => false,
        ])->assertStatus(422);

        $this->actingAs($secretaria)->postJson("/api/v1/semesters/{$s2}/activate")->assertOk();
        $this->assertFalse((bool) Semester::find($s1)->is_active);
        $this->assertTrue((bool) Semester::find($s2)->is_active);

        // Configurações apenas para Admin
        $this->actingAs($secretaria)->getJson('/api/v1/settings')->assertStatus(403);
        $this->actingAs($admin)->putJson('/api/v1/settings', [
            'institution_name' => 'Universidade Licungo',
            'system_name' => 'SGHUL Next Generation',
            'slogan' => 'Novo Lema Institucional',
            'academic_year_default' => '2027',
            'lesson_duration_minutes' => 90,
            'min_break_minutes' => 15,
        ])->assertOk()->assertJsonPath('data.slogan', 'Novo Lema Institucional');
    }
}
