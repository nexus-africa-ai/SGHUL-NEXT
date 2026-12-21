<?php

namespace App\Http\Requests\Auth;

use App\Http\Requests\ApiFormRequest;

class LoginRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'email' => ['required', 'email', 'max:120'],
            'password' => ['required', 'string', 'min:8', 'max:120'],
            'remember' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'email.required' => 'Indique o endereço de e-mail.',
            'email.email' => 'O e-mail informado é inválido.',
            'password.required' => 'Indique a palavra-passe.',
            'password.min' => 'A palavra-passe precisa de pelo menos 8 caracteres.',
        ];
    }
}
