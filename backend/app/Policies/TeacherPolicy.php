<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Teacher;
use App\Models\User;

class TeacherPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::CHEFE);
    }

    public function manage(User $user, ?Teacher $teacher = null): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($user->role === UserRole::CHEFE) {
            return $teacher === null || (int) $teacher->department_id === (int) $user->department_id;
        }

        return false;
    }

    public function manageAvailability(User $user, Teacher $teacher): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($user->role === UserRole::CHEFE) {
            return (int) $teacher->department_id === (int) $user->department_id
                || (int) $teacher->id === (int) $user->teacher_id;
        }

        return $user->teacher_id !== null && (int) $teacher->id === (int) $user->teacher_id;
    }
}
