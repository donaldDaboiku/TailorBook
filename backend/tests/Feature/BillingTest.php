<?php

namespace Tests\Feature;

use App\Enums\SubscriptionStatus;
use App\Mail\ShopNoticeMail;
use App\Models\Business;
use App\Models\SubscriptionPayment;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Mail;
use Illuminate\Testing\TestResponse;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class BillingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.paystack.secret_key' => 'sk_test_dummy',
            'services.paystack.plan_amount' => 500000,
            'services.paystack.plan_days' => 30,
            'services.paystack.plan_label' => 'Monthly shop plan',
            'services.paystack.callback_url' => 'http://localhost:5173/?billing=1',
        ]);
    }

    public function test_tailor_can_start_checkout_and_verify_payment(): void
    {
        $user = User::factory()->create([
            'email' => 'ada@example.com',
            'subscription_status' => SubscriptionStatus::Free,
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        Http::fake([
            'api.paystack.co/transaction/initialize' => Http::response([
                'status' => true,
                'message' => 'Authorization URL created',
                'data' => [
                    'authorization_url' => 'https://checkout.paystack.com/test',
                    'access_code' => 'access',
                    'reference' => 'ignored',
                ],
            ]),
        ]);

        Sanctum::actingAs($user);

        $checkout = $this->postJson('/api/billing/checkout')
            ->assertOk()
            ->assertJsonPath('data.authorization_url', 'https://checkout.paystack.com/test');

        $reference = $checkout->json('data.reference');
        $this->assertNotEmpty($reference);
        $this->assertDatabaseHas('subscription_payments', [
            'reference' => $reference,
            'user_id' => $user->id,
            'status' => 'pending',
            'amount' => 500000,
        ]);

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'message' => 'Verification successful',
                'data' => [
                    'status' => 'success',
                    'amount' => 500000,
                    'currency' => 'NGN',
                    'reference' => $reference,
                ],
            ]),
        ]);

        $this->postJson('/api/billing/verify', ['reference' => $reference])
            ->assertOk()
            ->assertJsonPath('data.subscription_status', 'subscribed')
            ->assertJsonPath('data.subscription_access', 'subscribed');

        $fresh = $user->fresh();
        $this->assertSame(SubscriptionStatus::Subscribed, $fresh->subscription_status);
        $this->assertNotNull($fresh->subscribed_until);
        $this->assertTrue($fresh->subscribed_until->greaterThanOrEqualTo(now()->toDateString()));

        $this->assertDatabaseHas('subscription_payments', [
            'reference' => $reference,
            'status' => 'success',
        ]);
    }

    public function test_yearly_plan_charges_ten_months_and_adds_a_year(): void
    {
        config([
            'services.paystack.yearly_amount' => 5000000,
            'services.paystack.yearly_days' => 365,
        ]);
        $user = User::factory()->create(['subscription_status' => SubscriptionStatus::Free]);
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->getJson('/api/billing/plan')
            ->assertOk()
            ->assertJsonPath('data.yearly.amount', 5000000)
            ->assertJsonPath('data.yearly.saving_label', '₦10,000.00');

        Http::fake([
            'api.paystack.co/transaction/initialize' => Http::response([
                'status' => true,
                'data' => ['authorization_url' => 'https://checkout.paystack.com/test'],
            ]),
        ]);

        $reference = $this->postJson('/api/billing/checkout', ['period' => 'yearly'])
            ->assertOk()
            ->json('data.reference');

        $this->assertDatabaseHas('subscription_payments', [
            'reference' => $reference,
            'amount' => 5000000,
            'plan_days' => 365,
        ]);

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'success',
                    'amount' => 5000000,
                    'currency' => 'NGN',
                    'reference' => $reference,
                ],
            ]),
        ]);

        $this->postJson('/api/billing/verify', ['reference' => $reference])->assertOk();

        $this->assertSame(
            now()->addDays(365)->toDateString(),
            $user->fresh()->subscribed_until->toDateString(),
        );

        $this->postJson('/api/billing/checkout', ['period' => 'weekly'])->assertUnprocessable();
    }

    public function test_expired_shop_can_login_and_only_use_billing_routes(): void
    {
        $user = User::factory()->create([
            'email' => 'ada@example.com',
            'password' => 'password',
            'subscription_status' => SubscriptionStatus::Subscribed,
            'subscribed_until' => '2020-01-01',
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $login = $this->postJson('/api/auth/login', [
            'email' => 'ada@example.com',
            'password' => 'password',
        ])->assertOk();

        $this->assertSame('expired', $login->json('user.subscription_access'));

        Sanctum::actingAs($user);

        $this->getJson('/api/customers')->assertForbidden();
        $this->getJson('/api/billing/plan')
            ->assertOk()
            ->assertJsonPath('data.enabled', true)
            ->assertJsonPath('data.amount', 500000);
    }

    public function test_webhook_activates_subscription_with_valid_signature(): void
    {
        Mail::fake();

        $user = User::factory()->create([
            'subscription_status' => SubscriptionStatus::Free,
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $payment = SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_webhook_ref',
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
            'data' => [
                'reference' => $payment->reference,
            ],
        ], JSON_THROW_ON_ERROR);

        $signature = hash_hmac('sha512', $body, 'sk_test_dummy');

        $this->call(
            'POST',
            '/api/billing/webhook',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PAYSTACK_SIGNATURE' => $signature,
            ],
            $body,
        )->assertOk();

        $this->assertSame('success', $payment->fresh()->status);
        $this->assertSame(SubscriptionStatus::Subscribed, $user->fresh()->subscription_status);

        Mail::assertSent(ShopNoticeMail::class, function (ShopNoticeMail $mail) use ($user) {
            return $mail->hasTo($user->email)
                && $mail->subjectLine === 'Welcome. Your TailorMate plan is active';
        });
    }

    public function test_webhook_marks_failed_payments(): void
    {
        $user = User::factory()->create([
            'subscription_status' => SubscriptionStatus::Free,
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $payment = SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_fail_ref',
            'amount' => 500000,
            'currency' => 'NGN',
            'status' => 'pending',
        ]);

        $body = json_encode([
            'event' => 'charge.failed',
            'data' => [
                'reference' => $payment->reference,
                'gateway_response' => 'Insufficient funds',
                'channel' => 'card',
            ],
        ], JSON_THROW_ON_ERROR);

        $signature = hash_hmac('sha512', $body, 'sk_test_dummy');

        $this->call(
            'POST',
            '/api/billing/webhook',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PAYSTACK_SIGNATURE' => $signature,
            ],
            $body,
        )->assertOk();

        $fresh = $payment->fresh();
        $this->assertSame('failed', $fresh->status);
        $this->assertSame('Insufficient funds', $fresh->failure_message);
        $this->assertSame(SubscriptionStatus::Free, $user->fresh()->subscription_status);
    }

    public function test_webhook_refund_revokes_paid_days(): void
    {
        $user = User::factory()->create([
            'subscription_status' => SubscriptionStatus::Subscribed,
            'subscribed_until' => now()->addDays(20)->toDateString(),
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $payment = SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_refund_ref',
            'amount' => 500000,
            'currency' => 'NGN',
            'status' => 'success',
            'paid_at' => now(),
        ]);

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'reversed',
                    'amount' => 500000,
                    'currency' => 'NGN',
                    'reference' => $payment->reference,
                ],
            ]),
        ]);

        $body = json_encode([
            'event' => 'refund.processed',
            'data' => [
                'transaction_reference' => $payment->reference,
            ],
        ], JSON_THROW_ON_ERROR);

        $signature = hash_hmac('sha512', $body, 'sk_test_dummy');

        $this->call(
            'POST',
            '/api/billing/webhook',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PAYSTACK_SIGNATURE' => $signature,
            ],
            $body,
        )->assertOk();

        $this->assertSame('refunded', $payment->fresh()->status);
        $this->assertSame(SubscriptionStatus::Free, $user->fresh()->subscription_status);
        $this->assertNull($user->fresh()->subscribed_until);
    }

    public function test_admin_can_list_payments(): void
    {
        $admin = User::factory()->admin()->create();
        $tailor = User::factory()->create(['name' => 'Ada']);
        Business::factory()->create([
            'user_id' => $tailor->id,
            'name' => 'Ada Atelier',
        ]);

        SubscriptionPayment::query()->create([
            'user_id' => $tailor->id,
            'reference' => 'tm_admin_list',
            'amount' => 500000,
            'currency' => 'NGN',
            'status' => 'failed',
            'failure_message' => 'Declined',
        ]);

        Sanctum::actingAs($admin);

        $this->getJson('/api/admin/payments')
            ->assertOk()
            ->assertJsonPath('data.0.reference', 'tm_admin_list')
            ->assertJsonPath('data.0.status', 'failed')
            ->assertJsonPath('data.0.shop_name', 'Ada Atelier');

        $this->getJson('/api/admin/shops')
            ->assertOk()
            ->assertJsonPath('data.0.latest_payment_status', 'failed')
            ->assertJsonPath('data.0.payments.0.reference', 'tm_admin_list');
    }

    public function test_forged_or_mismatched_paystack_events_do_not_activate_a_shop(): void
    {
        $user = User::factory()->create([
            'subscription_status' => SubscriptionStatus::Free,
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $payment = SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_fraud_ref',
            'amount' => 500000,
            'currency' => 'NGN',
            'status' => 'pending',
        ]);

        $this->postWebhook('charge.success', ['reference' => $payment->reference], 'not-a-signature')
            ->assertStatus(400);
        $this->assertSame(SubscriptionStatus::Free, $user->fresh()->subscription_status);

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'success',
                    'amount' => '500000abc',
                    'currency' => 'NGN',
                    'reference' => $payment->reference,
                ],
            ]),
        ]);
        $this->signedWebhook('charge.success', ['reference' => $payment->reference])->assertStatus(400);
        $this->assertSame('failed', $payment->fresh()->status);
        $this->assertSame(SubscriptionStatus::Free, $user->fresh()->subscription_status);

        $payment->forceFill(['status' => 'pending', 'failure_message' => null])->save();

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'success',
                    'amount' => 100,
                    'currency' => 'NGN',
                    'reference' => $payment->reference,
                ],
            ]),
        ]);
        $this->signedWebhook('charge.success', ['reference' => $payment->reference])->assertStatus(400);
        $this->assertSame(SubscriptionStatus::Free, $user->fresh()->subscription_status);

        $payment->forceFill(['status' => 'pending'])->save();

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'success',
                    'amount' => 500000,
                    'currency' => 'USD',
                    'reference' => $payment->reference,
                ],
            ]),
        ]);
        $this->signedWebhook('charge.success', ['reference' => $payment->reference])->assertStatus(400);

        $payment->forceFill(['status' => 'pending'])->save();

        Http::fake([
            'api.paystack.co/transaction/verify/*' => Http::response([
                'status' => true,
                'data' => [
                    'status' => 'success',
                    'amount' => 500000,
                    'currency' => 'NGN',
                    'reference' => 'someone_elses_charge',
                ],
            ]),
        ]);
        $this->signedWebhook('charge.success', ['reference' => $payment->reference])->assertStatus(400);
        $this->assertSame('failed', $payment->fresh()->status);
        $this->assertSame(SubscriptionStatus::Free, $user->fresh()->subscription_status);
    }

    public function test_a_shop_cannot_verify_another_shops_payment(): void
    {
        $owner = User::factory()->create();
        Business::factory()->create(['user_id' => $owner->id]);
        $other = User::factory()->create();
        Business::factory()->create(['user_id' => $other->id]);

        $payment = SubscriptionPayment::query()->create([
            'user_id' => $owner->id,
            'reference' => 'tm_owner_ref',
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

        Sanctum::actingAs($other);

        $this->postJson('/api/billing/verify', ['reference' => $payment->reference])
            ->assertStatus(422);

        $this->assertSame('pending', $payment->fresh()->status);
        $this->assertSame(SubscriptionStatus::Free, $owner->fresh()->subscription_status);
    }

    public function test_a_signed_refund_event_is_ignored_unless_paystack_confirms_it(): void
    {
        $user = User::factory()->create([
            'subscription_status' => SubscriptionStatus::Subscribed,
            'subscribed_until' => now()->addDays(20)->toDateString(),
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $payment = SubscriptionPayment::query()->create([
            'user_id' => $user->id,
            'reference' => 'tm_fake_refund',
            'amount' => 500000,
            'currency' => 'NGN',
            'status' => 'success',
            'paid_at' => now(),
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

        $this->signedWebhook('refund.processed', [
            'transaction_reference' => $payment->reference,
        ])->assertOk();

        $this->assertSame('success', $payment->fresh()->status);
        $this->assertSame(SubscriptionStatus::Subscribed, $user->fresh()->subscription_status);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function signedWebhook(string $event, array $data): TestResponse
    {
        $body = json_encode(['event' => $event, 'data' => $data], JSON_THROW_ON_ERROR);

        return $this->postWebhook($event, $data, hash_hmac('sha512', $body, 'sk_test_dummy'), $body);
    }

    /**
     * @param  array<string, mixed>  $data
     */
    private function postWebhook(string $event, array $data, string $signature, ?string $body = null): TestResponse
    {
        $body ??= json_encode(['event' => $event, 'data' => $data], JSON_THROW_ON_ERROR);

        return $this->call(
            'POST',
            '/api/billing/webhook',
            [],
            [],
            [],
            [
                'CONTENT_TYPE' => 'application/json',
                'HTTP_X_PAYSTACK_SIGNATURE' => $signature,
            ],
            $body,
        );
    }
}
