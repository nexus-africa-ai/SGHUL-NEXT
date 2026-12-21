<?php

namespace App\Http\Requests\Auth;

use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rules\Password;

class UpdatePasswordRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'confirmed', Password::min(8)],
        ];
    }

    public function messages(): array
    {
        return [
            'current_password.required' => 'Indique a palavra-passe actual.',
            'password.required' => 'Indique a nova palavra-passe.',
            'password.confirmed' => 'A confirmação da palavra-passe não coincide.',
            'password.min' => 'A nova palavra-passe precisa de pelo menos 8 caracteres.',
        ];
    }
}
