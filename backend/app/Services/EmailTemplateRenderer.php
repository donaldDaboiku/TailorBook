<?php

namespace App\Services;

use App\Models\User;

class EmailTemplateRenderer
{
    /**
     * @return array<string, string>
     */
    public function variablesFor(User $user): array
    {
        $trialDays = (int) config('services.paystack.trial_days', 7);
        $planAmount = (int) config('services.paystack.plan_amount', 500000);
        $until = $user->subscribed_until;
        $trialStart = $until?->copy()->subDays($trialDays);

        $shop = $user->business?->name;
        $shopName = is_string($shop) && trim($shop) !== '' ? trim($shop) : 'Your shop';

        return [
            'customer_name' => (string) $user->name,
            'business_name' => $shopName,
            'email' => (string) $user->email,
            'trial_start_date' => $trialStart?->toDateString() ?? '',
            'trial_end_date' => $until?->toDateString() ?? '',
            'subscription_plan' => (string) config('services.paystack.plan_label', 'Monthly shop plan'),
            'subscription_amount' => '₦'.number_format($planAmount / 100, 2),
            'renewal_date' => $until?->toDateString() ?? '',
            'app_url' => $this->appUrl(),
            'support_email' => (string) config('services.support.email'),
        ];
    }

    public function render(string $text, User $user): string
    {
        $vars = $this->variablesFor($user);

        return (string) preg_replace_callback(
            '/\{\{\s*([a-z_]+)\s*\}\}/i',
            function (array $matches) use ($vars): string {
                $key = strtolower($matches[1]);

                return $vars[$key] ?? '';
            },
            $text,
        );
    }

    /**
     * @return list<string>
     */
    public function approvedVariables(): array
    {
        return [
            'customer_name',
            'business_name',
            'email',
            'trial_start_date',
            'trial_end_date',
            'subscription_plan',
            'subscription_amount',
            'renewal_date',
            'app_url',
            'support_email',
        ];
    }

    private function appUrl(): string
    {
        $callback = (string) config('services.paystack.callback_url');
        $base = preg_replace('#/\?billing=1$#', '', $callback);

        return is_string($base) && $base !== '' ? $base : $callback;
    }
}
