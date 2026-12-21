<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Course;
use App\Models\Schedule;
use App\Models\ScheduleGenerationRun;
use App\Models\User;

class SchedulePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(
            UserRole::ADMIN,
            UserRole::DIRECTOR,
            UserRole::CHEFE,
            UserRole::DOCENTE,
            UserRole::SECRETARIA,
            UserRole::DIRECCAO
        );
    }

    public function view(User $user, Schedule $schedule, bool $isCoursePublished): bool
    {
        if ($isCoursePublished) {
            if ($user->role === UserRole::DOCENTE) {
                return (int) $schedule->teacher_id === (int) $user->teacher_id;
            }

            return $this->viewAny($user);
        }

        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        $schedule->loadMissing(['academicClass:id,course_id', 'assignment.subject:id,department_id', 'academicClass.course:id,department_id']);

        if ($user->role === UserRole::DIRECTOR) {
            return (int) ($schedule->academicClass?->course_id) === (int) $user->course_id;
        }

        if ($user->role === UserRole::CHEFE) {
            $subjectDeptId = (int) ($schedule->assignment?->subject?->department_id);
            $courseDeptId = (int) ($schedule->academicClass?->course?->department_id);

            return $subjectDeptId === (int) $user->department_id
                || $courseDeptId === (int) $user->department_id;
        }

        return false;
    }

    public function viewConflicts(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::DIRECTOR, UserRole::CHEFE);
    }

    public function manageCourse(User $user, ?int $courseId): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($courseId === null) {
            return false;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === $courseId;
    }

    public function update(User $user, Schedule $schedule): bool
    {
        $schedule->loadMissing('academicClass:id,course_id');

        return $this->manageCourse($user, (int) ($schedule->academicClass?->course_id));
    }

    public function delete(User $user, Schedule $schedule): bool
    {
        return $this->update($user, $schedule);
    }

    public function viewRun(User $user, ScheduleGenerationRun $run): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($user->role === UserRole::DIRECTOR) {
            return $run->course_id !== null && (int) $run->course_id === (int) $user->course_id;
        }

        return false;
    }

    public function publishCourse(User $user, Course $course): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $course->id;
    }
}
