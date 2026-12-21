<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class AssignTeacherRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'teacher_id' => ['nullable', 'integer', Rule::exists('teachers', 'id')],
        ];
    }

    public function messages(): array
    {
        return [
            'teacher_id.exists' => 'O docente seleccionado não foi encontrado.',
        ];
    }
}
