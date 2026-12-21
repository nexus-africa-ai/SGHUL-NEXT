<?php

namespace App\Http\Requests\Academic;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class UpdateAvailabilityRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'unavailable' => ['present', 'array'],
            'unavailable.*.period_id' => ['required', 'integer', Rule::exists('periods', 'id')],
            'unavailable.*.reason' => ['nullable', 'string', 'max:180'],
        ];
    }

    public function messages(): array
    {
        return [
            'unavailable.present' => 'Envie a lista de períodos indisponíveis.',
            'unavailable.array' => 'O formato dos períodos indisponíveis é inválido.',
            'unavailable.*.period_id.exists' => 'Um dos períodos indicados não existe no sistema.',
        ];
    }
}
