<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Course;
use App\Models\User;

class CoursePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(
            UserRole::ADMIN,
            UserRole::DIRECTOR,
            UserRole::CHEFE,
            UserRole::DIRECCAO,
            UserRole::SECRETARIA
        );
    }

    public function view(User $user, Course $course): bool
    {
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO, UserRole::SECRETARIA)) {
            return true;
        }

        if ($user->role === UserRole::CHEFE) {
            return (int) $course->department_id === (int) $user->department_id;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $course->id;
    }

    public function manage(User $user): bool
    {
        return $user->role === UserRole::ADMIN;
    }
}
