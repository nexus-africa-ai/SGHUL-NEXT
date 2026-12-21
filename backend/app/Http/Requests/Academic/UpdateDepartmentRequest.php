<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class UpdateDepartmentRequest extends ApiFormRequest
{
    public function rules(): array
    {
        $department = $this->route('department');
        $departmentId = is_object($department) ? $department->id : $department;

        return [
            'name' => ['required', 'string', 'max:120', Rule::unique('departments', 'name')->ignore($departmentId)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'O nome do departamento é obrigatório.',
            'name.unique' => 'Já existe outro departamento registado com este nome.',
        ];
    }
}
