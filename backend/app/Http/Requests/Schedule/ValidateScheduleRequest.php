<?php

namespace App\Http\Requests\Schedule;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class ValidateScheduleRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'semester_id' => ['required', 'integer', Rule::exists('semesters', 'id')],
            'course_id' => ['nullable', 'integer', Rule::exists('courses', 'id')],
        ];
    }
}
