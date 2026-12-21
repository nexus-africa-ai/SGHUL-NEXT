<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreCourseRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('courses', 'code')],
            'name' => ['required', 'string', 'max:120'],
            'department_id' => ['required', 'integer', Rule::exists('departments', 'id')],
            'duration_years' => ['required', 'integer', 'min:1', 'max:7'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'code.required' => 'O código do curso é obrigatório.',
            'code.unique' => 'Já existe um curso com este código.',
            'name.required' => 'O nome do curso é obrigatório.',
            'department_id.required' => 'Seleccione o departamento responsável.',
            'duration_years.min' => 'A duração mínima é de 1 ano.',
            'duration_years.max' => 'A duração máxima permitida é de 7 anos.',
        ];
    }
}
