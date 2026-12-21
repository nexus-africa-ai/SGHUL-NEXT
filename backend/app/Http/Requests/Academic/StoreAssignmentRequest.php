<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreAssignmentRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'semester_id' => ['required', 'integer', Rule::exists('semesters', 'id')],
            'academic_class_id' => ['required', 'integer', Rule::exists('classes', 'id')],
            'subject_id' => ['required', 'integer', Rule::exists('subjects', 'id')],
            'weekly_lessons' => ['nullable', 'integer', 'min:1', 'max:20'],
            'teacher_id' => ['nullable', 'integer', Rule::exists('teachers', 'id')],
        ];
    }

    public function messages(): array
    {
        return [
            'semester_id.required' => 'Seleccione o semestre lectivo.',
            'academic_class_id.required' => 'Seleccione a turma.',
            'subject_id.required' => 'Seleccione a disciplina.',
            'weekly_lessons.min' => 'A carga semanal deve ser de pelo menos 1 bloco.',
        ];
    }
}
