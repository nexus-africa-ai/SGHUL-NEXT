<?php

namespace App\Models;

use App\Enums\Regime;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Period extends Model
{
    protected $fillable = ['day_of_week', 'start_time', 'end_time', 'regime'];

    protected $casts = [
        'day_of_week' => 'integer',
        'regime' => Regime::class,
    ];

    public function schedules(): HasMany
    {
        return $this->hasMany(Schedule::class);
    }
}
