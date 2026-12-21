<?php

namespace App\Http\Controllers\Api\V1;

use App\Services\PermissionMatrixService;
use Illuminate\Http\JsonResponse;

class RoleController extends BaseApiController
{
    public function __construct(private readonly PermissionMatrixService $permissions)
    {
    }

    public function index(): JsonResponse
    {
        return response()->json([
            'data' => $this->permissions->matrix(),
        ]);
    }
}
