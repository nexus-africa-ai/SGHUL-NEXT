<?php

namespace App\Services;

use App\Models\LoginAttempt;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly PermissionMatrixService $permissions
    ) {
    }

    /**
     * Autentica com bloqueio progressivo, verificação de conta activa e
     * compatibilidade com hashes legados ($2y$) via Hash::check().
     */
    public function attemptLogin(string $email, string $plainPassword, Request $request): User
    {
        $normalizedEmail = mb_strtolower(trim($email));
        $attemptKey = mb_substr($request->ip().'|'.$normalizedEmail, 0, 190);

        $attempt = LoginAttempt::query()->where('attempt_key', $attemptKey)->first();
        if ($attempt && $attempt->locked_until && $attempt->locked_until->isFuture()) {
            $minutes = max(1, (int) ceil(now()->diffInSeconds($attempt->locked_until) / 60));

            $this->audit->record(
                action: 'auth.locked_out',
                auditableType: User::class,
                newValues: ['email' => $normalizedEmail, 'locked_until' => $attempt->locked_until->toIso8601String()],
                request: $request
            );

            throw ValidationException::withMessages([
                'email' => ["Conta temporariamente bloqueada devido a tentativas falhadas. Aguarde {$minutes} minuto(s)."],
            ]);
        }

        $user = User::query()
            ->with(['course:id,code,name', 'department:id,name', 'teacher:id,code,name'])
            ->where('email', $normalizedEmail)
            ->first();

        if ($user && !$user->is_active) {
            $this->audit->record(
                action: 'auth.inactive_login_blocked',
                auditableType: User::class,
                auditableId: $user->id,
                actor: $user,
                request: $request
            );

            throw ValidationException::withMessages([
                'email' => ['Esta conta encontra-se desactivada. Contacte a administração.'],
            ]);
        }

        if (!$user || !Hash::check($plainPassword, $user->password)) {
            $this->registerFailedAttempt($attemptKey, $normalizedEmail, $user?->id, $request);

            throw ValidationException::withMessages([
                'email' => ['E-mail ou palavra-passe incorrectos.'],
            ]);
        }

        // Limpa tentativas falhadas após login bem-sucedido
        LoginAttempt::query()->where('attempt_key', $attemptKey)->delete();

        if (Hash::needsRehash($user->password)) {
            $user->forceFill([
                'password' => Hash::make($plainPassword),
            ])->save();
        }

        $this->audit->record(
            action: 'auth.login',
            auditableType: User::class,
            auditableId: $user->id,
            actor: $user,
            request: $request
        );

        return $user;
    }

    private function registerFailedAttempt(
        string $attemptKey,
        string $email,
        ?int $userId,
        Request $request
    ): void {
        $record = LoginAttempt::query()->firstOrNew(['attempt_key' => $attemptKey]);
        $record->attempts = ($record->attempts ?? 0) + 1;
        $record->last_attempt_at = now();

        // Bloqueio progressivo: 5 falhas -> 2 min; 8 -> 10 min; 12+ -> 30 min
        if ($record->attempts >= 12) {
            $record->locked_until = now()->addMinutes(30);
        } elseif ($record->attempts >= 8) {
            $record->locked_until = now()->addMinutes(10);
        } elseif ($record->attempts >= 5) {
            $record->locked_until = now()->addMinutes(2);
        }

        $record->save();

        $this->audit->record(
            action: 'auth.login_failed',
            auditableType: User::class,
            auditableId: $userId,
            newValues: ['email' => $email, 'attempts' => $record->attempts],
            request: $request
        );
    }

    public function formatUserPayload(User $user): array
    {
        $user->loadMissing([
            'course:id,code,name',
            'department:id,name',
            'teacher:id,code,name',
        ]);

        return [
            'id' => $user->id,
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'is_active' => $user->is_active,
            'course_id' => $user->course_id,
            'department_id' => $user->department_id,
            'teacher_id' => $user->teacher_id,
            'course' => $user->course,
            'department' => $user->department,
            'teacher' => $user->teacher,
            'permissions' => $this->permissions->permissionsForUser($user),
        ];
    }

    public function updatePassword(User $user, string $currentPassword, string $newPassword, Request $request): void
    {
        if (!Hash::check($currentPassword, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['A palavra-passe actual está errada.'],
            ]);
        }

        $user->forceFill([
            'password' => Hash::make($newPassword),
        ])->save();

        $this->audit->record(
            action: 'auth.password_updated',
            auditableType: User::class,
            auditableId: $user->id,
            actor: $user,
            request: $request
        );
    }

    public function terminateAllSessions(User $user): void
    {
        DB::table(config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->delete();

        $user->tokens()->delete();
    }

    public function listSessions(User $user, string $currentSessionId): array
    {
        $rows = DB::table(config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->orderByDesc('last_activity')
            ->get(['id', 'ip_address', 'user_agent', 'last_activity']);

        return $rows->map(fn ($row) => [
            'id' => $row->id,
            'ip_address' => $row->ip_address,
            'user_agent' => $row->user_agent,
            'last_activity' => date('c', (int) $row->last_activity),
            'is_current' => hash_equals($currentSessionId, $row->id),
        ])->values()->all();
    }

    public function revokeSession(User $user, string $sessionId, Request $request): void
    {
        DB::table(config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->where('id', $sessionId)
            ->delete();

        $this->audit->record(
            action: 'auth.session_revoked',
            auditableType: User::class,
            auditableId: $user->id,
            newValues: ['session_id' => $sessionId],
            actor: $user,
            request: $request
        );
    }

    public function revokeOtherSessions(User $user, string $currentSessionId, Request $request): void
    {
        DB::table(config('session.table', 'sessions'))
            ->where('user_id', $user->id)
            ->where('id', '!=', $currentSessionId)
            ->delete();

        $this->audit->record(
            action: 'auth.other_sessions_revoked',
            auditableType: User::class,
            auditableId: $user->id,
            actor: $user,
            request: $request
        );
    }

    public function requestPasswordReset(string $email, Request $request): string
    {
        $normalizedEmail = mb_strtolower(trim($email));
        $user = User::query()->where('email', $normalizedEmail)->where('is_active', true)->first();

        if ($user) {
            $status = Password::broker()->sendResetLink(['email' => $normalizedEmail]);
            $this->audit->record(
                action: 'auth.password_reset_requested',
                auditableType: User::class,
                auditableId: $user->id,
                newValues: ['broker_status' => $status],
                actor: $user,
                request: $request
            );
        }

        // Resposta neutra para não enumerar contas existentes
        return 'Se o e-mail corresponder a uma conta activa, as instruções de recuperação foram enviadas.';
    }

    public function resetPasswordWithToken(array $credentials, Request $request): void
    {
        $status = Password::broker()->reset(
            [
                'email' => mb_strtolower(trim($credentials['email'])),
                'password' => $credentials['password'],
                'password_confirmation' => $credentials['password_confirmation'],
                'token' => $credentials['token'],
            ],
            function (User $user, string $password) use ($request) {
                $user->forceFill([
                    'password' => Hash::make($password),
                    'remember_token' => Str::random(60),
                ])->save();

                $this->terminateAllSessions($user);

                $this->audit->record(
                    action: 'auth.password_reset_completed',
                    auditableType: User::class,
                    auditableId: $user->id,
                    actor: $user,
                    request: $request
                );
            }
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => [__($status)],
            ]);
        }
    }
}
