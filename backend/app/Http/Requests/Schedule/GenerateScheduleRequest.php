<?php

namespace App\Http\Requests\Schedule;

use App\Enums\Regime;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class GenerateScheduleRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'semester_id' => ['required', 'integer', Rule::exists('semesters', 'id')],
            'course_id' => ['nullable', 'integer', Rule::exists('courses', 'id')],
            'regime' => ['nullable', 'string', Rule::in(Regime::values())],
            'mode' => ['nullable', 'string', Rule::in(['missing_only', 'regenerate'])],
            'preview_only' => ['nullable', 'boolean'],
            'replace_existing' => ['nullable', 'boolean'],
            'async' => ['nullable', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'semester_id.required' => 'Seleccione o semestre lectivo para gerar horários.',
            'semester_id.exists' => 'O semestre seleccionado não existe.',
            'course_id.exists' => 'O curso seleccionado não existe.',
            'mode.in' => 'O modo de geração deve ser missing_only ou regenerate.',
        ];
    }
}
