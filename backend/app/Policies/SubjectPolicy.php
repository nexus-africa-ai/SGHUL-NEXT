<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Subject;
use App\Models\User;

class SubjectPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::CHEFE, UserRole::DIRECTOR);
    }

    public function manage(User $user, ?Subject $subject = null): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        if ($user->role === UserRole::CHEFE) {
            return $subject === null || (int) $subject->department_id === (int) $user->department_id;
        }

        return false;
    }
}
