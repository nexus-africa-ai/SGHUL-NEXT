<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreDepartmentRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120', Rule::unique('departments', 'name')],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'O nome do departamento é obrigatório.',
            'name.unique' => 'Já existe um departamento registado com este nome.',
        ];
    }
}
