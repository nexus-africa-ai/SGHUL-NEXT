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
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Tests\TestCase;

class DashboardTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_and_director_receive_scoped_real_dashboard_metrics(): void
    {
        $dept = Department::create(['name' => 'Ciências Naturais']);
        $courseA = Course::create(['code' => 'LEI', 'name' => 'Engenharia Informática', 'department_id' => $dept->id, 'duration_years' => 4]);
        $courseB = Course::create(['code' => 'MAT', 'name' => 'Matemática', 'department_id' => $dept->id, 'duration_years' => 4]);

        $teacher = Teacher::create(['code' => 'DOC1', 'name' => 'Prof. Mário', 'department_id' => $dept->id]);
        $subject = Subject::create(['code' => 'PROG1', 'name' => 'Programação I', 'department_id' => $dept->id, 'weekly_hours' => 4, 'required_room_type' => RoomType::LABORATORIO->value]);

        $classA = AcademicClass::create(['code' => 'LEI1L', 'course_id' => $courseA->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 40]);
        $classB = AcademicClass::create(['code' => 'MAT1L', 'course_id' => $courseB->id, 'year' => 1, 'regime' => Regime::LABORAL->value, 'student_count' => 30]);

        $room = Room::create(['code' => 'L101', 'capacity' => 45, 'type' => RoomType::LABORATORIO->value]);
        $period = Period::create(['day_of_week' => 0, 'start_time' => '07:00', 'end_time' => '08:30', 'regime' => Regime::LABORAL->value]);
        $semester = Semester::create(['name' => '2027 - 1.º Semestre', 'is_active' => true]);

        $assignmentA = Assignment::create([
            'semester_id' => $semester->id,
            'academic_class_id' => $classA->id,
            'subject_id' => $subject->id,
            'teacher_id' => $teacher->id,
            'weekly_lessons' => 2,
        ]);

        Schedule::create([
            'semester_id' => $semester->id,
            'assignment_id' => $assignmentA->id,
            'academic_class_id' => $classA->id,
            'teacher_id' => $teacher->id,
            'room_id' => $room->id,
            'period_id' => $period->id,
        ]);

        SchedulePublication::create([
            'semester_id' => $semester->id,
            'course_id' => $courseA->id,
            'status' => PublicationStatus::PUBLISHED->value,
        ]);

        SchedulePublication::create([
            'semester_id' => $semester->id,
            'course_id' => $courseB->id,
            'status' => PublicationStatus::DRAFT->value,
        ]);

        $admin = User::create([
            'name' => 'Admin',
            'email' => 'admin@unilicungo.ac.mz',
            'password' => Hash::make('Password123!'),
            'role' => UserRole::ADMIN->value,
            'is_active' => true,
        ]);

        $director = User::create([
            'name' => 'Director LEI',
            'email' => 'director@unilicungo.ac.mz',
            'password' => Hash::make('Password123!'),
            'role' => UserRole::DIRECTOR->value,
            'course_id' => $courseA->id,
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.kpis.courses_total', 2)
            ->assertJsonPath('data.kpis.classes_total', 2)
            ->assertJsonPath('data.kpis.published_schedules_count', 1)
            ->assertJsonPath('data.kpis.draft_schedules_count', 1)
            ->assertJsonPath('data.kpis.room_occupancy_rate', 100);

        $this->actingAs($director)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.kpis.courses_total', 1)
            ->assertJsonPath('data.kpis.classes_total', 1)
            ->assertJsonPath('data.kpis.published_schedules_count', 1)
            ->assertJsonPath('data.kpis.draft_schedules_count', 0);

        $this->actingAs($admin)
            ->getJson('/api/v1/dashboard/charts')
            ->assertOk()
            ->assertJsonCount(6, 'data.lessons_by_day')
            ->assertJsonPath('data.lessons_by_day.0.lessons', 1);
    }

    public function test_docente_and_secretaria_never_see_draft_publications_on_dashboard(): void
    {
        $dept = Department::create(['name' => 'Economia']);
        $course = Course::create(['code' => 'GEST', 'name' => 'Gestão', 'department_id' => $dept->id, 'duration_years' => 4]);
        $teacher = Teacher::create(['code' => 'DOC2', 'name' => 'Prof. Ana', 'department_id' => $dept->id]);
        $semester = Semester::create(['name' => '2027 - 1.º Semestre', 'is_active' => true]);

        SchedulePublication::create([
            'semester_id' => $semester->id,
            'course_id' => $course->id,
            'status' => PublicationStatus::DRAFT->value,
        ]);

        $docente = User::create([
            'name' => 'Prof. Ana',
            'email' => 'ana@unilicungo.ac.mz',
            'password' => Hash::make('Password123!'),
            'role' => UserRole::DOCENTE->value,
            'teacher_id' => $teacher->id,
            'is_active' => true,
        ]);

        $secretaria = User::create([
            'name' => 'Secretaria',
            'email' => 'secretaria@unilicungo.ac.mz',
            'password' => Hash::make('Password123!'),
            'role' => UserRole::SECRETARIA->value,
            'is_active' => true,
        ]);

        $this->actingAs($docente)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.kpis.draft_schedules_count', 0)
            ->assertJsonPath('data.kpis.scheduled_lessons_count', 0);

        $this->actingAs($secretaria)
            ->getJson('/api/v1/dashboard/summary')
            ->assertOk()
            ->assertJsonPath('data.kpis.draft_schedules_count', 0)
            ->assertJsonCount(0, 'data.recent_publications');
    }
}
