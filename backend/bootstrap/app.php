<?php

use App\Http\Middleware\EnsureActiveUser;
use App\Http\Middleware\EnsureRole;
use App\Http\Middleware\SecurityHeaders;
use App\Services\AuditService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        apiPrefix: 'api',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->statefulApi();
        $middleware->redirectGuestsTo(function (Request $request): ?string {
            return $request->is('api/*') ? null : route('login');
        });
        $middleware->append(SecurityHeaders::class);

        $middleware->alias([
            'active' => EnsureActiveUser::class,
            'role' => EnsureRole::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        $exceptions->shouldRenderJsonWhen(function (Request $request, Throwable $e): bool {
            return $request->is('api/*') || $request->expectsJson();
        });

        $exceptions->report(function (AuthorizationException $e): void {
            $request = request();
            $user = $request->user();

            if ($user && $request->is('api/*')) {
                app(AuditService::class)->record(
                    action: 'auth.unauthorized',
                    auditableType: $user::class,
                    auditableId: $user->id,
                    newValues: [
                        'path' => $request->path(),
                        'method' => $request->method(),
                        'message' => $e->getMessage(),
                    ],
                    actor: $user,
                    request: $request
                );
            }
        });
    })
    ->create();
