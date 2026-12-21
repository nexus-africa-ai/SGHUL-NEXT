<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreTeacherRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('teachers', 'code')],
            'name' => ['required', 'string', 'max:120'],
            'phone' => ['nullable', 'string', 'max:40'],
            'email' => ['nullable', 'email', 'max:120'],
            'category' => ['nullable', 'string', 'max:80'],
            'department_id' => ['required', 'integer', Rule::exists('departments', 'id')],
        ];
    }

    public function messages(): array
    {
        return [
            'code.required' => 'O código do docente é obrigatório.',
            'code.unique' => 'Já existe um docente com este código.',
            'name.required' => 'O nome do docente é obrigatório.',
            'email.email' => 'Indique um endereço de e-mail válido.',
            'department_id.required' => 'Seleccione o departamento do docente.',
        ];
    }
}
