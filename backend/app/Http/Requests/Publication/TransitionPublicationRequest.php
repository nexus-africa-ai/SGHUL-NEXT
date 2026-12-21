<?php

namespace App\Http\Requests\Publication;

use App\Enums\PublicationStatus;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class TransitionPublicationRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'semester_id' => ['required', 'integer', 'exists:semesters,id'],
            'course_id' => ['required', 'integer', 'exists:courses,id'],
            'target_status' => ['required', Rule::enum(PublicationStatus::class)],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    public function messages(): array
    {
        return [
            'semester_id.required' => 'Seleccione o semestre lectivo.',
            'course_id.required' => 'Seleccione o curso.',
            'target_status.required' => 'Indique o estado de destino.',
        ];
    }
}
