<?php

namespace App\Models;

use App\Enums\UserRole;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Course extends Model
{
    use SoftDeletes;

    protected $fillable = ['code', 'name', 'department_id', 'duration_years', 'is_active'];

    protected $casts = [
        'duration_years' => 'integer',
        'is_active' => 'boolean',
    ];

    public function department(): BelongsTo
    {
        return $this->belongsTo(Department::class);
    }

    public function classes(): HasMany
    {
        return $this->hasMany(AcademicClass::class);
    }

    public function subjects(): HasMany
    {
        return $this->hasMany(Subject::class);
    }

    public function directors(): HasMany
    {
        return $this->hasMany(User::class, 'course_id')
            ->where('role', UserRole::DIRECTOR->value);
    }

    public function publications(): HasMany
    {
        return $this->hasMany(SchedulePublication::class);
    }
}
