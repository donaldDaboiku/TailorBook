<?php

namespace Tests\Feature;

use App\Enums\SubscriptionStatus;
use App\Mail\ShopNoticeMail;
use App\Models\Business;
use App\Models\ShopReview;
use App\Models\SubscriptionPayment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class ShopNoticeTest extends TestCase
{
    use RefreshDatabase;

    public function test_trial_and_plan_notices_are_sent_once(): void
    {
        Mail::fake();

        $this->shop('ending@example.com', SubscriptionStatus::Free, now()->addDays(7)->toDateString());
        $this->shop('ended@example.com', SubscriptionStatus::Free, now()->subDay()->toDateString());
        $this->shop('renew@example.com', SubscriptionStatus::Subscribed, now()->addDays(7)->toDateString());
        $this->shop('lapsed@example.com', SubscriptionStatus::Subscribed, now()->subDay()->toDateString());
        $this->shop('free@example.com', SubscriptionStatus::Free, null);

        $this->artisan('shops:notify')->assertSuccessful();
        $this->artisan('shops:notify')->assertSuccessful();

        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('ending@example.com') && $mail->subjectLine === 'Your TailorMate trial ends soon');
        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('ended@example.com') && $mail->subjectLine === 'Your TailorMate trial has ended');
        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('ended@example.com') && $mail->subjectLine === 'Continue using TailorMate');
        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('renew@example.com') && $mail->subjectLine === 'Your TailorMate plan ends soon');
        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('lapsed@example.com') && $mail->subjectLine === 'Your TailorMate plan has ended');
        Mail::assertNotSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('free@example.com'));
        Mail::assertSentCount(5);
    }

    public function test_subscribed_shops_do_not_get_trial_conversion_mail(): void
    {
        Mail::fake();

        $this->shop('paid-now@example.com', SubscriptionStatus::Subscribed, now()->addDays(20)->toDateString());
        $this->shop('was-trial@example.com', SubscriptionStatus::Free, now()->subDay()->toDateString());

        $this->artisan('shops:notify')->assertSuccessful();

        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('was-trial@example.com'));
        Mail::assertNotSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('paid-now@example.com'));
    }

    public function test_trial_day_six_copy_matches_days_remaining(): void
    {
        Mail::fake();
        config(['services.paystack.trial_days' => 14]);

        // Day 6 of a 14-day trial ⇒ 8 days remaining (must not say “tomorrow”).
        $this->shop('day6@example.com', SubscriptionStatus::Free, now()->addDays(8)->toDateString());
        // One day left is not day 6 when the trial is 14 days.
        $this->shop('tomorrow@example.com', SubscriptionStatus::Free, now()->addDays(1)->toDateString());

        $this->artisan('shops:notify')->assertSuccessful();

        Mail::assertSent(ShopNoticeMail::class, function (ShopNoticeMail $mail) {
            return $mail->hasTo('day6@example.com')
                && $mail->subjectLine === 'Your free trial ends soon'
                && str_contains($mail->bodyText, '8 days left')
                && ! str_contains(strtolower($mail->subjectLine), 'tomorrow')
                && ! str_contains(strtolower($mail->bodyText), 'ends tomorrow');
        });
        Mail::assertNotSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('tomorrow@example.com'));
    }

    public function test_trial_day_six_says_tomorrow_only_when_one_day_remains(): void
    {
        Mail::fake();
        config(['services.paystack.trial_days' => 7]);

        $this->shop('day6-seven@example.com', SubscriptionStatus::Free, now()->addDays(1)->toDateString());

        $this->artisan('shops:notify')->assertSuccessful();

        Mail::assertSent(ShopNoticeMail::class, function (ShopNoticeMail $mail) {
            return $mail->hasTo('day6-seven@example.com')
                && $mail->subjectLine === 'Your free trial ends tomorrow'
                && str_contains($mail->bodyText, 'ends tomorrow');
        });
    }

    public function test_review_requests_go_out_on_trial_day_six_and_subscription_milestones(): void
    {
        Mail::fake();
        config(['services.paystack.trial_days' => 7]);

        $this->shop('trial-review@example.com', SubscriptionStatus::Free, now()->addDay()->toDateString());
        $threeMonths = $this->shop('quarter@example.com', SubscriptionStatus::Subscribed, now()->addDays(20)->toDateString());
        $year = $this->shop('year@example.com', SubscriptionStatus::Subscribed, now()->addDays(20)->toDateString());
        $reviewed = $this->shop('reviewed@example.com', SubscriptionStatus::Subscribed, now()->addDays(20)->toDateString());
        $early = $this->shop('early@example.com', SubscriptionStatus::Subscribed, now()->addDays(20)->toDateString());

        $this->paidPlan($threeMonths, now()->subDays(92));
        $this->paidPlan($year, now()->subDays(365));
        $this->paidPlan($reviewed, now()->subDays(90));
        $this->paidPlan($early, now()->subDays(40));
        ShopReview::query()->create([
            'business_id' => $reviewed->business->id,
            'rating' => 5,
            'body' => 'Great',
            'status' => 'pending',
            'submitted_at' => now()->subDays(3),
        ]);

        $this->artisan('shops:notify')->assertSuccessful();
        $this->artisan('shops:notify')->assertSuccessful();

        $review = fn (string $email) => fn (ShopNoticeMail $mail) => $mail->hasTo($email)
            && $mail->subjectLine === 'How is TailorMate working for you?';

        Mail::assertSent(ShopNoticeMail::class, $review('trial-review@example.com'));
        $this->assertCount(1, Mail::sent(ShopNoticeMail::class, $review('quarter@example.com')));
        Mail::assertSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $review('year@example.com')($mail)
            && str_contains($mail->bodyText, 'a year'));
        Mail::assertNotSent(ShopNoticeMail::class, $review('reviewed@example.com'));
        Mail::assertNotSent(ShopNoticeMail::class, $review('early@example.com'));
    }

    public function test_a_renewal_payment_sends_a_renewal_email(): void
    {
        Mail::fake();
        config([
            'services.paystack.secret_key' => 'sk_test_dummy',
            'services.paystack.plan_days' => 30,
        ]);

        $user = $this->shop('renewed@example.com', SubscriptionStatus::Subscribed, now()->addDays(10)->toDateString());
        $payment = SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_renew_ref',
            'amount' => 500000,
            'currency' => 'NGN',
            'status' => 'pending',
        ]);

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'success',
                    'amount' => 500000,
                    'currency' => 'NGN',
                    'reference' => $payment->reference,
                ],
            ]),
        ]);

        $body = json_encode([
            'event' => 'charge.success',
            'data' => ['reference' => $payment->reference],
        ], JSON_THROW_ON_ERROR);

        $this->call(
            'POST',
            '/api/billing/webhook',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PAYSTACK_SIGNATURE' => hash_hmac('sha512', $body, 'sk_test_dummy'),
            ],
            $body,
        )->assertOk();

        Mail::assertSent(ShopNoticeMail::class, function (ShopNoticeMail $mail) {
            return $mail->hasTo('renewed@example.com')
                && $mail->subjectLine === 'Your TailorMate plan was renewed'
                && str_contains($mail->bodyText, now()->addDays(40)->toDateString());
        });
    }

    private function paidPlan(User $user, \DateTimeInterface $paidAt): void
    {
        SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_'.$user->id,
            'amount' => 500000,
            'currency' => 'NGN',
            'purpose' => 'plan',
            'status' => 'success',
            'paid_at' => $paidAt,
        ]);
    }

    private function shop(string $email, SubscriptionStatus $status, ?string $until): User
    {
        $user = User::factory()->create([
            'email' => $email,
            'subscription_status' => $status,
            'subscribed_until' => $until,
        ]);
        Business::factory()->create([
            'user_id' => $user->id,
            'name' => 'Notice Atelier',
        ]);

        return $user;
    }
}
