<?php

namespace App\Http\Requests\Academic;

use App\Enums\Regime;
use App\Http\Requests\ApiFormRequest;
use App\Models\Course;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreAcademicClassRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('classes', 'code')],
            'course_id' => ['required', 'integer', Rule::exists('courses', 'id')],
            'year' => ['required', 'integer', 'min:1', 'max:7'],
            'regime' => ['required', Rule::in(Regime::values())],
            'student_count' => ['required', 'integer', 'min:0', 'max:500'],
        ];
    }

    public function after(): array
    {
        return [
            function (Validator $validator) {
                if ($validator->errors()->isNotEmpty()) {
                    return;
                }

                $course = Course::query()->find($this->integer('course_id'));
                $year = $this->integer('year');
                if ($course && $year > $course->duration_years) {
                    $validator->errors()->add(
                        'year',
                        "O ano curricular ({$year}.º) excede a duração do curso ({$course->duration_years} ano(s))."
                    );
                }
            },
        ];
    }

    public function messages(): array
    {
        return [
            'code.required' => 'O código da turma é obrigatório.',
            'code.unique' => 'Já existe uma turma com este código.',
            'course_id.required' => 'Seleccione o curso da turma.',
            'year.min' => 'O ano curricular mínimo é o 1.º ano.',
            'student_count.min' => 'O número de estudantes não pode ser negativo.',
        ];
    }
}
