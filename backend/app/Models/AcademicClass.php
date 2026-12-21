<?php

namespace App\Models;

use App\Enums\Regime;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class AcademicClass extends Model
{
    use SoftDeletes;

    protected $table = 'classes';

    protected $fillable = ['code', 'course_id', 'year', 'regime', 'student_count'];

    protected $casts = [
        'year' => 'integer',
        'student_count' => 'integer',
        'regime' => Regime::class,
    ];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function assignments(): HasMany
    {
        return $this->hasMany(Assignment::class);
    }

    public function schedules(): HasMany
    {
        return $this->hasMany(Schedule::class);
    }
}
