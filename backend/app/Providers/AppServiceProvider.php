<?php

namespace App\Providers;

use App\Models\AcademicClass;
use App\Models\Assignment;
use App\Models\AuditLog;
use App\Models\Course;
use App\Models\Department;
use App\Models\InstitutionSetting;
use App\Models\Period;
use App\Models\Room;
use App\Models\Schedule;
use App\Models\ScheduleGenerationRun;
use App\Models\SchedulePublication;
use App\Models\Semester;
use App\Models\Subject;
use App\Models\Teacher;
use App\Models\User;
use App\Policies\AcademicClassPolicy;
use App\Policies\AssignmentPolicy;
use App\Policies\AuditLogPolicy;
use App\Policies\CoursePolicy;
use App\Policies\DepartmentPolicy;
use App\Policies\PeriodPolicy;
use App\Policies\PublicationPolicy;
use App\Policies\RoomPolicy;
use App\Policies\SchedulePolicy;
use App\Policies\SemesterPolicy;
use App\Policies\SettingPolicy;
use App\Policies\SubjectPolicy;
use App\Policies\TeacherPolicy;
use App\Policies\UserPolicy;
use Illuminate\Auth\Notifications\ResetPassword;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Middleware\TrustProxies;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    public function register(): void
    {
        //
    }

    public function boot(): void
    {
        $trustedProxies = trim((string) config('app.trusted_proxies', ''));
        if ($trustedProxies !== '') {
            TrustProxies::at(
                $trustedProxies === '*'
                    ? '*'
                    : array_values(array_filter(array_map('trim', explode(',', $trustedProxies))))
            );
        }

        ResetPassword::createUrlUsing(function (object $notifiable, string $token): string {
            $frontendUrl = rtrim((string) config('app.frontend_url', env('FRONTEND_URL', 'http://localhost:3000')), '/');
            $email = urlencode($notifiable->getEmailForPasswordReset());

            return "{$frontendUrl}/redefinir-senha?token={$token}&email={$email}";
        });

        RateLimiter::for('login', function (Request $request) {
            $email = mb_strtolower((string) $request->input('email', ''));

            return Limit::perMinutes(5, 10)->by($request->ip().'|'.$email);
        });

        RateLimiter::for('password-reset', function (Request $request) {
            return Limit::perMinutes(10, 5)->by($request->ip());
        });

        RateLimiter::for('api', function (Request $request) {
            return Limit::perMinute(120)->by($request->user()?->id ?: $request->ip());
        });

        Gate::policy(User::class, UserPolicy::class);
        Gate::policy(Department::class, DepartmentPolicy::class);
        Gate::policy(Course::class, CoursePolicy::class);
        Gate::policy(Teacher::class, TeacherPolicy::class);
        Gate::policy(Subject::class, SubjectPolicy::class);
        Gate::policy(AcademicClass::class, AcademicClassPolicy::class);
        Gate::policy(Assignment::class, AssignmentPolicy::class);
        Gate::policy(Room::class, RoomPolicy::class);
        Gate::policy(Period::class, PeriodPolicy::class);
        Gate::policy(Semester::class, SemesterPolicy::class);
        Gate::policy(Schedule::class, SchedulePolicy::class);
        Gate::policy(ScheduleGenerationRun::class, SchedulePolicy::class);
        Gate::policy(SchedulePublication::class, PublicationPolicy::class);
        Gate::policy(AuditLog::class, AuditLogPolicy::class);
        Gate::policy(InstitutionSetting::class, SettingPolicy::class);
    }
}
