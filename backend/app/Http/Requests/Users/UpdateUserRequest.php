<?php

namespace App\Http\Requests\Users;

use App\Enums\UserRole;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class UpdateUserRequest extends ApiFormRequest
{
    public function rules(): array
    {
        $userId = $this->route('user')?->id ?? $this->route('user');

        return [
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:120', Rule::unique('users', 'email')->ignore($userId)],
            'password' => ['nullable', 'string', Password::min(8)],
            'role' => ['required', Rule::in(UserRole::values())],
            'is_active' => ['sometimes', 'boolean'],
            'course_id' => ['nullable', 'integer', Rule::exists('courses', 'id')],
            'department_id' => ['nullable', 'integer', Rule::exists('departments', 'id')],
            'teacher_id' => ['nullable', 'integer', Rule::exists('teachers', 'id'), Rule::unique('users', 'teacher_id')->ignore($userId)],
        ];
    }

    public function messages(): array
    {
        return [
            'name.required' => 'O nome é obrigatório.',
            'email.unique' => 'Já existe outro utilizador com este e-mail.',
            'password.min' => 'A palavra-passe precisa de pelo menos 8 caracteres.',
            'teacher_id.unique' => 'Esta ficha de docente já está associada a outro utilizador.',
        ];
    }
}
