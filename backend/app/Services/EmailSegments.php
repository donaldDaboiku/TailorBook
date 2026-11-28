<?php

namespace App\Services;

use App\Enums\SubscriptionStatus;
use App\Enums\UserRole;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;

class EmailSegments
{
    /**
     * @return array<string, array{label: string, description: string}>
     */
    public function catalogue(): array
    {
        return [
            'all_active' => [
                'label' => 'All active shops',
                'description' => 'Tailors who are not suspended and not the demo account.',
            ],
            'new_registered' => [
                'label' => 'Newly registered',
                'description' => 'Shops created in the last 7 days.',
            ],
            'trial_active' => [
                'label' => 'Active trial',
                'description' => 'Free trial still open.',
            ],
            'trial_ending' => [
                'label' => 'Trial ending soon',
                'description' => 'Trial ends within 3 days.',
            ],
            'trial_expired' => [
                'label' => 'Trial expired',
                'description' => 'Free trial ended; not subscribed.',
            ],
            'subscribers' => [
                'label' => 'Active subscribers',
                'description' => 'Paid plan currently open.',
            ],
            'renewal_due' => [
                'label' => 'Renewal due',
                'description' => 'Paid plan ends within 7 days.',
            ],
            'never_paid' => [
                'label' => 'Never subscribed',
                'description' => 'No successful subscription payment on record.',
            ],
            'inactive' => [
                'label' => 'Inactive shops',
                'description' => 'No login for 14 days or more.',
            ],
            'marketing_consent' => [
                'label' => 'Marketing consent',
                'description' => 'Shops that opted in and have not unsubscribed.',
            ],
        ];
    }

    public function count(string $segment): int
    {
        return $this->query($segment)->count();
    }

    /**
     * @return Collection<int, User>
     */
    public function users(string $segment): Collection
    {
        return $this->query($segment)->with('business')->orderBy('id')->get();
    }

    public function query(string $segment): Builder
    {
        $today = now()->toDateString();
        $soon3 = now()->addDays(3)->toDateString();
        $soon7 = now()->addDays(7)->toDateString();
        $inactiveSince = now()->subDays(14);

        $base = User::query()
            ->where('role', UserRole::Tailor)
            ->whereNull('suspended_at')
            ->where(function (Builder $query): void {
                $query->where('is_demo_account', false)->orWhereNull('is_demo_account');
            });

        return match ($segment) {
            'all_active' => $base,
            'new_registered' => $base->where('created_at', '>=', now()->subDays(7)),
            'trial_active' => $base
                ->where('subscription_status', SubscriptionStatus::Free)
                ->whereNotNull('subscribed_until')
                ->whereDate('subscribed_until', '>=', $today),
            'trial_ending' => $base
                ->where('subscription_status', SubscriptionStatus::Free)
                ->whereNotNull('subscribed_until')
                ->whereDate('subscribed_until', '>=', $today)
                ->whereDate('subscribed_until', '<=', $soon3),
            'trial_expired' => $base
                ->where('subscription_status', SubscriptionStatus::Free)
                ->whereNotNull('subscribed_until')
                ->whereDate('subscribed_until', '<', $today),
            'subscribers' => $base
                ->where('subscription_status', SubscriptionStatus::Subscribed)
                ->whereNotNull('subscribed_until')
                ->whereDate('subscribed_until', '>=', $today),
            'renewal_due' => $base
                ->where('subscription_status', SubscriptionStatus::Subscribed)
                ->whereNotNull('subscribed_until')
                ->whereDate('subscribed_until', '>=', $today)
                ->whereDate('subscribed_until', '<=', $soon7),
            'never_paid' => $base->whereDoesntHave('subscriptionPayments', function (Builder $query): void {
                $query->where('status', 'success');
            }),
            'inactive' => $base
                ->whereNotNull('last_login_at')
                ->where('last_login_at', '<=', $inactiveSince),
            'marketing_consent' => $base
                ->whereNotNull('marketing_consent_at')
                ->whereNull('marketing_unsubscribed_at'),
            default => $base->whereRaw('1 = 0'),
        };
    }
}
