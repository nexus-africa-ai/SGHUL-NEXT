<?php

namespace App\Http\Requests\Users;

use App\Enums\UserRole;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class StoreUserRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:120', Rule::unique('users', 'email')],
            'password' => ['required', 'string', Password::min(8)],
            'role' => ['required', Rule::in(UserRole::values())],
            'is_active' => ['sometimes', 'boolean'],
            'course_id' => ['nullable', 'integer', Rule::exists('courses', 'id')],
            'department_id' => ['nullable', 'integer', Rule::exists('departments', 'id')],
            'teacher_id' => ['nullable', 'integer', Rule::exists('teachers', 'id'), Rule::unique('users', 'teacher_id')],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'O nome é obrigatório.',
            'email.unique' => 'Já existe um utilizador registado com este e-mail.',
            'password.required' => 'Defina uma palavra-passe inicial.',
            'password.min' => 'A palavra-passe precisa de pelo menos 8 caracteres.',
            'teacher_id.unique' => 'Esta ficha de docente já está associada a outro utilizador.',
        ];
    }
}
