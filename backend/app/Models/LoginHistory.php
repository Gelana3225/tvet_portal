<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class LoginHistory extends Model
{
    public $timestamps = false;

    protected $fillable = [
        'user_id',
        'email',
        'status',
        'failure_reason',
        'ip_address',
        'user_agent',
        'device_name',
        'browser',
        'platform',
        'token_id',
        'session_id',
        'remember_me',
        'logged_in_at',
        'logged_out_at',
    ];

    protected $casts = [
        'remember_me' => 'boolean',
        'logged_in_at' => 'datetime',
        'logged_out_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }
}
