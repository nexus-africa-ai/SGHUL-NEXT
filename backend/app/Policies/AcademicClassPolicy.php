<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\AcademicClass;
use App\Models\User;

class AcademicClassPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::DIRECTOR);
    }

    public function manage(User $user, ?AcademicClass $academicClass = null): bool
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

    public function managePlan(User $user, ?AcademicClass $academicClass = null): bool
    {
        return $this->manage($user, $academicClass);
    }
}