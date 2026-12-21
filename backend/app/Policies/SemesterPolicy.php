<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class SemesterPolicy
{
    public function viewAny(User $user): bool
    {
        return true;
    }

    public function manage(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::SECRETARIA);
    }
}
