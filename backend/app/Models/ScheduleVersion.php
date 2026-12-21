<?php

namespace App\Models;

use App\Enums\PublicationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ScheduleVersion extends Model
{
    protected $fillable = [
        'semester_id',
        'course_id',
        'version_number',
        'status',
        'action_type',
        'snapshot_payload',
        'quality_metrics',
        'change_summary',
        'created_by',
    ];

    protected $casts = [
        'version_number' => 'integer',
        'status' => PublicationStatus::class,
        'snapshot_payload' => 'array',
        'quality_metrics' => 'array',
    ];

    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
