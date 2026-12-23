<?php

namespace App\Services;

use App\Models\EmailAutomation;
use App\Models\EmailTemplate;
use Illuminate\Support\Facades\DB;

class EmailCentreBootstrap
{
    public function seedDefaults(): void
    {
        // Name/description follow the code; enabled/offset_days belong to the admin once created.
        foreach ($this->automations() as $row) {
            $automation = EmailAutomation::query()->firstOrNew(['kind' => $row['kind']]);
            $automation->fill(['name' => $row['name'], 'description' => $row['description']]);

            if (! $automation->exists) {
                $automation->fill(['enabled' => $row['enabled'], 'offset_days' => $row['offset_days']]);
            }

            $automation->save();
        }

        // Every template field is admin-editable, so defaults are create-only.
        foreach ($this->templates() as $row) {
            EmailTemplate::query()->firstOrCreate(
                ['slug' => $row['slug']],
                [
                    'name' => $row['name'],
                    'subject' => $row['subject'],
                    'body_text' => $row['body_text'],
                    'is_active' => true,
                ],
            );
        }
    }

    /**
     * @return list<array{kind: string, name: string, description: string, enabled: bool, offset_days: int}>
     */
    private function automations(): array
    {
        return [
            [
                'kind' => 'welcome_trial',
                'name' => 'Welcome / trial start',
                'description' => 'Sent immediately after registration.',
                'enabled' => true,
                'offset_days' => 0,
            ],
            [
                'kind' => 'trial_day3',
                'name' => 'Trial day 3 features',
                'description' => 'Feature introduction mid-trial.',
                'enabled' => true,
                'offset_days' => 3,
            ],
            [
                'kind' => 'trial_day4',
                'name' => 'Trial day 4 progress',
                'description' => 'Progress reminder during trial.',
                'enabled' => true,
                'offset_days' => 4,
            ],
            [
                'kind' => 'trial_day6',
                'name' => 'Trial day 6 reminder',
                'description' => 'Sent on day 6 of the trial. Says “tomorrow” only when one day remains.',
                'enabled' => true,
                'offset_days' => 6,
            ],
            [
                'kind' => 'trial_ending',
                'name' => 'Trial ending (legacy +7)',
                'description' => 'Existing notice when trial end date is 7 days away.',
                'enabled' => true,
                'offset_days' => 0,
            ],
            [
                'kind' => 'trial_ended',
                'name' => 'Trial expired',
                'description' => 'Sent after the free trial ends.',
                'enabled' => true,
                'offset_days' => 0,
            ],
            [
                'kind' => 'trial_convert_1',
                'name' => 'Conversion day +1',
                'description' => 'One day after trial expiry.',
                'enabled' => true,
                'offset_days' => 1,
            ],
            [
                'kind' => 'trial_convert_3',
                'name' => 'Conversion day +3',
                'description' => 'Three days after trial expiry.',
                'enabled' => true,
                'offset_days' => 3,
            ],
            [
                'kind' => 'welcome_subscriber',
                'name' => 'Subscription activated',
                'description' => 'Sent when a shop first subscribes.',
                'enabled' => true,
                'offset_days' => 0,
            ],
            [
                'kind' => 'renewal_confirmed',
                'name' => 'Payment / renewal confirmed',
                'description' => 'Sent after a successful renewal payment.',
                'enabled' => true,
                'offset_days' => 0,
            ],
            [
                'kind' => 'renewal_due',
                'name' => 'Renewal due (+7 days)',
                'description' => 'Existing notice seven days before plan ends.',
                'enabled' => true,
                'offset_days' => 7,
            ],
            [
                'kind' => 'renewal_due_3',
                'name' => 'Renewal due (+3 days)',
                'description' => 'Reminder three days before plan ends.',
                'enabled' => true,
                'offset_days' => 3,
            ],
            [
                'kind' => 'renewal_ended',
                'name' => 'Subscription expired',
                'description' => 'Sent after a paid plan ends.',
                'enabled' => true,
                'offset_days' => 0,
            ],
            [
                'kind' => 'reengagement',
                'name' => 'Re-engagement',
                'description' => 'After 14 days without a login.',
                'enabled' => true,
                'offset_days' => 14,
            ],
            [
                'kind' => 'review_trial',
                'name' => 'Review request (trial day 6)',
                'description' => 'Asks the shop to review TailorMate on day 6 of the trial.',
                'enabled' => true,
                'offset_days' => 6,
            ],
            [
                'kind' => 'review_3_months',
                'name' => 'Review request (3 months subscribed)',
                'description' => 'Days after the first paid plan payment.',
                'enabled' => true,
                'offset_days' => 90,
            ],
            [
                'kind' => 'review_1_year',
                'name' => 'Review request (1 year subscribed)',
                'description' => 'Days after the first paid plan payment.',
                'enabled' => true,
                'offset_days' => 365,
            ],
        ];
    }

