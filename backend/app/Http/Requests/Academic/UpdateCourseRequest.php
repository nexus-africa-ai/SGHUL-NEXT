<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class UpdateCourseRequest extends ApiFormRequest
{
    public function rules(): array
    {
        $course = $this->route('course');
        $courseId = is_object($course) ? $course->id : $course;

        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('courses', 'code')->ignore($courseId)],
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
            'code.unique' => 'Já existe outro curso com este código.',
            'name.required' => 'O nome do curso é obrigatório.',
            'department_id.required' => 'Seleccione o departamento responsável.',
        ];
    }
}
