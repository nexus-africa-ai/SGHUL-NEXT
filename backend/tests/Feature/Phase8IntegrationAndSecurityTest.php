<?php

namespace Tests\Feature;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
use App\Jobs\GenerateScheduleJob;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\Department;
use App\Models\InstitutionSetting;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\ScheduleGenerationRun;
use App\Models\SchedulePublication;
use App\Models\ScheduleVersion;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\TeacherUnavailability;
use App\Models\User;
use Illuminate\Support\Facades\Hash;
use RuntimeException;
use Tests\TestCase;
use ZipArchive;

class Phase8IntegrationAndSecurityTest extends TestCase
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

    private function seedTwoCoursesContext(): array
    {
        $depA = Department::create(['name' => 'Informática', 'is_active' => true]);
        $depB = Department::create(['name' => 'Economia e Gestão', 'is_active' => true]);

        $courseA = Course::create(['code' => 'LEI', 'name' => 'Engenharia Informática', 'department_id' => $depA->id, 'duration_years' => 4, 'is_active' => true]);
        $courseB = Course::create(['code' => 'LGF', 'name' => 'Gestão Financeira', 'department_id' => $depB->id, 'duration_years' => 4, 'is_active' => true]);

        $semester = Semester::create(['name' => '1.º Semestre', 'academic_year' => '2027', 'is_active' => true]);

        $teacherA = Teacher::create(['code' => 'DA1', 'name' => 'Prof. Américo Cossa', 'department_id' => $depA->id]);
        $teacherB = Teacher::create(['code' => 'DB1', 'name' => 'Prof.ª Joana Mabjaia', 'department_id' => $depB->id]);

        $subA = Subject::create([
            'code' => 'ESOF',
            'name' => 'Engenharia de Software',
            'department_id' => $depA->id,
            'course_id' => $courseA->id,
            'weekly_hours' => 2,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);
        $subB = Subject::create([
            'code' => 'FIN1',
            'name' => 'Finanças Públicas',
            'department_id' => $depB->id,
            'course_id' => $courseB->id,
            'weekly_hours' => 2,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);

        $classA = AcademicClass::create(['code' => 'LEI1L', 'course_id' => $courseA->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 40]);
        $classB = AcademicClass::create(['code' => 'LGF1L', 'course_id' => $courseB->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 35]);

        $room = Room::create(['code' => 'A101', 'name' => 'Sala A101', 'capacity' => 60, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);

        $pLab = Period::create(['day_of_week' => 0, 'start_time' => '08:00', 'end_time' => '09:30', 'regime' => Regime::LABORAL->value]);
        $pOverlap = Period::create(['day_of_week' => 0, 'start_time' => '08:30', 'end_time' => '10:00', 'regime' => Regime::POS_LABORAL->value]);
        $pOtherDay = Period::create(['day_of_week' => 1, 'start_time' => '08:00', 'end_time' => '09:30', 'regime' => Regime::LABORAL->value]);

        $assignA = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $classA->id,
            'subject_id' => $subA->id,
            'teacher_id' => $teacherA->id,
            'weekly_lessons' => 1,
        ]);
        $assignB = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $classB->id,
            'subject_id' => $subB->id,
            'teacher_id' => $teacherB->id,
            'weekly_lessons' => 1,
        ]);

        Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignA->id,
            'academic_class_id' => $classA->id,
            'teacher_id' => $teacherA->id,
            'room_id' => $room->id,
            'period_id' => $pLab->id,
        ]);
        Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignB->id,
            'academic_class_id' => $classB->id,
            'teacher_id' => $teacherB->id,
            'room_id' => $room->id,
            'period_id' => $pOtherDay->id,
        ]);

        return compact(
            'depA', 'depB', 'courseA', 'courseB', 'semester',
            'teacherA', 'teacherB', 'subA', 'subB', 'classA', 'classB',
            'room', 'pLab', 'pOverlap', 'pOtherDay', 'assignA', 'assignB'
        );
    }

    public function test_report_teacher_workload_runs_without_sql_error_and_respects_rbac_scoping(): void
    {
        $ctx = $this->seedTwoCoursesContext();
        SchedulePublication::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseA']->id,
            'status' => PublicationStatus::PUBLISHED,
            'current_version_number' => 1,
            'published_at' => now(),
        ]);

        $directorA = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $ctx['courseA']->id]);
        $secretaria = $this->makeUser(UserRole::SECRETARIA);

        // Director vê apenas docentes com atribuição no seu curso (sem falha SQL in_active)
        $this->actingAs($directorA)
            ->getJson('/api/v1/reports/teacher_workload?semester_id=' . $ctx['semester']->id)
            ->assertOk()
            ->assertJsonFragment(['teacher_code' => 'DA1'])
            ->assertJsonMissing(['teacher_code' => 'DB1']);

        // Secretaria vê carga horária apenas de cursos publicados (teacherB não tem aulas em curso publicado)
        $repSec = $this->actingAs($secretaria)
            ->getJson('/api/v1/reports/teacher_workload?semester_id=' . $ctx['semester']->id)
            ->assertOk();

        $rows = collect($repSec->json('data.rows'));
        $rowA = $rows->firstWhere('teacher_code', 'DA1');
        $rowB = $rows->firstWhere('teacher_code', 'DB1');
        $this->assertSame(1, $rowA['scheduled_lessons']);
        $this->assertSame(0, $rowB['scheduled_lessons']);
    }

    public function test_report_change_history_and_conflicts_isolate_secretaria_and_audit_counts(): void
    {
        $ctx = $this->seedTwoCoursesContext();
        $admin = $this->makeUser(UserRole::ADMIN);
        $directorA = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $ctx['courseA']->id]);
        $secretaria = $this->makeUser(UserRole::SECRETARIA);

        SchedulePublication::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseA']->id,
            'status' => PublicationStatus::PUBLISHED,
            'current_version_number' => 1,
            'published_at' => now(),
        ]);
        SchedulePublication::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseB']->id,
            'status' => PublicationStatus::DRAFT,
            'current_version_number' => 1,
        ]);

        ScheduleVersion::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseA']->id,
            'version_number' => 1,
            'status' => PublicationStatus::PUBLISHED,
            'action_type' => 'published',
            'snapshot_payload' => [],
            'change_summary' => 'Versão publicada LEI',
            'created_by' => $admin->id,
        ]);
        ScheduleVersion::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseB']->id,
            'version_number' => 1,
            'status' => PublicationStatus::DRAFT,
            'action_type' => 'rejected',
            'snapshot_payload' => [],
            'change_summary' => 'Nota interna confidencial de rascunho LGF',
            'created_by' => $admin->id,
        ]);

        // Logs globais não podem vazar para Director ou Secretaria
        for ($i = 0; $i < 4; $i++) {
            AuditLog::create([
                'user_id' => $admin->id,
                'action' => 'schedule.updated',
                'auditable_type' => Schedule::class,
                'auditable_id' => 1,
            ]);
        }

        // Secretaria não vê versões em rascunho nem contagem global de AuditLog
        $secRes = $this->actingAs($secretaria)
            ->getJson('/api/v1/reports/change_history?semester_id=' . $ctx['semester']->id)
            ->assertOk()
            ->assertJsonMissing(['summary' => 'Nota interna confidencial de rascunho LGF']);
        $this->assertSame(1, $secRes->json('data.kpis.3.value'));

        // Director não recebe contagem global de auditoria fora do seu âmbito
        $dirRes = $this->actingAs($directorA)
            ->getJson('/api/v1/reports/change_history?semester_id=' . $ctx['semester']->id)
            ->assertOk();
        $this->assertSame(1, $dirRes->json('data.kpis.3.value'));

        // Secretaria no relatório de qualidade/conflitos vê apenas cursos publicados
        $this->actingAs($secretaria)
            ->getJson('/api/v1/reports/conflicts_and_quality?semester_id=' . $ctx['semester']->id)
            ->assertOk()
            ->assertJsonFragment(['course' => 'LEI · Engenharia Informática'])
            ->assertJsonMissing(['course' => 'LGF · Gestão Financeira']);
    }

    public function test_assignment_mutations_are_blocked_when_publication_is_locked(): void
    {
        $ctx = $this->seedTwoCoursesContext();
        $admin = $this->makeUser(UserRole::ADMIN);
        $chefeA = $this->makeUser(UserRole::CHEFE, ['department_id' => $ctx['depA']->id]);

        $extraSubject = Subject::create([
            'code' => 'BD1',
            'name' => 'Bases de Dados',
            'department_id' => $ctx['depA']->id,
            'course_id' => $ctx['courseA']->id,
            'weekly_hours' => 2,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);

        SchedulePublication::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseA']->id,
            'status' => PublicationStatus::IN_VALIDATION,
            'current_version_number' => 1,
            'submitted_by' => $admin->id,
            'submitted_at' => now(),
        ]);

        // Criação no plano bloqueada
        $this->actingAs($admin)
            ->postJson('/api/v1/assignments', [
                'semester_id' => $ctx['semester']->id,
                'academic_class_id' => $ctx['classA']->id,
                'subject_id' => $extraSubject->id,
                'weekly_lessons' => 2,
            ])
            ->assertStatus(422);

        // Alteração de carga semanal bloqueada
        $this->actingAs($admin)
            ->putJson('/api/v1/assignments/' . $ctx['assignA']->id, [
                'weekly_lessons' => 3,
            ])
            ->assertStatus(422);

        // Alteração de docente bloqueada
        $this->actingAs($chefeA)
            ->patchJson('/api/v1/assignments/' . $ctx['assignA']->id . '/teacher', [
                'teacher_id' => $ctx['teacherA']->id,
            ])
            ->assertStatus(422);

        // Remoção bloqueada
        $this->actingAs($admin)
            ->deleteJson('/api/v1/assignments/' . $ctx['assignA']->id)
            ->assertStatus(422);
    }

    public function test_assign_teacher_rejects_time_overlapping_unavailability_across_periods(): void
    {
        $ctx = $this->seedTwoCoursesContext();
        $chefeA = $this->makeUser(UserRole::CHEFE, ['department_id' => $ctx['depA']->id]);
        $secondTeacher = Teacher::create(['code' => 'DA2', 'name' => 'Prof. Pedro Mondlane', 'department_id' => $ctx['depA']->id]);

        // Docente declara indisponibilidade num período Pós-laboral (08:30-10:00) que se sobrepõe ao Laboral (08:00-09:30)
        TeacherUnavailability::create([
            'teacher_id' => $secondTeacher->id,
            'period_id' => $ctx['pOverlap']->id,
            'reason' => 'Reunião departamental',
        ]);

        $this->actingAs($chefeA)
            ->patchJson('/api/v1/assignments/' . $ctx['assignA']->id . '/teacher', [
                'teacher_id' => $secondTeacher->id,
            ])
            ->assertStatus(422);
    }

    public function test_public_settings_endpoint_whitelists_only_public_fields(): void
    {
        InstitutionSetting::create([
            'institution_name' => 'Universidade Licungo',
            'system_name' => 'SGHUL Next Generation',
            'slogan' => 'Gestão Inteligente.',
            'academic_year_default' => '2027',
            'lesson_duration_minutes' => 90,
            'min_break_minutes' => 15,
            'public_teacher_search_enabled' => false,
        ]);

        $res = $this->getJson('/api/v1/public/settings')->assertOk();
        $data = $res->json('data');

        $this->assertArrayHasKey('institution_name', $data);
        $this->assertArrayHasKey('public_teacher_search_enabled', $data);
        $this->assertArrayNotHasKey('id', $data);
        $this->assertArrayNotHasKey('created_at', $data);
        $this->assertArrayNotHasKey('updated_at', $data);
    }

    public function test_xlsx_export_neutralizes_spreadsheet_formula_injection(): void
    {
        $ctx = $this->seedTwoCoursesContext();
        $ctx['subA']->update(['name' => '=HYPERLINK("https://evil.test","Click")']);
        SchedulePublication::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseA']->id,
            'status' => PublicationStatus::PUBLISHED,
            'current_version_number' => 1,
            'published_at' => now(),
        ]);

        $res = $this->get('/api/v1/public/schedules/export/xlsx?semester_id=' . $ctx['semester']->id . '&course_id=' . $ctx['courseA']->id);
        $res->assertOk();

        $tmp = tempnam(sys_get_temp_dir(), 'sghul_xlsx_');
        file_put_contents($tmp, $res->getContent());

        $zip = new ZipArchive();
        $this->assertTrue($zip->open($tmp) === true);
        $xmlContents = '';
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            if ($name && str_ends_with($name, '.xml')) {
                $xmlContents .= (string) $zip->getFromIndex($i);
            }
        }
        $zip->close();
        @unlink($tmp);

        $this->assertStringContainsString("&#039;=HYPERLINK(", $xmlContents);
    }

    public function test_generate_schedule_job_failed_hook_marks_stuck_run_as_failed(): void
    {
        $ctx = $this->seedTwoCoursesContext();
        $admin = $this->makeUser(UserRole::ADMIN);

        $run = ScheduleGenerationRun::create([
            'semester_id' => $ctx['semester']->id,
            'course_id' => $ctx['courseA']->id,
            'user_id' => $admin->id,
            'mode' => 'missing_only',
            'preview_only' => false,
            'status' => 'processing',
            'started_at' => now(),
        ]);

        $job = new GenerateScheduleJob($run->id, false);
        $job->failed(new RuntimeException('Tempo limite excedido no worker'));

        $run->refresh();
        $this->assertSame('failed', $run->status);
        $this->assertStringContainsString('Tempo limite excedido', (string) $run->error_message);
        $this->assertNotNull($run->finished_at);
    }
}
