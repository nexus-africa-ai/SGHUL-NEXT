<?php

namespace App\Http\Requests\Schedule;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class UpdateScheduleRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'period_id' => ['required', 'integer', Rule::exists('periods', 'id')],
            'room_id' => ['required', 'integer', Rule::exists('rooms', 'id')],
            'teacher_id' => ['nullable', 'integer', Rule::exists('teachers', 'id')],
        ];
    }

    public function messages(): array
    {
        return [
            'period_id.required' => 'Seleccione o novo período horário.',
            'room_id.required' => 'Seleccione a sala.',
        ];
    }
}
