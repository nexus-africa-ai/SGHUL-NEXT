<?php

namespace App\Http\Requests\Schedule;

use App\Http\Requests\ApiFormRequest;

class ApplyScheduleRunRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'replace_existing' => ['nullable', 'boolean'],
        ];
    }
}
