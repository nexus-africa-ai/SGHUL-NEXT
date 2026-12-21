<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LoginAttempt extends Model
{
    protected $fillable = [
        'attempt_key',
        'attempts',
        'locked_until',
        'last_attempt_at',
    ];

    protected $casts = [
        'attempts' => 'integer',
        'locked_until' => 'datetime',
        'last_attempt_at' => 'datetime',
    ];
}
