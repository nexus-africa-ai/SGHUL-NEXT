<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;

class UpdateSettingsRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'institution_name' => ['required', 'string', 'max:160'],
            'system_name' => ['required', 'string', 'max:160'],
            'slogan' => ['required', 'string', 'max:200'],
            'academic_year_default' => ['required', 'string', 'max:20'],
            'lesson_duration_minutes' => ['required', 'integer', 'min:30', 'max:180'],
            'min_break_minutes' => ['required', 'integer', 'min:0', 'max:60'],
            'public_teacher_search_enabled' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'institution_name.required' => 'O nome da instituição é obrigatório.',
            'system_name.required' => 'O nome do sistema é obrigatório.',
            'slogan.required' => 'O lema institucional é obrigatório.',
            'academic_year_default.required' => 'O ano lectivo padrão é obrigatório.',
            'lesson_duration_minutes.min' => 'A duração mínima da aula deve ser de pelo menos 30 minutos.',
            'min_break_minutes.min' => 'O intervalo mínimo não pode ser negativo.',
        ];
    }
}
