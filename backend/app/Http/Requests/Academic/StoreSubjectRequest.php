<?php

namespace App\Http\Requests\Academic;

use App\Enums\RoomType;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreSubjectRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('subjects', 'code')],
            'name' => ['required', 'string', 'max:120'],
            'department_id' => ['required', 'integer', Rule::exists('departments', 'id')],
            'course_id' => ['nullable', 'integer', Rule::exists('courses', 'id')],
            'weekly_hours' => ['required', 'integer', 'min:1', 'max:20'],
            'required_room_type' => ['required', Rule::in(RoomType::values())],
        ];
    }

    public function messages(): array
    {
        return [
            'code.required' => 'O código da disciplina é obrigatório.',
            'code.unique' => 'Já existe uma disciplina com este código.',
            'name.required' => 'O nome da disciplina é obrigatório.',
            'department_id.required' => 'Seleccione o departamento da disciplina.',
            'weekly_hours.min' => 'A carga horária semanal deve ser de pelo menos 1 bloco.',
            'required_room_type.in' => 'Seleccione um tipo de sala válido.',
        ];
    }
}
