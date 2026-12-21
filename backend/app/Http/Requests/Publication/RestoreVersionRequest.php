<?php

namespace App\Http\Requests\Publication;

use App\Http\Requests\ApiFormRequest;

class RestoreVersionRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
