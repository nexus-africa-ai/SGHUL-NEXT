<?php

namespace App\Http\Requests\Academic;

use App\Enums\Regime;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class UpdatePeriodRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'day_of_week' => ['required', 'integer', 'min:0', 'max:5'],
            'start_time' => ['required', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'end_time' => ['required', 'regex:/^\d{2}:\d{2}(:\d{2})?$/'],
            'regime' => ['required', Rule::in(Regime::values())],
        ];
    }

    public function messages(): array
    {
        return [
            'day_of_week.required' => 'Seleccione o dia da semana.',
            'start_time.regex' => 'A hora de início deve estar no formato HH:MM.',
            'end_time.regex' => 'A hora de fim deve estar no formato HH:MM.',
        ];
    }
}
