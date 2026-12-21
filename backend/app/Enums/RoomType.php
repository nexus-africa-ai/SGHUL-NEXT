<?php

namespace App\Enums;

enum RoomType: string
{
    case SALA_AULA = 'Sala de aula';
    case LABORATORIO = 'Laboratório';
    case ANFITEATRO = 'Anfiteatro';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
