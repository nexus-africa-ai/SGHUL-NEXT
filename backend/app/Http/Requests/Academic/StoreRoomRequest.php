<?php

namespace App\Http\Requests\Academic;

use App\Enums\RoomType;
use App\Http\Requests\ApiFormRequest;
use Illuminate\Validation\Rule;

class StoreRoomRequest extends ApiFormRequest
{
    public function rules(): array
    {
        return [
            'code' => ['required', 'string', 'max:20', Rule::unique('rooms', 'code')],
            'name' => ['nullable', 'string', 'max:120'],
            'capacity' => ['required', 'integer', 'min:1', 'max:2000'],
            'location' => ['nullable', 'string', 'max:120'],
            'type' => ['required', Rule::in(RoomType::values())],
            'is_available' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'code.required' => 'O código da sala é obrigatório.',
            'code.unique' => 'Já existe uma sala com este código.',
            'capacity.required' => 'A lotação da sala é obrigatória.',
            'capacity.min' => 'A capacidade da sala deve ser de pelo menos 1 lugar.',
            'capacity.max' => 'A capacidade máxima permitida é de 2000 lugares.',
            'type.in' => 'Seleccione um tipo de sala válido.',
        ];
    }
}
