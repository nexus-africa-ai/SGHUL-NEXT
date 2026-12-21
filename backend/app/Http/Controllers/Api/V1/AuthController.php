<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\UpdatePasswordRequest;
use App\Services\AuditService;
use App\Services\AuthService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

class AuthController extends BaseApiController
{
    public function __construct(
        private readonly AuthService $authService,
        private readonly AuditService $audit
    ) {
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $user = $this->authService->attemptLogin(
            email: $request->string('email')->toString(),
            plainPassword: $request->string('password')->toString(),
            request: $request
        );

        Auth::guard('web')->login($user, $request->boolean('remember'));
        $request->session()->regenerate();

        return response()->json([
            'data' => $this->authService->formatUserPayload($user),
            'message' => 'Sessão iniciada com sucesso.',
        ]);
    }

    public function me(Request $request): JsonResponse
    {
        return response()->json([
            'data' => $this->authService->formatUserPayload($request->user()),
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user) {
            $this->audit->record(
                action: 'auth.logout',
                auditableType: $user::class,
                auditableId: $user->id,
                actor: $user,
                request: $request
            );
        }

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(null, 204);
    }

    public function updatePassword(UpdatePasswordRequest $request): JsonResponse
    {
        $this->authService->updatePassword(
            user: $request->user(),
            currentPassword: $request->string('current_password')->toString(),
            newPassword: $request->string('password')->toString(),
            request: $request
        );

        return response()->json([
            'message' => 'Palavra-passe actualizada com sucesso.',
        ]);
    }

    public function sessions(Request $request): JsonResponse
    {
        $sessions = $this->authService->listSessions(
            user: $request->user(),
            currentSessionId: $request->session()->getId()
        );

        return response()->json([
            'data' => $sessions,
        ]);
    }

    public function revokeSession(Request $request, string $sessionId): JsonResponse
    {
        $this->authService->revokeSession($request->user(), $sessionId, $request);

        return response()->json([
            'message' => 'Sessão encerrada com sucesso.',
        ]);
    }

    public function revokeOtherSessions(Request $request): JsonResponse
    {
        $this->authService->revokeOtherSessions(
            user: $request->user(),
            currentSessionId: $request->session()->getId(),
            request: $request
        );

        return response()->json([
            'message' => 'Todas as outras sessões foram encerradas.',
        ]);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        $message = $this->authService->requestPasswordReset(
            email: $request->string('email')->toString(),
            request: $request
        );

        return response()->json([
            'message' => $message,
        ]);
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $this->authService->resetPasswordWithToken(
            credentials: $request->validated(),
            request: $request
        );

        return response()->json([
            'message' => 'Palavra-passe redefinida com sucesso. Já pode iniciar sessão.',
        ]);
    }
}
