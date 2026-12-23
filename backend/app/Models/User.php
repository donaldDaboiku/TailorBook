<?php

namespace App\Models;

use App\Enums\SubscriptionStatus;
use App\Enums\UserRole;
use Database\Factories\UserFactory;
use Illuminate\Auth\Passwords\CanResetPassword;
use Illuminate\Contracts\Auth\CanResetPassword as CanResetPasswordContract;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;

#[Fillable([
    'name',
    'email',
    'password',
    'role',
    'last_login_at',
    'suspended_at',
    'subscription_status',
    'subscribed_until',
])]
#[Hidden(['password', 'remember_token'])]
class User extends Authenticatable implements CanResetPasswordContract
{
    /** @use HasFactory<UserFactory> */
    use CanResetPassword, HasApiTokens, HasFactory, Notifiable;

    /**
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'role' => UserRole::class,
            'last_login_at' => 'datetime',
            'suspended_at' => 'datetime',
            'subscription_status' => SubscriptionStatus::class,
            'subscribed_until' => 'date',
            'is_demo_account' => 'boolean',
            'privacy_accepted_at' => 'datetime',
            'marketing_consent_at' => 'datetime',
            'marketing_unsubscribed_at' => 'datetime',
        ];
    }

    public function allowsMarketingEmail(): bool
    {
        return $this->marketing_consent_at !== null && $this->marketing_unsubscribed_at === null;
    }

    public function setMarketingConsent(bool $consent): void
    {
        $this->forceFill($consent
            ? ['marketing_consent_at' => $this->marketing_consent_at ?? now(), 'marketing_unsubscribed_at' => null]
            : ['marketing_unsubscribed_at' => now()]
        )->save();
    }

    public function business(): HasOne
    {
        return $this->hasOne(Business::class);
    }

    public function subscriptionPayments(): HasMany
    {
        return $this->hasMany(SubscriptionPayment::class);
    }

    public function isAdmin(): bool
    {
        return $this->role === UserRole::Admin;
    }

    public function isSuspended(): bool
    {
        return $this->suspended_at !== null;
    }

    public function isDemoAccount(): bool
    {
        return (bool) $this->is_demo_account;
    }

    /**
     * Effective access label for admin UI and login checks.
     */
    public function subscriptionAccessStatus(): string
    {
        if ($this->isAdmin()) {
            return 'admin';
        }

        $status = $this->subscription_status ?? SubscriptionStatus::Free;

        if ($status === SubscriptionStatus::Free) {
            if ($this->subscribed_until === null) {
                return 'free';
            }

            if ($this->subscribed_until->copy()->endOfDay()->isPast()) {
                return 'expired';
            }

            return 'trial';
        }

        if ($this->subscribed_until === null || $this->subscribed_until->copy()->endOfDay()->isPast()) {
            return 'expired';
        }

        return 'subscribed';
    }

    public function hasSubscriptionAccess(): bool
    {
        if ($this->isAdmin()) {
            return true;
        }

        return in_array($this->subscriptionAccessStatus(), ['free', 'trial', 'subscribed'], true);
    }
}
