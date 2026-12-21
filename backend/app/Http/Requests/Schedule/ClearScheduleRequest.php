<?php

namespace App\Http\Requests\Schedule;

use App\Enums\Regime;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class ClearScheduleRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'semester_id' => ['required', 'integer', Rule::exists('semesters', 'id')],
            'course_id' => ['nullable', 'integer', Rule::exists('courses', 'id')],
            'regime' => ['nullable', 'string', Rule::in(Regime::values())],
            'confirm' => ['required', 'accepted'],
        ];
    }

    public function messages(): array
    {
        return [
            'semester_id.required' => 'Seleccione o semestre.',
            'confirm.accepted' => 'É necessário confirmar explicitamente a limpeza dos horários.',
        ];
    }
}