    /**
     * @return list<array{slug: string, name: string, subject: string, body_text: string}>
     */
    private function templates(): array
    {
        $app = '{{app_url}}';
        $support = '{{support_email}}';

        return [
            [
                'slug' => 'welcome',
                'name' => 'Welcome to TailorMate',
                'subject' => "You're in! Welcome to TailorMate",
                'body_text' => "Hi {{customer_name}},\n\nWelcome to TailorMate for {{business_name}}.\n\nOpen the app: {$app}\nSupport: {$support}",
            ],
            [
                'slug' => 'account_ready',
                'name' => 'Your TailorMate account is ready',
                'subject' => 'Your TailorMate account is ready',
                'body_text' => "Hi {{customer_name}},\n\n{{business_name}} is ready on TailorMate.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'trial_started',
                'name' => 'Your free trial has started',
                'subject' => 'Your TailorMate free trial has started',
                'body_text' => "Hi {{customer_name}},\n\nYour free trial for {{business_name}} runs until {{trial_end_date}}.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'trial_features',
                'name' => 'Discover what TailorMate can do',
                'subject' => 'Discover what TailorMate can do for {{business_name}}',
                'body_text' => "Hi {{customer_name}},\n\nHave you tried saving a client, a job, and a WhatsApp ready message yet?\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'trial_halfway',
                'name' => 'Your free trial is halfway through',
                'subject' => 'Your free trial is halfway through',
                'body_text' => "Hi {{customer_name}},\n\nYour trial for {{business_name}} ends on {{trial_end_date}}. Keep using customers, jobs, and expenses while it is open.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'trial_tomorrow',
                'name' => 'Your free trial ends soon (day 6)',
                'subject' => 'Your free trial ends soon',
                'body_text' => "Hi {{customer_name}},\n\nThe free trial for {{business_name}} ends on {{trial_end_date}}. Subscribe in the app to keep the shop open.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'trial_ended',
                'name' => 'Your TailorMate trial has ended',
                'subject' => 'Your TailorMate trial has ended',
                'body_text' => "Hi {{customer_name}},\n\nThe free trial for {{business_name}} ended on {{trial_end_date}}. Subscribe to open customers, jobs, and expenses again.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'continue_using',
                'name' => 'Continue using TailorMate',
                'subject' => 'Continue using TailorMate',
                'body_text' => "Hi {{customer_name}},\n\n{{business_name}} can stay open with {{subscription_plan}} ({{subscription_amount}}).\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'subscription_active',
                'name' => 'Your TailorMate subscription is active',
                'subject' => 'Your TailorMate subscription is active',
                'body_text' => "Hi {{customer_name}},\n\n{{business_name}} is on {{subscription_plan}} until {{renewal_date}}.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'payment_success',
                'name' => 'Your payment was successful',
                'subject' => 'Your TailorMate payment was successful',
                'body_text' => "Hi {{customer_name}},\n\nPayment for {{business_name}} was successful. Plan active until {{renewal_date}}.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'renewal_approaching',
                'name' => 'Your subscription renewal is approaching',
                'subject' => 'Your TailorMate plan ends soon',
                'body_text' => "Hi {{customer_name}},\n\nThe paid plan for {{business_name}} ends on {{renewal_date}}. Renew in the app before that day.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'payment_failed',
                'name' => 'Your payment could not be confirmed',
                'subject' => 'Your TailorMate payment could not be confirmed',
                'body_text' => "Hi {{customer_name}},\n\nWe could not confirm a payment for {{business_name}}. Try again in the app or write to {$support}.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'subscription_expired',
                'name' => 'Your subscription has expired',
                'subject' => 'Your TailorMate plan has ended',
                'body_text' => "Hi {{customer_name}},\n\nThe paid plan for {{business_name}} ended on {{renewal_date}}. Renew in the app to open the shop again.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'subscription_cancelled',
                'name' => 'Your subscription has been cancelled',
                'subject' => 'Your TailorMate subscription was cancelled',
                'body_text' => "Hi {{customer_name}},\n\nThe subscription for {{business_name}} was cancelled. You can subscribe again anytime.\n\nOpen the app: {$app}",
            ],
            [
                'slug' => 'reengagement',
                'name' => 'We miss you at TailorMate',
                'subject' => 'We miss you at TailorMate',
                'body_text' => "Hi {{customer_name}},\n\n{{business_name}} has been quiet on TailorMate. Open the app to check jobs and balances.\n\nOpen the app: {$app}",
            ],
        ];
    }

    public function seedViaQuery(): void
    {
        $now = now();

        foreach ($this->automations() as $row) {
            DB::table('email_automations')->updateOrInsert(
                ['kind' => $row['kind']],
                [
                    'name' => $row['name'],
                    'description' => $row['description'],
                    'enabled' => $row['enabled'] ? 1 : 0,
                    'offset_days' => $row['offset_days'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            );
        }

        foreach ($this->templates() as $row) {
            DB::table('email_templates')->updateOrInsert(
                ['slug' => $row['slug']],
                [
                    'name' => $row['name'],
                    'subject' => $row['subject'],
                    'body_text' => $row['body_text'],
                    'is_active' => 1,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            );
        }
    }
}
