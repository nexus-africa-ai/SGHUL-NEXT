<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;

class UpdateAssignmentRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'weekly_lessons' => ['required', 'integer', 'min:1', 'max:20'],
        ];
    }

    public function messages(): array
    {
        return [
            'weekly_lessons.required' => 'Indique o número de aulas semanais.',
            'weekly_lessons.min' => 'A carga semanal deve ser de pelo menos 1 bloco.',
        ];
    }
}
