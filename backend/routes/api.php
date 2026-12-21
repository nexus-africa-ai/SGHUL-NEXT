<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Api\V1\AcademicClassController;
use App\Http\Controllers\Api\V1\AssignmentController;
use App\Http\Controllers\Api\V1\AuditLogController;
use App\Http\Controllers\Api\V1\AuthController;
use App\Http\Controllers\Api\V1\AvailabilityController;
use App\Http\Controllers\Api\V1\CourseController;
use App\Http\Controllers\Api\V1\DashboardController;
use App\Http\Controllers\Api\V1\DepartmentController;
use App\Http\Controllers\Api\V1\HealthController;
use App\Http\Controllers\Api\V1\PeriodController;
use App\Http\Controllers\Api\V1\PublicationController;
use App\Http\Controllers\Api\V1\PublicScheduleController;
use App\Http\Controllers\Api\V1\ReportController;
use App\Http\Controllers\Api\V1\RoleController;
use App\Http\Controllers\Api\V1\RoomController;
use App\Http\Controllers\Api\V1\ScheduleController;
use App\Http\Controllers\Api\V1\SemesterController;
use App\Http\Controllers\Api\V1\SettingController;
use App\Http\Controllers\Api\V1\SubjectController;
use App\Http\Controllers\Api\V1\TeacherController;
use App\Http\Controllers\Api\V1\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('v1')->group(function () {
    // Diagnóstico e Portal Público (sem autenticação)
    Route::get('/health', HealthController::class);

    Route::prefix('public')->group(function () {
        Route::get('/settings', [PublicScheduleController::class, 'settings']);
        Route::get('/semesters', [PublicScheduleController::class, 'semesters']);
        Route::get('/courses', [PublicScheduleController::class, 'courses']);
        Route::get('/options', [PublicScheduleController::class, 'options']);
        Route::get('/schedules', [PublicScheduleController::class, 'schedules']);
        Route::get('/schedules/export/{format}', [PublicScheduleController::class, 'export'])
            ->whereIn('format', ['pdf', 'xlsx']);
    });

    // Autenticação Sanctum SPA (sem registo público)
    Route::prefix('auth')->group(function () {
        Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:login');
        Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:password-reset');
        Route::post('/reset-password', [AuthController::class, 'resetPassword'])->middleware('throttle:password-reset');

        Route::middleware(['auth:sanctum', 'active'])->group(function () {
            Route::post('/logout', [AuthController::class, 'logout']);
            Route::get('/me', [AuthController::class, 'me']);
            Route::put('/password', [AuthController::class, 'updatePassword']);
            Route::get('/sessions', [AuthController::class, 'sessions']);
            Route::delete('/sessions/others', [AuthController::class, 'revokeOtherSessions']);
            Route::delete('/sessions/{sessionId}', [AuthController::class, 'revokeSession']);
        });
    });

    // Rotas autenticadas da plataforma
    Route::middleware(['auth:sanctum', 'active', 'throttle:api'])->group(function () {
        // Perfis e Matriz de Permissões
        Route::get('/roles', [RoleController::class, 'index'])
            ->middleware('role:admin,director,chefe,direccao');

        // Dashboard
        Route::get('/dashboard/summary', [DashboardController::class, 'summary'])
            ->middleware('role:admin,director,chefe,docente,secretaria,direccao');
        Route::get('/dashboard/charts', [DashboardController::class, 'charts'])
            ->middleware('role:admin,director,chefe,docente,secretaria,direccao');

        // Gestão de Utilizadores (Admin)
        Route::get('/users/options', [UserController::class, 'options'])
            ->middleware('role:admin');
        Route::patch('/users/{user}/toggle-active', [UserController::class, 'toggleActive'])
            ->middleware('role:admin');
        Route::post('/users/{user}/reset-password', [UserController::class, 'resetPassword'])
            ->middleware('role:admin');
        Route::delete('/users/{user}/sessions', [UserController::class, 'revokeSessions'])
            ->middleware('role:admin');
        Route::apiResource('users', UserController::class)
            ->middleware('role:admin');

        // Cadastros estruturais
        Route::get('/departments', [DepartmentController::class, 'index'])
            ->middleware('role:admin,chefe,direccao');
        Route::get('/departments/{department}', [DepartmentController::class, 'show'])
            ->middleware('role:admin,chefe,direccao');
        Route::post('/departments', [DepartmentController::class, 'store'])
            ->middleware('role:admin');
        Route::put('/departments/{department}', [DepartmentController::class, 'update'])
            ->middleware('role:admin');
        Route::patch('/departments/{department}/toggle-active', [DepartmentController::class, 'toggleActive'])
            ->middleware('role:admin');
        Route::delete('/departments/{department}', [DepartmentController::class, 'destroy'])
            ->middleware('role:admin');

        Route::get('/courses', [CourseController::class, 'index'])
            ->middleware('role:admin,director,chefe,direccao,secretaria');
        Route::get('/courses/{course}', [CourseController::class, 'show'])
            ->middleware('role:admin,director,chefe,direccao,secretaria');
        Route::post('/courses', [CourseController::class, 'store'])
            ->middleware('role:admin');
        Route::put('/courses/{course}', [CourseController::class, 'update'])
            ->middleware('role:admin');
        Route::delete('/courses/{course}', [CourseController::class, 'destroy'])
            ->middleware('role:admin');

        Route::get('/rooms', [RoomController::class, 'index'])
            ->middleware('role:admin,secretaria,director,direccao');
        Route::get('/rooms/{room}', [RoomController::class, 'show'])
            ->middleware('role:admin,secretaria,director,direccao');
        Route::post('/rooms', [RoomController::class, 'store'])
            ->middleware('role:admin,secretaria');
        Route::put('/rooms/{room}', [RoomController::class, 'update'])
            ->middleware('role:admin,secretaria');
        Route::patch('/rooms/{room}/toggle-available', [RoomController::class, 'toggleAvailable'])
            ->middleware('role:admin,secretaria');
        Route::delete('/rooms/{room}', [RoomController::class, 'destroy'])
            ->middleware('role:admin,secretaria');

        Route::get('/periods', [PeriodController::class, 'index'])
            ->middleware('role:admin,secretaria,director,chefe,docente');
        Route::get('/periods/{period}', [PeriodController::class, 'show'])
            ->middleware('role:admin,secretaria,director,chefe,docente');
        Route::post('/periods', [PeriodController::class, 'store'])
            ->middleware('role:admin,secretaria');
        Route::put('/periods/{period}', [PeriodController::class, 'update'])
            ->middleware('role:admin,secretaria');
        Route::delete('/periods/{period}', [PeriodController::class, 'destroy'])
            ->middleware('role:admin,secretaria');

        Route::get('/semesters', [SemesterController::class, 'index']);
        Route::get('/semesters/{semester}', [SemesterController::class, 'show']);
        Route::post('/semesters', [SemesterController::class, 'store'])
            ->middleware('role:admin,secretaria');
        Route::put('/semesters/{semester}', [SemesterController::class, 'update'])
            ->middleware('role:admin,secretaria');
        Route::post('/semesters/{semester}/activate', [SemesterController::class, 'activate'])
            ->middleware('role:admin,secretaria');
        Route::delete('/semesters/{semester}', [SemesterController::class, 'destroy'])
            ->middleware('role:admin,secretaria');

        Route::get('/teachers/availability-options', [TeacherController::class, 'availabilityOptions'])
            ->middleware('role:admin,chefe,docente,director');
        Route::apiResource('teachers', TeacherController::class)
            ->middleware('role:admin,chefe');

        Route::get('/subjects', [SubjectController::class, 'index'])
            ->middleware('role:admin,chefe,director');
        Route::get('/subjects/{subject}', [SubjectController::class, 'show'])
            ->middleware('role:admin,chefe');
        Route::post('/subjects', [SubjectController::class, 'store'])
            ->middleware('role:admin,chefe');
        Route::put('/subjects/{subject}', [SubjectController::class, 'update'])
            ->middleware('role:admin,chefe');
        Route::delete('/subjects/{subject}', [SubjectController::class, 'destroy'])
            ->middleware('role:admin,chefe');

        Route::apiResource('classes', AcademicClassController::class)
            ->middleware('role:admin,director');

        // Atribuições (Plano da turma e Docente)
        Route::get('/assignments/options', [AssignmentController::class, 'options'])
            ->middleware('role:admin,director,chefe');
        Route::get('/assignments', [AssignmentController::class, 'index'])
            ->middleware('role:admin,director,chefe');
        Route::post('/assignments', [AssignmentController::class, 'store'])
            ->middleware('role:admin,director');
        Route::put('/assignments/{assignment}', [AssignmentController::class, 'update'])
            ->middleware('role:admin,director');
        Route::delete('/assignments/{assignment}', [AssignmentController::class, 'destroy'])
            ->middleware('role:admin,director');
        Route::patch('/assignments/{assignment}/teacher', [AssignmentController::class, 'assignTeacher'])
            ->middleware('role:admin,chefe');

        // Disponibilidade docente
        Route::get('/teachers/{teacher}/availability', [AvailabilityController::class, 'show'])
            ->middleware('role:admin,chefe,docente,director');
        Route::put('/teachers/{teacher}/availability', [AvailabilityController::class, 'update'])
            ->middleware('role:admin,chefe,docente,director');

        // Horários, Motor Inteligente e Conflitos
        Route::get('/schedules', [ScheduleController::class, 'index']);
        Route::get('/schedules/options', [ScheduleController::class, 'options']);
        Route::get('/schedules/grid', [ScheduleController::class, 'grid']);
        Route::get('/schedules/export/{format}', [ScheduleController::class, 'export'])
            ->whereIn('format', ['pdf', 'xlsx']);
        Route::get('/schedules/conflicts', [ScheduleController::class, 'conflicts'])
            ->middleware('role:admin,director,chefe');
        Route::get('/schedules/runs', [ScheduleController::class, 'runs'])
            ->middleware('role:admin,director');
        Route::get('/schedules/runs/{run}', [ScheduleController::class, 'showRun'])
            ->middleware('role:admin,director');
        Route::post('/schedules/runs/{run}/apply', [ScheduleController::class, 'applyRun'])
            ->middleware('role:admin,director');
        Route::post('/schedules/preview', [ScheduleController::class, 'preview'])
            ->middleware('role:admin,director');
        Route::post('/schedules/generate', [ScheduleController::class, 'generate'])
            ->middleware('role:admin,director');
        Route::post('/schedules/validate', [ScheduleController::class, 'validateBeforePublish'])
            ->middleware('role:admin,director');
        Route::delete('/schedules/clear', [ScheduleController::class, 'clear'])
            ->middleware('role:admin,director');
        Route::post('/schedules', [ScheduleController::class, 'store'])
            ->middleware('role:admin,director');
        Route::put('/schedules/{schedule}', [ScheduleController::class, 'update'])
            ->middleware('role:admin,director');
        Route::delete('/schedules/{schedule}', [ScheduleController::class, 'destroy'])
            ->middleware('role:admin,director');

        // Fluxo de Publicação e Versionamento
        Route::get('/publications', [PublicationController::class, 'index'])
            ->middleware('role:admin,director,direccao,secretaria');
        Route::get('/publications/courses/{course}', [PublicationController::class, 'show'])
            ->middleware('role:admin,director,direccao,secretaria');
        Route::get('/publications/courses/{course}/export/{format}', [PublicationController::class, 'exportCourse'])
            ->whereIn('format', ['pdf', 'xlsx'])
            ->middleware('role:admin,director,direccao,secretaria');
        Route::post('/publications/transition', [PublicationController::class, 'transition'])
            ->middleware('role:admin,director,direccao');
        Route::get('/publications/versions', [PublicationController::class, 'versions'])
            ->middleware('role:admin,director,direccao');
        Route::get('/publications/versions/compare', [PublicationController::class, 'compareVersions'])
            ->middleware('role:admin,director,direccao');
        Route::get('/publications/versions/{version}', [PublicationController::class, 'showVersion'])
            ->middleware('role:admin,director,direccao');
        Route::post('/publications/versions/{version}/restore', [PublicationController::class, 'restore'])
            ->middleware('role:admin,director');

        // Relatórios e Exportação
        Route::get('/reports/{type}', [ReportController::class, 'show'])
            ->middleware('role:admin,director,chefe,secretaria,direccao');
        Route::get('/reports/{type}/export/{format}', [ReportController::class, 'export'])
            ->whereIn('format', ['pdf', 'xlsx'])
            ->middleware('role:admin,director,chefe,secretaria,direccao');

        // Auditoria e Configurações
        Route::get('/audit-logs', [AuditLogController::class, 'index'])
            ->middleware('role:admin,direccao');
        Route::get('/settings', [SettingController::class, 'show'])
            ->middleware('role:admin');
        Route::put('/settings', [SettingController::class, 'update'])
            ->middleware('role:admin');
    });
});
