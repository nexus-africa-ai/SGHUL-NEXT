<?php

namespace App\Models;

use App\Enums\PublicationStatus;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SchedulePublication extends Model
{
    protected $fillable = [
        'semester_id',
        'course_id',
        'status',
        'submitted_by',
        'submitted_at',
        'academically_validated_by',
        'academically_validated_at',
        'approved_by',
        'approved_at',
        'rejected_by',
        'rejected_at',
        'rejection_reason',
        'published_by',
        'published_at',
        'archived_at',
        'current_version_number',
        'quality_score',
        'notes',
    ];

    protected $casts = [
        'status' => PublicationStatus::class,
        'submitted_at' => 'datetime',
        'academically_validated_at' => 'datetime',
        'approved_at' => 'datetime',
        'rejected_at' => 'datetime',
        'published_at' => 'datetime',
        'archived_at' => 'datetime',
        'current_version_number' => 'integer',
        'quality_score' => 'float',
    ];

    public function semester(): BelongsTo
    {
        return $this->belongsTo(Semester::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    public function academicValidator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'academically_validated_by');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function rejector(): BelongsTo
    {
        return $this->belongsTo(User::class, 'rejected_by');
    }

    public function publisher(): BelongsTo
    {
        return $this->belongsTo(User::class, 'published_by');
    }
}