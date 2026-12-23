<?php

namespace Tests\Feature;

use App\Enums\UserRole;
use App\Mail\ShopNoticeMail;
use App\Models\Business;
use App\Models\EmailAutomation;
use App\Models\EmailCampaign;
use App\Models\EmailTemplate;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class EmailCentreTest extends TestCase
{
    use RefreshDatabase;

    public function test_admin_can_load_email_dashboard_and_segments(): void
    {
        Sanctum::actingAs($this->admin());

        $dash = $this->getJson('/api/admin/email/dashboard')->assertOk()->json('data');
        $this->assertGreaterThan(0, (int) $dash['automations_total']);
        $this->assertGreaterThan(0, (int) $dash['templates']);

        $this->getJson('/api/admin/email/segments')
            ->assertOk()
            ->assertJsonFragment(['key' => 'all_active']);
    }

    public function test_marketing_campaign_skips_shops_without_consent(): void
    {
        Mail::fake();
        Sanctum::actingAs($this->admin());

        $withConsent = User::factory()->create([
            'role' => UserRole::Tailor,
            'email' => 'consent@example.com',
            'marketing_consent_at' => now(),
            'is_demo_account' => false,
        ]);
        Business::factory()->create(['user_id' => $withConsent->id, 'name' => 'Consent Shop']);

        $without = User::factory()->create([
            'role' => UserRole::Tailor,
            'email' => 'nope@example.com',
            'marketing_consent_at' => null,
            'is_demo_account' => false,
        ]);
        Business::factory()->create(['user_id' => $without->id, 'name' => 'No Consent']);

        $create = $this->postJson('/api/admin/email/campaigns', [
            'name' => 'Spring note',
            'subject' => 'Hello {{business_name}}',
            'body_text' => 'Hi {{customer_name}}',
            'segment' => 'all_active',
            'category' => 'marketing',
        ])->assertCreated();

        $id = $create->json('data.id');

        $this->postJson("/api/admin/email/campaigns/{$id}/confirm")->assertOk();

        Mail::assertSent(ShopNoticeMail::class, 1);
        Mail::assertSent(ShopNoticeMail::class, function (ShopNoticeMail $mail) {
            return $mail->hasTo('consent@example.com')
                && str_contains($mail->subjectLine, 'Consent Shop');
        });
        Mail::assertNotSent(ShopNoticeMail::class, fn (ShopNoticeMail $mail) => $mail->hasTo('nope@example.com'));

        $this->assertDatabaseHas('email_logs', [
            'email' => 'consent@example.com',
            'status' => 'sent',
            'category' => 'marketing',
        ]);
    }

    public function test_transactional_campaign_does_not_require_consent(): void
    {
        Mail::fake();
        Sanctum::actingAs($this->admin());

        $user = User::factory()->create([
            'role' => UserRole::Tailor,
            'email' => 'shop@example.com',
            'marketing_consent_at' => null,
            'is_demo_account' => false,
        ]);
        Business::factory()->create(['user_id' => $user->id]);

        $id = $this->postJson('/api/admin/email/campaigns', [
            'name' => 'Feature note',
            'subject' => 'Update',
            'body_text' => 'Body',
            'segment' => 'all_active',
            'category' => 'transactional',
        ])->assertCreated()->json('data.id');

        $this->postJson("/api/admin/email/campaigns/{$id}/confirm")->assertOk();

        Mail::assertSent(ShopNoticeMail::class, 1);
        $this->assertSame('sent', EmailCampaign::query()->findOrFail($id)->status);
    }

    public function test_admin_can_toggle_automation_and_edit_template(): void
    {
        Sanctum::actingAs($this->admin());

        $this->putJson('/api/admin/email/automations/trial_convert_1', [
            'enabled' => false,
        ])->assertOk()->assertJsonPath('data.enabled', false);

        $template = EmailTemplate::query()->where('slug', 'welcome')->firstOrFail();

        $this->putJson("/api/admin/email/templates/{$template->id}", [
            'subject' => 'Updated welcome',
        ])->assertOk()->assertJsonPath('data.subject', 'Updated welcome');

        $this->putJson('/api/admin/email/automations/review_1_year', [
            'offset_days' => 365,
        ])->assertOk()->assertJsonPath('data.offset_days', 365);

        EmailAutomation::query()->whereKey('trial_convert_1')->update(['description' => 'stale']);

        // Reloading re-seeds defaults: code-owned text syncs, admin choices survive.
        $this->getJson('/api/admin/email/automations')->assertOk();
        $this->getJson('/api/admin/email/templates')->assertOk();

        $automation = EmailAutomation::query()->findOrFail('trial_convert_1');
        $this->assertFalse($automation->enabled);
        $this->assertSame('One day after trial expiry.', $automation->description);
        $this->assertSame('Updated welcome', $template->fresh()->subject);
    }

    public function test_non_admin_cannot_access_email_centre(): void
    {
        Sanctum::actingAs(User::factory()->create(['role' => UserRole::Tailor]));

        $this->getJson('/api/admin/email/dashboard')->assertForbidden();
    }

    public function test_consent_endpoint_updates_shop(): void
    {
        Sanctum::actingAs($this->admin());
        $shop = User::factory()->create(['role' => UserRole::Tailor]);

        $this->putJson("/api/admin/email/shops/{$shop->id}/consent", ['consent' => true])
            ->assertOk()
            ->assertJsonPath('data.allows_marketing', true);

        $this->assertNotNull($shop->fresh()->marketing_consent_at);
    }

    private function admin(): User
    {
        return User::factory()->admin()->create();
    }
}
