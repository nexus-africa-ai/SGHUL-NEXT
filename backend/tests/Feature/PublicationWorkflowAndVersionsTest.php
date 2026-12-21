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
use App\Models\ScheduleVersion;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PublicationWorkflowAndVersionsTest extends TestCase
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

    private function seedCompleteCourseScenario(): array
    {
        $dep = Department::create(['name' => 'Ciências Económicas', 'is_active' => true]);
        $course = Course::create(['code' => 'LGF', 'name' => 'Gestão Financeira', 'department_id' => $dep->id, 'duration_years' => 4]);
        $semester = Semester::create(['name' => '1.º Semestre', 'academic_year' => '2027', 'is_active' => true]);
        $teacher = Teacher::create(['code' => 'DOC1', 'name' => 'Prof. António Mucavel', 'department_id' => $dep->id]);
        $subject = Subject::create([
            'code' => 'FIN1',
            'name' => 'Finanças Empresariais',
            'department_id' => $dep->id,
            'course_id' => $course->id,
            'weekly_hours' => 2,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);
        $class = AcademicClass::create([
            'code' => 'LGF1L',
            'course_id' => $course->id,
            'year' => 1,
            'regime' => Regime::LABORAL->value,
            'student_count' => 40,
        ]);
        $room1 = Room::create(['code' => 'A101', 'name' => 'Sala A101', 'capacity' => 50, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);
        $room2 = Room::create(['code' => 'A102', 'name' => 'Sala A102', 'capacity' => 50, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);
        $p1 = Period::create(['day_of_week' => 0, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);
        $p2 = Period::create(['day_of_week' => 2, 'start_time' => '08:45', 'end_time' => '10:15', 'regime' => Regime::LABORAL->value]);

        $assignment = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $class->id,
            'subject_id' => $subject->id,
            'teacher_id' => $teacher->id,
            'weekly_lessons' => 2,
        ]);

        $director = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $course->id, 'name' => 'Director LGF']);
        $direccao = $this->makeUser(UserRole::DIRECCAO, ['name' => 'Direcção da Faculdade']);
        $admin = $this->makeUser(UserRole::ADMIN, ['name' => 'Administrador Geral']);

        return compact('dep', 'course', 'semester', 'teacher', 'subject', 'class', 'room1', 'room2', 'p1', 'p2', 'assignment', 'director', 'direccao', 'admin');
    }

    public function test_submission_blocked_on_incomplete_assignments_and_succeeds_when_complete(): void
    {
        $ctx = $this->seedCompleteCourseScenario();

        // Apenas 1 de 2 aulas agendadas -> deve bloquear submissão
        Schedule::create([
            'semester_id' => $ctx['semester']->id,
            'assignment_id' => $ctx['assignment']->id,
            'academic_class_id' => $ctx['class']->id,
            'teacher_id' => $ctx['teacher']->id,
            'room_id' => $ctx['room1']->id,
            'period_id' => $ctx['p1']->id,
        ]);

        $this->actingAs($ctx['director'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::IN_VALIDATION->value,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['assignments']);

        // Completar a 2.ª aula -> submissão deve suceder e criar v1
        Schedule::create([
            'semester_id' => $ctx['semester']->id,
            'assignment_id' => $ctx['assignment']->id,
            'academic_class_id' => $ctx['class']->id,
            'teacher_id' => $ctx['teacher']->id,
            'room_id' => $ctx['room1']->id,
            'period_id' => $ctx['p2']->id,
        ]);

        $this->actingAs($ctx['director'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::IN_VALIDATION->value,
                'notes' => 'Submissão inicial do curso LGF',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', PublicationStatus::IN_VALIDATION->value)
            ->assertJsonPath('data.current_version_number', 1);

        $this->assertTrue(AuditLog::where('action', 'publication.submitted')->exists());
    }

    public function test_segregation_of_duties_rejection_approval_publication_and_mutation_lock(): void
    {
        $ctx = $this->seedCompleteCourseScenario();

        $s1 = Schedule::create([
            'semester_id' => $ctx['semester']->id,
            'assignment_id' => $ctx['assignment']->id,
            'academic_class_id' => $ctx['class']->id,
            'teacher_id' => $ctx['teacher']->id,
            'room_id' => $ctx['room1']->id,
            'period_id' => $ctx['p1']->id,
        ]);
        Schedule::create([
            'semester_id' => $ctx['semester']->id,
            'assignment_id' => $ctx['assignment']->id,
            'academic_class_id' => $ctx['class']->id,
            'teacher_id' => $ctx['teacher']->id,
            'room_id' => $ctx['room1']->id,
            'period_id' => $ctx['p2']->id,
        ]);

        // Admin submete para validação
        $this->actingAs($ctx['admin'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::IN_VALIDATION->value,
            ])
            ->assertOk();

        // Segregação de funções: quem submeteu (admin) não pode validar a própria submissão
        $this->actingAs($ctx['admin'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::ACADEMICALLY_VALIDATED->value,
            ])
            ->assertForbidden();

        // Bloqueio contra edições directas enquanto está em validação
        $this->actingAs($ctx['director'])
            ->putJson("/api/v1/schedules/{$s1->id}", [
                'period_id' => $ctx['p1']->id,
                'room_id' => $ctx['room2']->id,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['publication']);

        // Direcção pede correcção sem notas -> falha 422; com notas -> volta a rascunho
        $this->actingAs($ctx['direccao'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::DRAFT->value,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['notes']);

        $this->actingAs($ctx['direccao'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::DRAFT->value,
                'notes' => 'Transferir aula da segunda para a sala A102.',
            ])
            ->assertOk()
            ->assertJsonPath('data.status', PublicationStatus::DRAFT->value);

        // Director corrige a sala em rascunho e re-submete
        $this->actingAs($ctx['director'])
            ->putJson("/api/v1/schedules/{$s1->id}", [
                'period_id' => $ctx['p1']->id,
                'room_id' => $ctx['room2']->id,
            ])
            ->assertOk();

        $this->actingAs($ctx['director'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::IN_VALIDATION->value,
            ])
            ->assertOk();

        // Direcção valida academicamente
        $this->actingAs($ctx['direccao'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::ACADEMICALLY_VALIDATED->value,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', PublicationStatus::ACADEMICALLY_VALIDATED->value);

        // Direcção aprova institucionalmente
        $this->actingAs($ctx['direccao'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::APPROVED->value,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', PublicationStatus::APPROVED->value);

        $this->actingAs($ctx['direccao'])
            ->postJson('/api/v1/publications/transition', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'target_status' => PublicationStatus::PUBLISHED->value,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', PublicationStatus::PUBLISHED->value);

        // Publicado bloqueia remoção/limpeza directa
        $this->actingAs($ctx['admin'])
            ->deleteJson('/api/v1/schedules/clear', [
                'semester_id' => $ctx['semester']->id,
                'course_id' => $ctx['course']->id,
                'confirm' => true,
            ])
            ->assertStatus(422)
            ->assertJsonValidationErrors(['publication']);
    }

    public function test_new_version_comparison_and_controlled_restore(): void
    {
        $ctx = $this->seedCompleteCourseScenario();

        $s1 = Schedule::create([
            'semester_id' => $ctx['semester']->id,
            'assignment_id' => $ctx['assignment']->id,
            'academic_class_id' => $ctx['class']->id,
            'teacher_id' => $ctx['teacher']->id,
            'room_id' => $ctx['room1']->id,
            'period_id' => $ctx['p1']->id,
        ]);
        Schedule::create([
            'semester_id' => $ctx['semester']->id,
            'assignment_id' => $ctx['assignment']->id,
            'academic_class_id' => $ctx['class']->id,
            'teacher_id' => $ctx['teacher']->id,
            'room_id' => $ctx['room1']->id,
            'period_id' => $ctx['p2']->id,
        ]);

        // Ciclo 1 até Publicado (cria v1 submetida, v2 validada academicamente, v3 aprovada e v4 publicada)
        $this->actingAs($ctx['director'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::IN_VALIDATION->value,
        ])->assertOk();
        $this->actingAs($ctx['direccao'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::ACADEMICALLY_VALIDATED->value,
        ])->assertOk();

        $this->actingAs($ctx['direccao'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::APPROVED->value,
        ])->assertOk();
        $this->actingAs($ctx['direccao'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::PUBLISHED->value,
        ])->assertOk();

        $publishedV4 = ScheduleVersion::where('course_id', $ctx['course']->id)
            ->where('version_number', 4)
            ->firstOrFail();

        // Reabrir para nova versão em rascunho (mantendo v3 intacta)
        $this->actingAs($ctx['director'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::DRAFT->value,
            'notes' => 'Ajuste de sala após manutenção da A101.',
        ])->assertOk();

        // Alterar sala e submeter v6
        $this->actingAs($ctx['director'])->putJson("/api/v1/schedules/{$s1->id}", [
            'period_id' => $ctx['p1']->id,
            'room_id' => $ctx['room2']->id,
        ])->assertOk();

        $this->actingAs($ctx['director'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::IN_VALIDATION->value,
        ])->assertOk();

        $submittedV6 = ScheduleVersion::where('course_id', $ctx['course']->id)
            ->where('version_number', 6)
            ->firstOrFail();

        // Comparar v4 vs v6 -> 1 aula alterada (Sala A101 -> A102)
        $this->actingAs($ctx['direccao'])
            ->getJson("/api/v1/publications/versions/compare?base_version_id={$publishedV4->id}&target_version_id={$submittedV6->id}")
            ->assertOk()
            ->assertJsonPath('data.summary.changed_count', 1)
            ->assertJsonPath('data.summary.unchanged_count', 1);

        // Restaurar v3 enquanto está em validação deve exigir reabertura prévia para rascunho
        $this->actingAs($ctx['admin'])
            ->postJson("/api/v1/publications/versions/{$publishedV4->id}/restore")
            ->assertStatus(422);

        // Devolver a rascunho e restaurar v3 controladamente
        $this->actingAs($ctx['direccao'])->postJson('/api/v1/publications/transition', [
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['course']->id,
            'target_status' => PublicationStatus::DRAFT->value,
            'notes' => 'Reabrir para restaurar versão anterior.',
        ])->assertOk();

        $this->actingAs($ctx['admin'])
            ->postJson("/api/v1/publications/versions/{$publishedV4->id}/restore", [
                'reason' => 'Regressar à alocação original da sala A101.',
            ])
            ->assertOk()
            ->assertJsonPath('data.restored_lessons', 2)
            ->assertJsonPath('data.new_version.action_type', 'restored');

        // Todas as versões anteriores (incluindo v4 publicada) continuam intactas
        $this->assertTrue(ScheduleVersion::where('id', $publishedV4->id)->exists());
        $this->assertTrue(AuditLog::where('action', 'publication.version_restored')->exists());
    }
}
