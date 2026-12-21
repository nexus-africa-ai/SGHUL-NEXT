<?php

namespace App\Http\Requests\Schedule;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreScheduleRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'semester_id' => ['required', 'integer', Rule::exists('semesters', 'id')],
            'assignment_id' => ['required', 'integer', Rule::exists('assignments', 'id')],
            'period_id' => ['required', 'integer', Rule::exists('periods', 'id')],
            'room_id' => ['required', 'integer', Rule::exists('rooms', 'id')],
            'teacher_id' => ['nullable', 'integer', Rule::exists('teachers', 'id')],
        ];
    }

    public function messages(): array
    {
        return [
            'semester_id.required' => 'Seleccione o semestre.',
            'assignment_id.required' => 'Seleccione a disciplina e turma.',
            'period_id.required' => 'Seleccione o período horário.',
            'room_id.required' => 'Seleccione a sala.',
        ];
    }
}
