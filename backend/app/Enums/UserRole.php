<?php

namespace App\Enums;

enum UserRole: string
{
    case ADMIN = 'admin';
    case DIRECTOR = 'director';
    case CHEFE = 'chefe';
    case DOCENTE = 'docente';
    case SECRETARIA = 'secretaria';
    case DIRECCAO = 'direccao';

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}
