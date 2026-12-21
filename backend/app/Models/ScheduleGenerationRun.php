<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScheduleGenerationRun extends Model
{
    protected $fillable = [
        'semester_id',
        'course_id',
        'user_id',
        'regime',
        'mode',
        'preview_only',
        'status',
        'total_lessons',
        'placed_lessons',
        'unplaced_lessons',
        'quality_score',
        'quality_metrics',
        'diagnostics',
        'proposed_schedules',
        'error_message',
        'applied_at',
        'started_at',
        'finished_at',
    ];

    protected $casts = [
        'preview_only' => 'boolean',
        'total_lessons' => 'integer',
        'placed_lessons' => 'integer',
        'unplaced_lessons' => 'integer',
        'quality_score' => 'float',
        'quality_metrics' => 'array',
        'diagnostics' => 'array',
        'proposed_schedules' => 'array',
        'applied_at' => 'datetime',
        'started_at' => 'datetime',
        'finished_at' => 'datetime',
    ];

    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
