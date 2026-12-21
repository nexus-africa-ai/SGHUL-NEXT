<?php

namespace App\Policies;

use App\Enums\UserRole;
use App\Models\Course;
use App\Models\SchedulePublication;
use App\Models\ScheduleVersion;
use App\Models\User;

class PublicationPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->hasRole(
            UserRole::ADMIN,
            UserRole::DIRECTOR,
            UserRole::DIRECCAO,
            UserRole::SECRETARIA
        );
    }

    public function viewCourse(User $user, Course $course): bool
    {
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO, UserRole::SECRETARIA)) {
            return true;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $course->id;
    }

    public function submit(User $user, Course $course): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $course->id;
    }

    public function approveOrReject(User $user, ?SchedulePublication $publication = null): bool
    {
        if (! $user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            return false;
        }

        if ($publication && $publication->submitted_by !== null && (int) $publication->submitted_by === (int) $user->id) {
            return false;
        }

        return true;
    }

    public function publish(User $user, Course $course): bool
    {
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            return true;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $course->id;
    }

    public function reopen(User $user, Course $course): bool
    {
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            return true;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $course->id;
    }

    public function archive(User $user): bool
    {
        return $user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO);
    }

    public function viewVersions(User $user, ?Course $course = null): bool
    {
        if ($user->hasRole(UserRole::ADMIN, UserRole::DIRECCAO)) {
            return true;
        }

        if ($user->role === UserRole::DIRECTOR) {
            if (! $course) {
                return (bool) $user->course_id;
            }

            return (int) $user->course_id === (int) $course->id;
        }

        return false;
    }

    public function restoreVersion(User $user, ScheduleVersion $version): bool
    {
        if ($user->role === UserRole::ADMIN) {
            return true;
        }

        return $user->role === UserRole::DIRECTOR && (int) $user->course_id === (int) $version->course_id;
    }
}
