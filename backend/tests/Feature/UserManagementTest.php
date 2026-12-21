<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Department;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class UserManagementTest extends TestCase
{
    public function test_admin_can_crud_users_and_deactivation_terminates_sessions(): void
    {
        $admin = User::create([
            'name' => 'Admin Principal',
            'email' => 'admin@unilicungo.ac.mz',
            'password' => Hash::make('AdminSenha123'),
            'role' => UserRole::ADMIN->value,
            'is_active' => true,
        ]);

        $dep = Department::create(['name' => 'Informática']);
        $course = Course::create([
            'code' => 'LI',
            'name' => 'Licenciatura em Informática',
            'department_id' => $dep->id,
            'duration_years' => 4,
        ]);
        $teacher = Teacher::create([
            'code' => 'DOC1',
            'name' => 'Docente Teste',
            'department_id' => $dep->id,
        ]);

        // Criar Director de Curso
        $createRes = $this->actingAs($admin)->postJson('/api/v1/users', [
            'name' => 'Director LI',
            'email' => 'director.li@unilicungo.ac.mz',
            'password' => 'DirectorSenha123',
            'role' => 'director',
            'course_id' => $course->id,
            'is_active' => true,
        ]);

        $createRes->assertCreated()
            ->assertJsonPath('data.role', 'director')
            ->assertJsonPath('data.course_id', $course->id);

        $createdId = $createRes->json('data.id');

        // Mudar perfil para Docente deve limpar course_id e associar teacher_id
        $this->actingAs($admin)->putJson("/api/v1/users/{$createdId}", [
            'name' => 'Docente LI',
            'email' => 'director.li@unilicungo.ac.mz',
            'role' => 'docente',
            'course_id' => $course->id,
            'teacher_id' => $teacher->id,
            'is_active' => true,
        ])->assertOk()
            ->assertJsonPath('data.role', 'docente')
            ->assertJsonPath('data.course_id', null)
            ->assertJsonPath('data.teacher_id', $teacher->id);

        // Simular sessão activa e desactivar utilizador
        DB::table('sessions')->insert([
            'id' => 'sessao-user-alvo',
            'user_id' => $createdId,
            'ip_address' => '127.0.0.1',
            'user_agent' => 'PHPUnit',
            'payload' => base64_encode('a:0:{}'),
            'last_activity' => time(),
        ]);

        $this->actingAs($admin)->patchJson("/api/v1/users/{$createdId}/toggle-active", [
            'is_active' => false,
        ])->assertOk()
            ->assertJsonPath('data.is_active', false);

        $this->assertDatabaseMissing('sessions', ['user_id' => $createdId]);

        // Redefinir palavra-passe pelo administrador
        $this->actingAs($admin)->postJson("/api/v1/users/{$createdId}/reset-password", [
            'password' => 'NovaSenhaAdmin123',
            'password_confirmation' => 'NovaSenhaAdmin123',
        ])->assertOk();

        // Admin não pode eliminar-se nem desactivar-se
        $this->actingAs($admin)
            ->deleteJson("/api/v1/users/{$admin->id}")
            ->assertStatus(403);

        $this->actingAs($admin)
            ->patchJson("/api/v1/users/{$admin->id}/toggle-active", ['is_active' => false])
            ->assertStatus(403);

        // Eliminar utilizador alvo
        $this->actingAs($admin)
            ->deleteJson("/api/v1/users/{$createdId}")
            ->assertOk();

        $this->assertSoftDeleted('users', ['id' => $createdId]);
    }

    public function test_non_admin_cannot_access_user_management_endpoints(): void
    {
        $dep = Department::create(['name' => 'Gestão']);
        $chefe = User::create([
            'name' => 'Chefe Gestão',
            'email' => 'chefe@unilicungo.ac.mz',
            'password' => Hash::make('SenhaSegura123'),
            'role' => UserRole::CHEFE->value,
            'department_id' => $dep->id,
            'is_active' => true,
        ]);

        $this->actingAs($chefe)
            ->getJson('/api/v1/users')
            ->assertStatus(403);

        $this->actingAs($chefe)
            ->postJson('/api/v1/users', [
                'name' => 'Invasor',
                'email' => 'invasor@unilicungo.ac.mz',
                'password' => 'SenhaSegura123',
                'role' => 'admin',
            ])
            ->assertStatus(403);

        $this->assertDatabaseHas('audit_logs', [
            'user_id' => $chefe->id,
            'action' => 'auth.unauthorized',
        ]);
    }
}
