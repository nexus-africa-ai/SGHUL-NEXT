<?php

namespace App\Http\Controllers\Api\V1;

use App\Services\DashboardService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class DashboardController extends BaseApiController
{
    public function __construct(private readonly DashboardService $dashboardService)
    {
    }

    public function summary(Request $request): JsonResponse
    {
        $semesterId = $request->filled('semester_id') ? $request->integer('semester_id') : null;

        return response()->json([
            'data' => $this->dashboardService->summary($request->user(), $semesterId),
        ]);
    }

    public function charts(Request $request): JsonResponse
    {
        $semesterId = $request->filled('semester_id') ? $request->integer('semester_id') : null;

        return response()->json([
            'data' => $this->dashboardService->charts($request->user(), $semesterId),
        ]);
    }
}
