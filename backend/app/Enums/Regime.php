<?php

namespace App\Enums;

enum Regime: string
{
    case LABORAL = 'laboral';
    case POS_LABORAL = 'pos-laboral';

    public function label(): string
    {
        return match ($this) {
            self::LABORAL => 'Laboral',
            self::POS_LABORAL => 'Pós-laboral',
        };
    }

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}