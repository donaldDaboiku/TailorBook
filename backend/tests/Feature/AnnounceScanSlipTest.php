<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Mail\ShopNoticeMail;
use App\Models\Business;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Tests\TestCase;

class AnnounceScanSlipTest extends TestCase
{
    use RefreshDatabase;

    public function test_announce_scan_emails_active_shops_once_and_skips_demo_and_suspended(): void
    {
        Mail::fake();

        $active = User::factory()->create([
            'role' => UserRole::Tailor,
            'email' => 'active@example.com',
            'is_demo_account' => false,
            'suspended_at' => null,
        ]);
        Business::factory()->create(['user_id' => $active->id, 'name' => 'Active Shop']);

        $demo = User::factory()->create([
            'role' => UserRole::Tailor,
            'email' => 'demo@example.com',
            'is_demo_account' => true,
        ]);
        Business::factory()->create(['user_id' => $demo->id]);

        $suspended = User::factory()->create([
            'role' => UserRole::Tailor,
            'email' => 'suspended@example.com',
            'is_demo_account' => false,
            'suspended_at' => now(),
        ]);
        Business::factory()->create(['user_id' => $suspended->id]);

        $this->artisan('shops:announce-scan')->assertSuccessful();
        $this->artisan('shops:announce-scan')->assertSuccessful();

        Mail::assertSent(ShopNoticeMail::class, 1);
        Mail::assertSent(ShopNoticeMail::class, function (ShopNoticeMail $mail) {
            return $mail->hasTo('active@example.com')
                && str_contains($mail->subjectLine, 'Smart capture')
                && str_contains($mail->bodyText, 'Tap Smart capture')
                && str_contains($mail->bodyText, 'Confirm and save')
                && str_contains($mail->bodyText, 'AI service');
        });
    }

    public function test_dry_run_does_not_send_mail(): void
    {
        Mail::fake();

        $user = User::factory()->create([
            'role' => UserRole::Tailor,
            'is_demo_account' => false,
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $this->artisan('shops:announce-scan', ['--dry-run' => true])->assertSuccessful();

        Mail::assertNothingSent();
    }
}
