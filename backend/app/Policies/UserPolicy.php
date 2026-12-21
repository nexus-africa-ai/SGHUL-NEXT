<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\User;

class UserPolicy
{
    public function viewAny(User $actor): bool
    {
        return $actor->role === UserRole::ADMIN;
    }

    public function view(User $actor, User $target): bool
    {
        return $actor->role === UserRole::ADMIN || $actor->id === $target->id;
    }

    public function create(User $actor): bool
    {
        return $actor->role === UserRole::ADMIN;
    }

    public function update(User $actor, User $target): bool
    {
        return $actor->role === UserRole::ADMIN;
    }

    public function toggleActive(User $actor, User $target): bool
    {
        return $actor->role === UserRole::ADMIN && $actor->id !== $target->id;
    }

    public function resetPassword(User $actor, User $target): bool
    {
        return $actor->role === UserRole::ADMIN;
    }

    public function revokeSessions(User $actor, User $target): bool
    {
        return $actor->role === UserRole::ADMIN || $actor->id === $target->id;
    }

    public function delete(User $actor, User $target): bool
    {
        return $actor->role === UserRole::ADMIN && $actor->id !== $target->id;
    }
}
