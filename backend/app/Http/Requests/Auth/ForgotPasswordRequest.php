<?php

namespace App\Http\Requests\Auth;

use App\Http\Requests\ApiFormRequest;

class ForgotPasswordRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'email' => ['required', 'email', 'max:120'],
        ];
    }

    public function messages(): array
    {
        return [
            'email.required' => 'Indique o endereço de e-mail.',
            'email.email' => 'O e-mail informado é inválido.',
        ];
    }
}
