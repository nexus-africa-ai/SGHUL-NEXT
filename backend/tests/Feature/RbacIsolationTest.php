<?php

namespace Tests\Feature;

use App\Enums\Regime;
use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Course;
use App\Models\Department;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class RbacIsolationTest extends TestCase
{
    public function test_unauthenticated_client_can_only_access_public_routes(): void
    {
        $this->getJson('/api/v1/public/semesters')->assertOk();
        $this->getJson('/api/v1/public/settings')->assertOk();

        $this->getJson('/api/v1/users')->assertStatus(401);
        $this->getJson('/api/v1/roles')->assertStatus(401);
        $this->getJson('/api/v1/classes')->assertStatus(401);
        $this->getJson('/api/v1/teachers')->assertStatus(401);
        $this->getJson('/api/v1/audit-logs')->assertStatus(401);
    }

    public function test_director_is_isolated_to_own_course(): void
    {
        $dep = Department::create(['name' => 'Ciências']);
        $courseA = Course::create(['code' => 'C1', 'name' => 'Informática', 'department_id' => $dep->id, 'duration_years' => 4]);
        $courseB = Course::create(['code' => 'C2', 'name' => 'Matemática', 'department_id' => $dep->id, 'duration_years' => 4]);

        $classA = AcademicClass::create(['code' => 'INF1L', 'course_id' => $courseA->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 40]);
        $classB = AcademicClass::create(['code' => 'MAT1L', 'course_id' => $courseB->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 35]);

        $directorA = User::create([
            'name' => 'Director A',
            'email' => 'dir.a@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::DIRECTOR->value,
            'course_id' => $courseA->id,
            'is_active' => true,
        ]);

        // Lista devolve apenas turmas do curso A
        $this->actingAs($directorA)
            ->getJson('/api/v1/classes')
            ->assertOk()
            ->assertJsonFragment(['code' => 'INF1L'])
            ->assertJsonMissing(['code' => 'MAT1L']);

        // Acesso directo à turma de outro curso é bloqueado pela Policy
        $this->actingAs($directorA)
            ->getJson("/api/v1/classes/{$classA->id}")
            ->assertOk();

        $this->actingAs($directorA)
            ->getJson("/api/v1/classes/{$classB->id}")
            ->assertStatus(403);
    }

    public function test_chefe_is_isolated_to_own_department(): void
    {
        $depA = Department::create(['name' => 'Informática']);
        $depB = Department::create(['name' => 'Economia']);

        $teacherA = Teacher::create(['code' => 'DA1', 'name' => 'Docente Inf', 'department_id' => $depA->id]);
        $teacherB = Teacher::create(['code' => 'DB1', 'name' => 'Docente Eco', 'department_id' => $depB->id]);

        $subjectA = Subject::create(['code' => 'PRG1', 'name' => 'Programação', 'department_id' => $depA->id, 'weekly_hours' => 3]);
        $subjectB = Subject::create(['code' => 'ECO1', 'name' => 'Macroeconomia', 'department_id' => $depB->id, 'weekly_hours' => 3]);

        $chefeA = User::create([
            'name' => 'Chefe A',
            'email' => 'chefe.a@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::CHEFE->value,
            'department_id' => $depA->id,
            'is_active' => true,
        ]);

        $this->actingAs($chefeA)
            ->getJson('/api/v1/teachers')
            ->assertOk()
            ->assertJsonFragment(['code' => 'DA1'])
            ->assertJsonMissing(['code' => 'DB1']);

        $this->actingAs($chefeA)
            ->getJson("/api/v1/teachers/{$teacherB->id}")
            ->assertStatus(403);

        $this->actingAs($chefeA)
            ->getJson("/api/v1/subjects/{$subjectA->id}")
            ->assertOk();

        $this->actingAs($chefeA)
            ->getJson("/api/v1/subjects/{$subjectB->id}")
            ->assertStatus(403);
    }

    public function test_other_profiles_respect_route_permissions(): void
    {
        $secretaria = User::create([
            'name' => 'Secretaria',
            'email' => 'sec@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::SECRETARIA->value,
            'is_active' => true,
        ]);

        $direccao = User::create([
            'name' => 'Direcção',
            'email' => 'dir@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::DIRECCAO->value,
            'is_active' => true,
        ]);

        $this->actingAs($secretaria)->getJson('/api/v1/rooms')->assertOk(); // implementado na Fase 5
        $this->actingAs($secretaria)->getJson('/api/v1/users')->assertStatus(403);
        $this->actingAs($secretaria)->getJson('/api/v1/audit-logs')->assertStatus(403);

        $this->actingAs($direccao)->getJson('/api/v1/audit-logs')->assertOk();
        $this->actingAs($direccao)->getJson('/api/v1/roles')->assertOk();
        $this->actingAs($direccao)->postJson('/api/v1/schedules/generate')->assertStatus(403);
    }
}
