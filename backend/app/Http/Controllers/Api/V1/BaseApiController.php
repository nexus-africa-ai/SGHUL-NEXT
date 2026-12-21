<?php

namespace App\Http\Controllers\Api\V1;

use Illuminate\Foundation\Auth\Access\AuthorizesRequests;
use Illuminate\Http\JsonResponse;
use Illuminate\Routing\Controller;

abstract class BaseApiController extends Controller
{
    use AuthorizesRequests;

    protected function notImplemented(string $phase): JsonResponse
    {
        return response()->json([
            'message' => "Endpoint reservado na fundação tecnológica; implementação completa prevista na {$phase}.",
        ], 501);
    }
}
