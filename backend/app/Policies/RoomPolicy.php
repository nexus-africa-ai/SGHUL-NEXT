<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class RoomPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::SECRETARIA, UserRole::DIRECTOR, UserRole::DIRECCAO);
    }

    public function manage(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::SECRETARIA);
    }
}
