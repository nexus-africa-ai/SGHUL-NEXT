<?php

namespace App\Services;

use App\Models\InstitutionSetting;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use PhpOffice\PhpSpreadsheet\Cell\Coordinate;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use PhpOffice\PhpSpreadsheet\Writer\Xlsx;

class ExportService
{
    /**
     * @param  array<string, mixed>  $meta
     * @param  Collection<int, array<string, mixed>>|array<int, array<string, mixed>>  $schedules
     */
    public function exportSchedule(array $meta, Collection|array $schedules, string $format, string $filenameBase): Response
    {
        $items = $schedules instanceof Collection ? $schedules : collect($schedules);
        $settings = $this->institutionHeader();
        $emittedAt = now()->format('d/m/Y H:i');

        $mergedMeta = [
            'institution_name' => $settings['institution_name'],
            'system_name' => $settings['system_name'],
            'course_label' => $meta['course_label'] ?? 'Todos os cursos',
            'class_label' => $meta['class_label'] ?? 'Todas as turmas',
            'regime_label' => $meta['regime_label'] ?? 'Todos os regimes',
            'semester_label' => $meta['semester_label'] ?? '-',
            'version_label' => $meta['version_label'] ?? 'Publicação Oficial',
            'emitted_at' => $emittedAt,
            'show_class_in_cell' => (bool) ($meta['show_class_in_cell'] ?? true),
        ];

        $hasSaturday = $items->contains(fn ($s) => (int) ($s['day_of_week'] ?? 0) === 5);
        $days = [
            ['day_of_week' => 0, 'label' => 'Segunda-feira'],
            ['day_of_week' => 1, 'label' => 'Terça-feira'],
            ['day_of_week' => 2, 'label' => 'Quarta-feira'],
            ['day_of_week' => 3, 'label' => 'Quinta-feira'],
            ['day_of_week' => 4, 'label' => 'Sexta-feira'],
        ];
        if ($hasSaturday) {
            $days[] = ['day_of_week' => 5, 'label' => 'Sábado'];
        }

        $timeSlots = $items
            ->map(fn ($s) => [
                'start_time' => (string) ($s['start_time'] ?? ''),
                'end_time' => (string) ($s['end_time'] ?? ''),
            ])
            ->filter(fn ($t) => $t['start_time'] !== '' && $t['end_time'] !== '')
            ->unique(fn ($t) => $t['start_time'] . '|' . $t['end_time'])
            ->sortBy('start_time')
            ->values()
            ->all();

        $matrix = [];
        foreach ($items as $item) {
            $key = ($item['day_of_week'] ?? 0) . '|' . ($item['start_time'] ?? '') . '|' . ($item['end_time'] ?? '');
            $matrix[$key][] = $item;
        }

        $title = $meta['title'] ?? 'Horário Académico Oficial';
        $safeBase = preg_replace('/[^a-zA-Z0-9_-]+/', '_', $filenameBase) ?: 'horario_unilicungo';

        if ($format === 'pdf') {
            $pdf = Pdf::loadView('exports.schedule_pdf', [
                'title' => $title,
                'meta' => $mergedMeta,
                'days' => $days,
                'timeSlots' => $timeSlots,
                'matrix' => $matrix,
                'logoPath' => public_path('assets/brand/unilicungo-brasao.jpg'),
            ])->setPaper('a4', 'landscape');

            $pdf->getCanvas()->page_text(
                35,
                575,
                $this->institutionHeader()['institution_name'] . ' | SGHUL Next Generation',
                'DejaVu Sans',
                7,
                [100, 116, 139]
            );

            $pdf->getCanvas()->page_text(
                740,
                575,
                'Página {PAGE_NUM} de {PAGE_COUNT}',
                'DejaVu Sans',
                7,
                [100, 116, 139]
            );

            return $this->binaryResponse(
                $pdf->output(),
                $safeBase . '.pdf',
                'application/pdf'
            );
        }

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Horário');

        $totalCols = count($days) + 1;
        $lastColLetter = Coordinate::stringFromColumnIndex($totalCols);

        $sheet->setCellValue('A1', $settings['institution_name'] . ' — ' . $title);
        $sheet->mergeCells("A1:{$lastColLetter}1");
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(13)->getColor()->setARGB('FF1B4965');

        $sheet->setCellValue(
            'A2',
            sprintf(
                'Curso: %s | Turma: %s | Regime: %s | Ano/Semestre: %s | Versão: %s | Emitido em %s',
                $mergedMeta['course_label'],
                $mergedMeta['class_label'],
                $mergedMeta['regime_label'],
                $mergedMeta['semester_label'],
                $mergedMeta['version_label'],
                $emittedAt
            )
        );
        $sheet->mergeCells("A2:{$lastColLetter}2");
        $sheet->getStyle('A2')->getFont()->setSize(9)->getColor()->setARGB('FF475569');

        $headerRow = 4;
        $sheet->setCellValue("A{$headerRow}", 'Horas');
        foreach ($days as $idx => $day) {
            $colLetter = Coordinate::stringFromColumnIndex($idx + 2);
            $sheet->setCellValue("{$colLetter}{$headerRow}", $day['label']);
        }

        $sheet->getStyle("A{$headerRow}:{$lastColLetter}{$headerRow}")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['argb' => 'FFFFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FF1B4965']],
            'alignment' => ['horizontal' => Alignment::HORIZONTAL_CENTER, 'vertical' => Alignment::VERTICAL_CENTER],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['argb' => 'FF163B52']]],
        ]);
        $sheet->getRowDimension($headerRow)->setRowHeight(24);

        $currentRow = $headerRow + 1;
        foreach ($timeSlots as $slot) {
            $sheet->setCellValue("A{$currentRow}", $slot['start_time'] . ' - ' . $slot['end_time']);
            $sheet->getStyle("A{$currentRow}")->getFont()->setBold(true);
            $sheet->getStyle("A{$currentRow}")->getAlignment()
                ->setHorizontal(Alignment::HORIZONTAL_CENTER)
                ->setVertical(Alignment::VERTICAL_CENTER);

            $maxLines = 2;
            foreach ($days as $idx => $day) {
                $colLetter = Coordinate::stringFromColumnIndex($idx + 2);
                $cellKey = $day['day_of_week'] . '|' . $slot['start_time'] . '|' . $slot['end_time'];
                $cellLessons = $matrix[$cellKey] ?? [];

                $blocks = [];
                foreach ($cellLessons as $lesson) {
                    $lines = [
                        (string) ($lesson['subject_name'] ?? '-'),
                        (string) ($lesson['teacher_name'] ?? '-'),
                        'Sala ' . ($lesson['room_code'] ?? '-') . ($mergedMeta['show_class_in_cell'] && ! empty($lesson['class_code']) ? ' · ' . $lesson['class_code'] : ''),
                    ];
                    $blocks[] = implode("\n", $lines);
                }

                $text = implode("\n---\n", $blocks);
                if ($text !== '') {
                    $maxLines = max($maxLines, substr_count($text, "\n") + 1);
                }
                $sheet->setCellValueExplicit("{$colLetter}{$currentRow}", $this->sanitizeCellText($text), DataType::TYPE_STRING);
                $sheet->getStyle("{$colLetter}{$currentRow}")->getAlignment()
                    ->setWrapText(true)
                    ->setVertical(Alignment::VERTICAL_TOP);
            }

            $sheet->getStyle("A{$currentRow}:{$lastColLetter}{$currentRow}")->applyFromArray([
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['argb' => 'FFCBD5E1']]],
            ]);
            $sheet->getRowDimension($currentRow)->setRowHeight(max(36, $maxLines * 14));
            $currentRow++;
        }

        $sheet->getColumnDimension('A')->setWidth(18);
        for ($c = 2; $c <= $totalCols; $c++) {
            $sheet->getColumnDimension(Coordinate::stringFromColumnIndex($c))->setWidth(28);
        }

        return $this->xlsxResponse($spreadsheet, $safeBase . '.xlsx');
    }

    /**
     * @param  array<string, mixed>  $report
     */
    public function exportReport(array $report, string $format, string $filenameBase): Response
    {
        $settings = $this->institutionHeader();
        $emittedAt = now()->format('d/m/Y H:i');
        $safeBase = preg_replace('/[^a-zA-Z0-9_-]+/', '_', $filenameBase) ?: 'relatorio_sghul';

        if ($format === 'pdf') {
            $pdf = Pdf::loadView('exports.report_pdf', [
                'institution' => $settings,
                'report' => $report,
                'emittedAt' => $emittedAt,
                'logoPath' => public_path('assets/brand/unilicungo-brasao.jpg'),
            ])->setPaper('a4', 'landscape');

            $pdf->getCanvas()->page_text(
                35,
                575,
                $this->institutionHeader()['institution_name'] . ' | SGHUL Next Generation',
                'DejaVu Sans',
                7,
                [100, 116, 139]
            );

            $pdf->getCanvas()->page_text(
                740,
                575,
                'Página {PAGE_NUM} de {PAGE_COUNT}',
                'DejaVu Sans',
                7,
                [100, 116, 139]
            );

            return $this->binaryResponse(
                $pdf->output(),
                $safeBase . '.pdf',
                'application/pdf'
            );
        }

        $spreadsheet = new Spreadsheet();
        $sheet = $spreadsheet->getActiveSheet();
        $sheet->setTitle('Relatório');

        $columns = $report['columns'] ?? [];
        $rows = $report['rows'] ?? [];
        $colCount = max(1, count($columns));
        $lastColLetter = Coordinate::stringFromColumnIndex($colCount);

        $sheet->setCellValue('A1', $settings['institution_name'] . ' — ' . ($report['title'] ?? 'Relatório'));
        $sheet->mergeCells("A1:{$lastColLetter}1");
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(13)->getColor()->setARGB('FF1B4965');

        $sheet->setCellValue(
            'A2',
            sprintf(
                '%s | Semestre: %s | Âmbito: %s | Emitido em %s',
                $report['subtitle'] ?? '',
                $report['semester_label'] ?? '-',
                $report['scope_label'] ?? 'Institucional',
                $emittedAt
            )
        );
        $sheet->mergeCells("A2:{$lastColLetter}2");
        $sheet->getStyle('A2')->getFont()->setSize(9)->getColor()->setARGB('FF475569');

        $headerRow = 4;
        foreach ($columns as $idx => $col) {
            $colLetter = Coordinate::stringFromColumnIndex($idx + 1);
            $sheet->setCellValue("{$colLetter}{$headerRow}", $col['label']);
        }

        $sheet->getStyle("A{$headerRow}:{$lastColLetter}{$headerRow}")->applyFromArray([
            'font' => ['bold' => true, 'color' => ['argb' => 'FFFFFFFF']],
            'fill' => ['fillType' => Fill::FILL_SOLID, 'startColor' => ['argb' => 'FF1B4965']],
            'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['argb' => 'FF163B52']]],
        ]);

        $rowNum = $headerRow + 1;
        foreach ($rows as $row) {
            foreach ($columns as $idx => $col) {
                $colLetter = Coordinate::stringFromColumnIndex($idx + 1);
                $val = $row[$col['key']] ?? '-';
                if (is_int($val) || is_float($val)) {
                    $sheet->setCellValue("{$colLetter}{$rowNum}", $val);
                } else {
                    $text = is_scalar($val) ? (string) $val : (string) json_encode($val, JSON_UNESCAPED_UNICODE);
                    $sheet->setCellValueExplicit("{$colLetter}{$rowNum}", $this->sanitizeCellText($text), DataType::TYPE_STRING);
                }
            }
            $sheet->getStyle("A{$rowNum}:{$lastColLetter}{$rowNum}")->applyFromArray([
                'borders' => ['allBorders' => ['borderStyle' => Border::BORDER_THIN, 'color' => ['argb' => 'FFCBD5E1']]],
            ]);
            $rowNum++;
        }

        for ($c = 1; $c <= $colCount; $c++) {
            $sheet->getColumnDimension(Coordinate::stringFromColumnIndex($c))->setAutoSize(true);
        }

        return $this->xlsxResponse($spreadsheet, $safeBase . '.xlsx');
    }

    /**
     * @return array{institution_name: string, system_name: string}
     */
    private function institutionHeader(): array
    {
        $setting = InstitutionSetting::query()->first();

        return [
            'institution_name' => $setting?->institution_name ?: 'Universidade Licungo',
            'system_name' => $setting?->system_name ?: 'SGHUL Next Generation',
        ];
    }

    private function xlsxResponse(Spreadsheet $spreadsheet, string $filename): Response
    {
        $writer = new Xlsx($spreadsheet);
        ob_start();
        $writer->save('php://output');
        $content = (string) ob_get_clean();

        return $this->binaryResponse(
            $content,
            $filename,
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        );
    }

    private function sanitizeCellText(string $text): string
    {
        if ($text === '') {
            return '';
        }

        if (preg_match('/^[=+\-@\t\r]/', $text) === 1 && ! is_numeric($text) && $text !== '-') {
            return "'" . $text;
        }

        return $text;
    }

    private function binaryResponse(string $binary, string $filename, string $contentType): Response
    {
        return response($binary, 200, [
            'Content-Type' => $contentType,
            'Content-Disposition' => 'attachment; filename="' . $filename . '"',
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
        ]);
    }
}
