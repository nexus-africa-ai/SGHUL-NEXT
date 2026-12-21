<?php

namespace App\Http\Controllers\Api\V1;

use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;
use Throwable;

class HealthController extends BaseApiController
{
    public function __invoke(): JsonResponse
    {
        $dbStatus = 'connected';
        $httpStatus = 200;

        try {
            DB::connection()->getPdo();
        } catch (Throwable) {
            $dbStatus = 'unavailable';
            $httpStatus = 503;
        }

        return response()->json([
            'status' => $dbStatus === 'connected' ? 'ok' : 'degraded',
            'service' => 'SGHUL Next Generation API',
            'version' => 'v1',
            'database' => $dbStatus,
            'timestamp' => now()->toIso8601String(),
        ], $httpStatus);
    }
}
