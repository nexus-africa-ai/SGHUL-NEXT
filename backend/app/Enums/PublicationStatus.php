<?php

namespace App\Enums;

enum PublicationStatus: string
{
    case DRAFT = 'draft';
    case IN_VALIDATION = 'in_validation';
    case ACADEMICALLY_VALIDATED = 'academically_validated';
    case APPROVED = 'approved';
    case PUBLISHED = 'published';
    case ARCHIVED = 'archived';

    public function label(): string
    {
        return match ($this) {
            self::DRAFT => 'Rascunho',
            self::IN_VALIDATION => 'Aguardando validação académica',
            self::ACADEMICALLY_VALIDATED => 'Validado academicamente',
            self::APPROVED => 'Aprovado institucionalmente',
            self::PUBLISHED => 'Publicado oficialmente',
            self::ARCHIVED => 'Arquivado',
        };
    }

    public static function values(): array
    {
        return array_column(self::cases(), 'value');
    }
}