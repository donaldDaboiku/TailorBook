<?php

namespace Tests\Feature;

use App\Models\Business;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class ApiNotFoundMessageTest extends TestCase
{
    use RefreshDatabase;

    public function test_missing_customer_returns_plain_message(): void
    {
        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->getJson('/api/customers/00000000-0000-4000-8000-000000000099')
            ->assertNotFound()
            ->assertJsonPath('message', 'Client not found. Tap Sync now, then try again.')
            ->assertJsonMissing(['message' => 'No query results for model [App\\Models\\Customer].']);
    }

    public function test_missing_customer_records_download_returns_plain_message(): void
    {
        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->getJson('/api/customers/00000000-0000-4000-8000-000000000099/records')
            ->assertNotFound()
            ->assertJsonPath('message', 'Client not found. Tap Sync now, then try again.');
    }
}
