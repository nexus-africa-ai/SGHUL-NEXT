<?php

namespace App\Http\Requests\Academic;

use App\Enums\Regime;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StorePeriodRequest extends ApiFormRequest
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
            'day_of_week.min' => 'O dia da semana deve situar-se entre Segunda-feira e Sábado.',
            'day_of_week.max' => 'O dia da semana deve situar-se entre Segunda-feira e Sábado.',
            'start_time.required' => 'Indique a hora de início.',
            'start_time.regex' => 'A hora de início deve estar no formato HH:MM.',
            'end_time.required' => 'Indique a hora de fim.',
            'end_time.regex' => 'A hora de fim deve estar no formato HH:MM.',
            'regime.in' => 'Seleccione um regime válido (laboral ou pós-laboral).',
        ];
    }
}
