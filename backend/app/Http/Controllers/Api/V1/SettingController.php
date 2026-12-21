<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Requests\Academic\UpdateSettingsRequest;
use App\Models\InstitutionSetting;
use App\Services\AuditService;
use Illuminate\Http\JsonResponse;
use Illuminate\Support\Facades\DB;

class SettingController extends BaseApiController
{
    public function __construct(private readonly AuditService $audit)
    {
    }

    public function show(): JsonResponse
    {
        $this->authorize('manage', InstitutionSetting::class);

        $setting = InstitutionSetting::query()->firstOrCreate([], [
            'institution_name' => 'Universidade Licungo',
            'system_name' => 'SGHUL Next Generation',
            'slogan' => 'Gestão Inteligente. Horários Eficientes. Universidade Conectada.',
            'academic_year_default' => (string) now()->year,
            'lesson_duration_minutes' => 45,
            'min_break_minutes' => 15,
            'public_teacher_search_enabled' => false,
        ]);

        return response()->json([
            'data' => $setting,
        ]);
    }

    public function update(UpdateSettingsRequest $request): JsonResponse
    {
        $this->authorize('manage', InstitutionSetting::class);

        $validated = $request->validated();

        $updated = DB::transaction(function () use ($validated, $request) {
            $setting = InstitutionSetting::query()->firstOrCreate([]);
            $old = $setting->only([
                'institution_name',
                'system_name',
                'slogan',
                'academic_year_default',
                'lesson_duration_minutes',
                'min_break_minutes',
                'public_teacher_search_enabled',
            ]);

            $payload = [
                'institution_name' => trim($validated['institution_name']),
                'system_name' => trim($validated['system_name']),
                'slogan' => trim($validated['slogan']),
                'academic_year_default' => trim($validated['academic_year_default']),
                'lesson_duration_minutes' => (int) $validated['lesson_duration_minutes'],
                'min_break_minutes' => (int) $validated['min_break_minutes'],
                'public_teacher_search_enabled' => array_key_exists('public_teacher_search_enabled', $validated)
                    ? (bool) $validated['public_teacher_search_enabled']
                    : (bool) $setting->public_teacher_search_enabled,
            ];

            $setting->update($payload);

            $this->audit->record(
                'settings.updated',
                InstitutionSetting::class,
                $setting->id,
                $old,
                $payload,
                $request->user(),
                $request
            );

            return $setting->fresh();
        });

        return response()->json([
            'data' => $updated,
            'message' => 'Parâmetros institucionais actualizados com sucesso.',
        ]);
    }
}
