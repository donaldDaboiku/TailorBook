<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class EmailAutomation extends Model
{
    public $incrementing = false;

    protected $primaryKey = 'kind';

    protected $keyType = 'string';

    protected $fillable = [
        'kind',
        'name',
        'description',
        'enabled',
        'offset_days',
    ];

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'enabled' => 'boolean',
            'offset_days' => 'integer',
        ];
    }

    public static function isEnabled(string $kind): bool
    {
        $row = static::query()->find($kind);

        return $row === null || $row->enabled;
    }

    public static function offsetDays(string $kind, int $default = 0): int
    {
        $row = static::query()->find($kind);

        return $row?->offset_days ?? $default;
    }
}
