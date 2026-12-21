<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class InstitutionSetting extends Model
{
    protected $fillable = [
        'institution_name',
        'system_name',
        'slogan',
        'academic_year_default',
        'lesson_duration_minutes',
        'min_break_minutes',
        'public_teacher_search_enabled',
    ];

    protected $casts = [
        'lesson_duration_minutes' => 'integer',
        'min_break_minutes' => 'integer',
        'public_teacher_search_enabled' => 'boolean',
    ];
}
