<?php

namespace App\Http\Middleware;

use App\Services\AuditService;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureRole
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function handle(Request $request, Closure $next, string ...$roles): Response
    {
        $user = $request->user();

        if (!$user || !$user->is_active) {
            return response()->json([
                'message' => 'Utilizador não autenticado ou conta inactiva.',
            ], 401);
        }

        if (!in_array($user->role->value, $roles, true)) {
            $this->audit->record(
                action: 'auth.unauthorized',
                auditableType: $user::class,
                auditableId: $user->id,
                newValues: [
                    'path' => $request->path(),
                    'method' => $request->method(),
                    'required_roles' => $roles,
                    'user_role' => $user->role->value,
                ],
                actor: $user,
                request: $request
            );

            return response()->json([
                'message' => 'O seu perfil não tem acesso a esta operação.',
            ], 403);
        }

        return $next($request);
    }
}
