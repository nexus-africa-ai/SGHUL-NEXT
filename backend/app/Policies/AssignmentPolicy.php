<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\Teacher;
use App\Models\User;

class AssignmentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::DIRECTOR, UserRole::CHEFE);
    }

    public function managePlan(User $user, ?AcademicClass $academicClass = null): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($user->role === UserRole::DIRECTOR) {
            return $academicClass === null
                || (int) $academicClass->course_id === (int) $user->course_id;
        }

        return false;
    }

    public function assignTeacher(User $user, Assignment $assignment, ?Teacher $teacher = null): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($user->role === UserRole::CHEFE) {
            $assignment->loadMissing('subject:id,department_id');
            $subjectMatches = (int) ($assignment->subject?->department_id) === (int) $user->department_id;
            $teacherMatches = $teacher === null
                || (int) $teacher->department_id === (int) $user->department_id;

            return $subjectMatches && $teacherMatches;
        }

        return false;
    }
}
