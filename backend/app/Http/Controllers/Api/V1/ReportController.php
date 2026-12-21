<?php

namespace App\Http\Controllers\Api\V1;

use App\Services\ExportService;
use App\Services\ReportService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;

class ReportController extends BaseApiController
{
    public function __construct(
        private readonly ReportService $reports,
        private readonly ExportService $exporter
    ) {
    }

    public function show(Request $request, string $type): JsonResponse
    {
        $report = $this->reports->generate($request->user(), $type, $request->only([
            'semester_id',
            'course_id',
            'academic_class_id',
            'teacher_id',
            'regime',
        ]));

        unset($report['raw_schedules']);

        return response()->json([
            'data' => $report,
        ]);
    }

    public function export(Request $request, string $type, string $format): Response
    {
        $report = $this->reports->generate($request->user(), $type, $request->only([
            'semester_id',
            'course_id',
            'academic_class_id',
            'teacher_id',
            'regime',
        ]));

        return $this->exporter->exportReport(
            report: $report,
            format: $format,
            filenameBase: 'relatorio_' . $type
        );
    }
}
