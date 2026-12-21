<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class PeriodPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::SECRETARIA, UserRole::DIRECTOR, UserRole::CHEFE, UserRole::DOCENTE);
    }

    public function manage(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::SECRETARIA);
    }
}
