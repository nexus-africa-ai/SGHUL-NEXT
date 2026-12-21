<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreSemesterRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:60', Rule::unique('semesters', 'name')],
            'academic_year' => ['nullable', 'string', 'max:20'],
            'start_date' => ['nullable', 'date'],
            'end_date' => ['nullable', 'date'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'O nome do semestre é obrigatório.',
            'name.unique' => 'Já existe um semestre com esta designação.',
            'start_date.date' => 'Indique uma data de início válida.',
            'end_date.date' => 'Indique uma data de fim válida.',
        ];
    }
}
