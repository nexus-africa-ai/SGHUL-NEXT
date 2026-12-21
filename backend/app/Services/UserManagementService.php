<?php

namespace App\Services;

use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class UserManagementService
{
    public function __construct(
        private readonly AuditService $audit,
        private readonly AuthService $authService
    ) {
    }

    public function create(array $data, User $actor, Request $request): User
    {
        $normalized = $this->normalizeAndValidateScope($data);

        $user = DB::transaction(function () use ($normalized, $actor, $request) {
            $user = User::create([
                'name' => $normalized['name'],
                'email' => $normalized['email'],
                'password' => Hash::make($normalized['password']),
                'role' => $normalized['role'],
                'is_active' => $normalized['is_active'],
                'course_id' => $normalized['course_id'],
                'department_id' => $normalized['department_id'],
                'teacher_id' => $normalized['teacher_id'],
            ]);

            $this->audit->record(
                action: 'user.created',
                auditableType: User::class,
                auditableId: $user->id,
                newValues: $this->safeSnapshot($user),
                actor: $actor,
                request: $request
            );

            return $user;
        });

        return $user->load(['course:id,code,name', 'department:id,name', 'teacher:id,code,name']);
    }

    public function update(User $target, array $data, User $actor, Request $request): User
    {
        $oldSnapshot = $this->safeSnapshot($target);
        $oldRole = $target->role->value;
        $wasActive = $target->is_active;

        $normalized = $this->normalizeAndValidateScope($data, $target);

        if ($target->id === $actor->id) {
            if ($normalized['role'] !== UserRole::ADMIN->value || !$normalized['is_active']) {
                throw ValidationException::withMessages([
                    'role' => ['Não pode remover o seu próprio acesso de administrador nem desactivar a própria conta.'],
                ]);
            }
        }

        DB::transaction(function () use ($target, $normalized, $oldSnapshot, $oldRole, $wasActive, $actor, $request) {
            $updatePayload = [
                'name' => $normalized['name'],
                'email' => $normalized['email'],
                'role' => $normalized['role'],
                'is_active' => $normalized['is_active'],
                'course_id' => $normalized['course_id'],
                'department_id' => $normalized['department_id'],
                'teacher_id' => $normalized['teacher_id'],
            ];

            if (!empty($normalized['password'])) {
                $updatePayload['password'] = Hash::make($normalized['password']);
            }

            $target->update($updatePayload);

            $newSnapshot = $this->safeSnapshot($target->fresh());

            $this->audit->record(
                action: 'user.updated',
                auditableType: User::class,
                auditableId: $target->id,
                oldValues: $oldSnapshot,
                newValues: $newSnapshot,
                actor: $actor,
                request: $request
            );

            if ($oldRole !== $normalized['role']) {
                $this->audit->record(
                    action: 'user.role_changed',
                    auditableType: User::class,
                    auditableId: $target->id,
                    oldValues: ['role' => $oldRole],
                    newValues: ['role' => $normalized['role']],
                    actor: $actor,
                    request: $request
                );
            }

            if ($wasActive !== $normalized['is_active']) {
                $this->audit->record(
                    action: $normalized['is_active'] ? 'user.activated' : 'user.deactivated',
                    auditableType: User::class,
                    auditableId: $target->id,
                    oldValues: ['is_active' => $wasActive],
                    newValues: ['is_active' => $normalized['is_active']],
                    actor: $actor,
                    request: $request
                );
            }

            if (!$normalized['is_active'] || $oldRole !== $normalized['role']) {
                $this->authService->terminateAllSessions($target);
            }
        });

        return $target->fresh(['course:id,code,name', 'department:id,name', 'teacher:id,code,name']);
    }

    public function setActiveStatus(User $target, bool $isActive, User $actor, Request $request): User
    {
        if ($target->id === $actor->id && !$isActive) {
            throw ValidationException::withMessages([
                'is_active' => ['Não pode desactivar a sua própria conta.'],
            ]);
        }

        $oldActive = $target->is_active;

        DB::transaction(function () use ($target, $isActive, $oldActive, $actor, $request) {
            $target->update(['is_active' => $isActive]);

            if (!$isActive) {
                $this->authService->terminateAllSessions($target);
            }

            $this->audit->record(
                action: $isActive ? 'user.activated' : 'user.deactivated',
                auditableType: User::class,
                auditableId: $target->id,
                oldValues: ['is_active' => $oldActive],
                newValues: ['is_active' => $isActive],
                actor: $actor,
                request: $request
            );
        });

        return $target->fresh(['course:id,code,name', 'department:id,name', 'teacher:id,code,name']);
    }

    public function adminResetPassword(User $target, string $newPassword, User $actor, Request $request): void
    {
        DB::transaction(function () use ($target, $newPassword, $actor, $request) {
            $target->forceFill([
                'password' => Hash::make($newPassword),
                'remember_token' => Str::random(60),
            ])->save();

            $this->authService->terminateAllSessions($target);

            $this->audit->record(
                action: 'user.password_reset_by_admin',
                auditableType: User::class,
                auditableId: $target->id,
                actor: $actor,
                request: $request
            );
        });
    }

    public function delete(User $target, User $actor, Request $request): void
    {
        if ($target->id === $actor->id) {
            throw ValidationException::withMessages([
                'id' => ['Não pode eliminar a sua própria conta.'],
            ]);
        }

        DB::transaction(function () use ($target, $actor, $request) {
            $snapshot = $this->safeSnapshot($target);
            $this->authService->terminateAllSessions($target);
            $target->delete();

            $this->audit->record(
                action: 'user.deleted',
                auditableType: User::class,
                auditableId: $target->id,
                oldValues: $snapshot,
                actor: $actor,
                request: $request
            );
        });
    }

    private function normalizeAndValidateScope(array $data, ?User $existing = null): array
    {
        $role = $data['role'];
        $courseId = $data['course_id'] ?? null;
        $departmentId = $data['department_id'] ?? null;
        $teacherId = $data['teacher_id'] ?? null;

        if ($role === UserRole::DIRECTOR->value && !$courseId) {
            throw ValidationException::withMessages([
                'course_id' => ['Indique o curso associado a este Director de Curso.'],
            ]);
        }

        if ($role === UserRole::CHEFE->value && !$departmentId) {
            throw ValidationException::withMessages([
                'department_id' => ['Indique o departamento associado a este Chefe de Departamento.'],
            ]);
        }

        if ($role === UserRole::DOCENTE->value && !$teacherId) {
            throw ValidationException::withMessages([
                'teacher_id' => ['Indique a ficha de docente associada ao perfil Docente.'],
            ]);
        }

        // Limpa vínculos incompatíveis com o perfil (corrige bug do sistema legado)
        if ($role !== UserRole::DIRECTOR->value) {
            $courseId = null;
        }
        if ($role !== UserRole::CHEFE->value) {
            $departmentId = null;
        }
        if (!in_array($role, [UserRole::DOCENTE->value, UserRole::DIRECTOR->value, UserRole::CHEFE->value], true)) {
            $teacherId = null;
        }

        return [
            'name' => trim($data['name']),
            'email' => mb_strtolower(trim($data['email'])),
            'password' => $data['password'] ?? null,
            'role' => $role,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : ($existing?->is_active ?? true),
            'course_id' => $courseId,
            'department_id' => $departmentId,
            'teacher_id' => $teacherId,
        ];
    }

    private function safeSnapshot(User $user): array
    {
        return [
            'name' => $user->name,
            'email' => $user->email,
            'role' => $user->role->value,
            'is_active' => $user->is_active,
            'course_id' => $user->course_id,
            'department_id' => $user->department_id,
            'teacher_id' => $user->teacher_id,
        ];
    }
}
