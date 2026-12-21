<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class UpdateSemesterRequest extends ApiFormRequest
{
    public function rules(): array
    {
        $semester = $this->route('semester');
        $semesterId = is_object($semester) ? $semester->id : $semester;

        return [
            'name' => ['required', 'string', 'max:60', Rule::unique('semesters', 'name')->ignore($semesterId)],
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
            'name.unique' => 'Já existe outro semestre com esta designação.',
        ];
    }
}
