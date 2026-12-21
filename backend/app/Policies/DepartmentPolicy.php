<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Department;
use App\Models\User;

class DepartmentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::CHEFE, UserRole::DIRECCAO);
    }

    public function view(User $user, Department $department): bool
    {
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            return true;
        }

        return $user->role === UserRole::CHEFE && (int) $user->department_id === (int) $department->id;
    }

    public function manage(User $user): bool
    {
        return $user->role === UserRole::ADMIN;
    }
}
