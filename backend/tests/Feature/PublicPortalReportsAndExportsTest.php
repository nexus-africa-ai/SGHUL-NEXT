<?php

namespace Tests\Feature;

use App\Enums\PublicationStatus;
use App\Enums\Regime;
use App\Enums\RoomType;
use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Course;
use App\Models\Department;
use App\Models\InstitutionSetting;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use App\Services\ReportService;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class PublicPortalReportsAndExportsTest extends TestCase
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

    private function seedTwoCoursesOnePublished(): array
    {
        InstitutionSetting::query()->firstOrCreate([], [
            'institution_name' => 'Universidade Licungo',
            'system_name' => 'SGHUL Next Generation',
            'slogan' => 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
            'academic_year_default' => '2027',
            'lesson_duration_minutes' => 90,
            'min_break_minutes' => 15,
            'public_teacher_search_enabled' => false,
        ]);

        $depA = Department::create(['name' => 'Informática', 'is_active' => true]);
        $depB = Department::create(['name' => 'Gestão', 'is_active' => true]);

        $coursePub = Course::create(['code' => 'LEI', 'name' => 'Engenharia Informática', 'department_id' => $depA->id, 'duration_years' => 4]);
        $courseDraft = Course::create(['code' => 'LGF', 'name' => 'Gestão Financeira', 'department_id' => $depB->id, 'duration_years' => 4]);

        $semester = Semester::create(['name' => '1.º Semestre', 'academic_year' => '2027', 'is_active' => true]);

        $teacherPub = Teacher::create(['code' => 'DPUB', 'name' => 'Prof. João Nhampossa', 'department_id' => $depA->id]);
        $teacherDraft = Teacher::create(['code' => 'DDRF', 'name' => 'Prof.ª Carla Chissano', 'department_id' => $depB->id]);

        $subPub = Subject::create([
            'code' => 'ALG1',
            'name' => 'Programação e Algoritmos',
            'department_id' => $depA->id,
            'course_id' => $coursePub->id,
            'weekly_hours' => 2,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);
        $subDraft = Subject::create([
            'code' => 'CONT1',
            'name' => 'Contabilidade Geral',
            'department_id' => $depB->id,
            'course_id' => $courseDraft->id,
            'weekly_hours' => 2,
            'required_room_type' => RoomType::SALA_AULA->value,
        ]);

        $classPub = AcademicClass::create(['code' => 'LEI1L', 'course_id' => $coursePub->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 42]);
        $classDraft = AcademicClass::create(['code' => 'LGF1L', 'course_id' => $courseDraft->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 38]);

        $room = Room::create(['code' => 'B201', 'name' => 'Sala B201', 'capacity' => 60, 'type' => RoomType::SALA_AULA->value, 'is_available' => true]);
        $p1 = Period::create(['day_of_week' => 0, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);
        $p2 = Period::create(['day_of_week' => 1, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);

        $assignPub = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $classPub->id,
            'subject_id' => $subPub->id,
            'teacher_id' => $teacherPub->id,
            'weekly_lessons' => 1,
        ]);
        $assignDraft = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $classDraft->id,
            'subject_id' => $subDraft->id,
            'teacher_id' => $teacherDraft->id,
            'weekly_lessons' => 1,
        ]);

        Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignPub->id,
            'academic_class_id' => $classPub->id,
            'teacher_id' => $teacherPub->id,
            'room_id' => $room->id,
            'period_id' => $p1->id,
        ]);
        Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignDraft->id,
            'academic_class_id' => $classDraft->id,
            'teacher_id' => $teacherDraft->id,
            'room_id' => $room->id,
            'period_id' => $p2->id,
        ]);

        SchedulePublication::create([
            'semester_id' => $semester->id,
            'course_id' => $coursePub->id,
            'status' => PublicationStatus::PUBLISHED,
            'current_version_number' => 2,
            'published_at' => now(),
        ]);
        SchedulePublication::create([
            'semester_id' => $semester->id,
            'course_id' => $courseDraft->id,
            'status' => PublicationStatus::DRAFT,
            'current_version_number' => 0,
        ]);

        return compact('depA', 'depB', 'coursePub', 'courseDraft', 'semester', 'teacherPub', 'teacherDraft', 'classPub', 'classDraft', 'room');
    }

    public function test_public_portal_exposes_only_published_schedules_and_respects_teacher_search_toggle(): void
    {
        $ctx = $this->seedTwoCoursesOnePublished();
        $admin = $this->makeUser(UserRole::ADMIN);

        // Opções públicas só listam curso publicado e não listam docentes quando desactivado
        $this->getJson('/api/v1/public/options')
            ->assertOk()
            ->assertJsonPath('data.public_teacher_search_enabled', false)
            ->assertJsonCount(1, 'data.courses')
            ->assertJsonPath('data.courses.0.code', 'LEI')
            ->assertJsonCount(0, 'data.teachers');

        // Consulta pública devolve apenas aulas do curso publicado
        $this->getJson('/api/v1/public/schedules?semester_id=' . $ctx['semester']->id)
            ->assertOk()
            ->assertJsonCount(1, 'data.schedules')
            ->assertJsonPath('data.schedules.0.course_code', 'LEI');

        // Curso em rascunho não aparece no portal público
        $this->getJson('/api/v1/public/schedules?semester_id=' . $ctx['semester']->id . '&course_id=' . $ctx['courseDraft']->id)
            ->assertOk()
            ->assertJsonCount(0, 'data.schedules');

        // Pesquisa pública por docente bloqueada com 403 quando desactivada
        $this->getJson('/api/v1/public/schedules?semester_id=' . $ctx['semester']->id . '&teacher_id=' . $ctx['teacherPub']->id)
            ->assertForbidden();

        // Admin activa pesquisa pública por docente
        $this->actingAs($admin)
            ->putJson('/api/v1/settings', [
                'institution_name' => 'Universidade Licungo',
                'system_name' => 'SGHUL Next Generation',
                'slogan' => 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
                'academic_year_default' => '2027',
                'lesson_duration_minutes' => 90,
                'min_break_minutes' => 15,
                'public_teacher_search_enabled' => true,
            ])
            ->assertOk()
            ->assertJsonPath('data.public_teacher_search_enabled', true);

        $this->getJson('/api/v1/public/options')
            ->assertOk()
            ->assertJsonPath('data.public_teacher_search_enabled', true)
            ->assertJsonCount(1, 'data.teachers')
            ->assertJsonPath('data.teachers.0.id', $ctx['teacherPub']->id);

        $this->getJson('/api/v1/public/schedules?semester_id=' . $ctx['semester']->id . '&teacher_id=' . $ctx['teacherPub']->id)
            ->assertOk()
            ->assertJsonCount(1, 'data.schedules');
    }

    public function test_public_and_authenticated_pdf_and_xlsx_exports_generate_valid_binaries(): void
    {
        $ctx = $this->seedTwoCoursesOnePublished();
        $admin = $this->makeUser(UserRole::ADMIN);

        // Exportação pública PDF
        $pdfRes = $this->get('/api/v1/public/schedules/export/pdf?semester_id=' . $ctx['semester']->id . '&course_id=' . $ctx['coursePub']->id);
        $pdfRes->assertOk();
        $this->assertStringStartsWith('%PDF-', $pdfRes->getContent());
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('content-type'));

        // Exportação pública XLSX (assinatura ZIP PK)
        $xlsxRes = $this->get('/api/v1/public/schedules/export/xlsx?semester_id=' . $ctx['semester']->id . '&course_id=' . $ctx['coursePub']->id);
        $xlsxRes->assertOk();
        $this->assertStringStartsWith('PK', $xlsxRes->getContent());
        $this->assertStringContainsString(
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            (string) $xlsxRes->headers->get('content-type')
        );

        // Curso não publicado rejeitado na exportação pública
        $this->getJson('/api/v1/public/schedules/export/pdf?semester_id=' . $ctx['semester']->id . '&course_id=' . $ctx['courseDraft']->id)
            ->assertNotFound();

        // Exportação autenticada de relatório em PDF e XLSX
        $repPdf = $this->actingAs($admin)->get('/api/v1/reports/schedules_by_course/export/pdf?semester_id=' . $ctx['semester']->id);
        $repPdf->assertOk();
        $this->assertStringStartsWith('%PDF-', $repPdf->getContent());

        $repXlsx = $this->actingAs($admin)->get('/api/v1/reports/room_occupancy/export/xlsx?semester_id=' . $ctx['semester']->id);
        $repXlsx->assertOk();
        $this->assertStringStartsWith('PK', $repXlsx->getContent());
    }

    public function test_all_10_reports_and_audit_logs_enforce_rbac_isolation(): void
    {
        $ctx = $this->seedTwoCoursesOnePublished();

        $admin = $this->makeUser(UserRole::ADMIN);
        $director = $this->makeUser(UserRole::DIRECTOR, ['course_id' => $ctx['coursePub']->id]);
        $direccao = $this->makeUser(UserRole::DIRECCAO);
        $docente = $this->makeUser(UserRole::DOCENTE, ['teacher_id' => $ctx['teacherPub']->id]);

        // Todos os 10 relatórios respondem com estrutura válida para Admin
        foreach (ReportService::SUPPORTED_TYPES as $type) {
            $this->actingAs($admin)
                ->getJson("/api/v1/reports/{$type}?semester_id={$ctx['semester']->id}")
                ->assertOk()
                ->assertJsonStructure([
                    'data' => ['type', 'title', 'subtitle', 'kpis', 'columns', 'rows'],
                ]);
        }

        // Director não pode pedir relatório de outro curso
        $this->actingAs($director)
            ->getJson("/api/v1/reports/schedules_by_course?semester_id={$ctx['semester']->id}&course_id={$ctx['courseDraft']->id}")
            ->assertForbidden();

        // Docente não acede a relatórios institucionais
        $this->actingAs($docente)
            ->getJson('/api/v1/reports/schedules_by_course')
            ->assertForbidden();

        // Auditoria acessível a Admin e Direcção, bloqueada a Director
        $this->actingAs($direccao)->getJson('/api/v1/audit-logs')->assertOk();
        $this->actingAs($director)->getJson('/api/v1/audit-logs')->assertForbidden();
    }
}
