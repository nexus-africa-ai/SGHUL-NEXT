<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Users\AdminResetPasswordRequest;
use App\Http\Requests\Users\StoreUserRequest;
use App\Http\Requests\Users\UpdateUserRequest;
use App\Models\Course;
use App\Models\Department;
use App\Models\Teacher;
use App\Models\User;
use App\Services\AuditService;
use App\Services\AuthService;
use App\Services\UserManagementService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class UserController extends BaseApiController
{
    public function __construct(
        private readonly UserManagementService $users,
        private readonly AuthService $authService,
        private readonly AuditService $audit
    ) {
    }

    public function index(Request $request): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        $query = User::query()
            ->with(['course:id,code,name', 'department:id,name', 'teacher:id,code,name']);

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('email', 'like', "%{$search}%");
            });
        }

        if ($role = $request->query('role')) {
            $query->where('role', $role);
        }

        if ($request->has('is_active') && $request->query('is_active') !== '') {
            $query->where('is_active', filter_var($request->query('is_active'), FILTER_VALIDATE_BOOLEAN));
        }

        $perPage = min(50, max(5, $request->integer('per_page', 15)));
        $paginator = $query->orderBy('name')->paginate($perPage);

        return response()->json([
            'data' => $paginator->items(),
            'meta' => [
                'current_page' => $paginator->currentPage(),
                'last_page' => $paginator->lastPage(),
                'per_page' => $paginator->perPage(),
                'total' => $paginator->total(),
            ],
        ]);
    }

    public function options(): JsonResponse
    {
        $this->authorize('viewAny', User::class);

        return response()->json([
            'data' => [
                'departments' => Department::query()->orderBy('name')->get(['id', 'name']),
                'courses' => Course::query()->orderBy('name')->get(['id', 'code', 'name', 'department_id']),
                'teachers' => Teacher::query()->orderBy('name')->get(['id', 'code', 'name', 'department_id']),
            ],
        ]);
    }

    public function store(StoreUserRequest $request): JsonResponse
    {
        $this->authorize('create', User::class);

        $created = $this->users->create($request->validated(), $request->user(), $request);

        return response()->json([
            'data' => $created,
            'message' => 'Utilizador criado com sucesso.',
        ], 201);
    }

    public function show(User $user): JsonResponse
    {
        $this->authorize('view', $user);

        return response()->json([
            'data' => $user->load(['course:id,code,name', 'department:id,name', 'teacher:id,code,name']),
        ]);
    }

    public function update(UpdateUserRequest $request, User $user): JsonResponse
    {
        $this->authorize('update', $user);

        $updated = $this->users->update($user, $request->validated(), $request->user(), $request);

        return response()->json([
            'data' => $updated,
            'message' => 'Utilizador actualizado com sucesso.',
        ]);
    }

    public function toggleActive(Request $request, User $user): JsonResponse
    {
        $this->authorize('toggleActive', $user);

        $isActive = $request->boolean('is_active', !$user->is_active);
        $updated = $this->users->setActiveStatus($user, $isActive, $request->user(), $request);

        return response()->json([
            'data' => $updated,
            'message' => $isActive ? 'Conta activada com sucesso.' : 'Conta desactivada e sessões encerradas.',
        ]);
    }

    public function resetPassword(AdminResetPasswordRequest $request, User $user): JsonResponse
    {
        $this->authorize('resetPassword', $user);

        $this->users->adminResetPassword(
            target: $user,
            newPassword: $request->string('password')->toString(),
            actor: $request->user(),
            request: $request
        );

        return response()->json([
            'message' => 'Palavra-passe redefinida e sessões anteriores encerradas.',
        ]);
    }

    public function revokeSessions(Request $request, User $user): JsonResponse
    {
        $this->authorize('revokeSessions', $user);

        $this->authService->terminateAllSessions($user);
        $this->audit->record(
            action: 'user.sessions_revoked_by_admin',
            auditableType: User::class,
            auditableId: $user->id,
            actor: $request->user(),
            request: $request
        );

        return response()->json([
            'message' => 'Todas as sessões do utilizador foram encerradas.',
        ]);
    }

    public function destroy(Request $request, User $user): JsonResponse
    {
        $this->authorize('delete', $user);

        $this->users->delete($user, $request->user(), $request);

        return response()->json([
            'message' => 'Utilizador eliminado com sucesso.',
        ]);
    }
}
