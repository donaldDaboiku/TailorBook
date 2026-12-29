<?php

namespace Tests\Feature;

use App\Http\Controllers\Api\ScanController;
use App\Models\Business;
use App\Models\Customer;
use App\Models\User;
use Database\Seeders\ReferenceDataSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Laravel\Sanctum\Sanctum;
use ReflectionMethod;
use Tests\TestCase;

class SlipScanTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(ReferenceDataSeeder::class);
    }

    public function test_shop_can_scan_a_slip_photo_and_match_an_existing_customer(): void
    {
        config([
            'services.slip_ocr.driver' => 'openai',
            'services.slip_ocr.api_key' => 'test-key',
            'services.slip_ocr.base_url' => 'https://ocr.test/v1',
            'services.slip_ocr.model' => 'gpt-4o-mini',
        ]);

        Http::fake([
            'https://ocr.test/v1/chat/completions' => Http::response([
                'choices' => [[
                    'message' => [
                        'content' => json_encode([
                            'name' => 'Ada Okafor',
                            'phone' => '08031234567',
                            'gender' => 'female',
                            'style' => 'Ceremony dress',
                            'note' => 'Saturday fitting',
                            'template_slug' => 'female',
                            'unit' => 'in',
                            'measurements' => [
                                'bust' => 36,
                                'waist' => 28,
                                'unknown_field' => 12,
                            ],
                        ]),
                    ],
                ]],
            ]),
        ]);

        $user = User::factory()->create();
        $business = Business::factory()->create(['user_id' => $user->id]);
        $customer = Customer::factory()->create([
            'business_id' => $business->id,
            'name' => 'Ada',
            'phone' => '2348031234567',
        ]);

        Sanctum::actingAs($user);

        $this->post('/api/scan/slip', [
            'image' => UploadedFile::fake()->image('slip.jpg', 800, 600),
        ], [
            'Accept' => 'application/json',
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Ada Okafor')
            ->assertJsonPath('data.phone', '08031234567')
            ->assertJsonPath('data.style', 'Ceremony dress')
            ->assertJsonPath('data.template_slug', 'female')
            ->assertJsonPath('data.measurements.bust', 36)
            ->assertJsonPath('data.measurements.waist', 28)
            ->assertJsonMissingPath('data.measurements.unknown_field')
            ->assertJsonPath('data.matched_customer.id', $customer->id);
    }

    public function test_scan_fails_clearly_when_ocr_is_not_configured(): void
    {
        config([
            'services.slip_ocr.driver' => 'openai',
            'services.slip_ocr.api_key' => null,
        ]);

        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->post('/api/scan/slip', [
            'image' => UploadedFile::fake()->image('slip.jpg'),
        ], [
            'Accept' => 'application/json',
        ])
            ->assertStatus(422)
            ->assertJsonPath(
                'message',
                'AI reading is not configured. Set SLIP_OCR_API_KEY (or OPENAI_API_KEY) on the server.',
            );
    }

    public function test_provider_errors_explain_the_real_cause(): void
    {
        config([
            'services.slip_ocr.driver' => 'openai',
            'services.slip_ocr.api_key' => 'test-key',
            'services.slip_ocr.base_url' => 'https://ocr.test/v1',
        ]);

        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $cases = [
            [401, 'invalid_api_key', 'AI key was rejected'],
            [429, 'insufficient_quota', 'run out of credit'],
            [404, 'model_not_found', 'AI model is not set up'],
        ];

        $sequence = Http::sequence();
        foreach ($cases as [$status, $code]) {
            $sequence->push(['error' => ['code' => $code, 'message' => 'x']], $status);
        }
        Http::fake(['https://ocr.test/v1/*' => $sequence]);

        foreach ($cases as [, , $message]) {
            $this->post('/api/scan/slip', [
                'image' => UploadedFile::fake()->image('slip.jpg'),
            ], ['Accept' => 'application/json'])
                ->assertStatus(422)
                ->assertSee($message);
        }
    }

    public function test_prompt_lists_the_shops_own_field_labels(): void
    {
        config([
            'services.slip_ocr.driver' => 'openai',
            'services.slip_ocr.api_key' => 'test-key',
            'services.slip_ocr.base_url' => 'https://ocr.test/v1',
        ]);

        Http::fake([
            'https://ocr.test/v1/chat/completions' => Http::response([
                'choices' => [['message' => ['content' => json_encode([
                    'template_slug' => 'female',
                    'measurements' => ['bust' => 48, 'gown_length' => 67],
                ])]]],
            ]),
        ]);

        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->post('/api/scan/slip', [
            'image' => UploadedFile::fake()->image('slip.jpg'),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertJsonPath('data.measurements.bust', 48)
            ->assertJsonPath('data.measurements.gown_length', 67);

        Http::assertSent(fn ($request) => str_contains(
            (string) data_get($request->data(), 'messages.1.content.0.text'),
            'gown_length (Gown Length)',
        ));
    }

    public function test_fake_driver_returns_sample_slip_data(): void
    {
        config(['services.slip_ocr.driver' => 'fake']);

        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->post('/api/scan/slip', [
            'image' => UploadedFile::fake()->image('slip.jpg'),
        ], [
            'Accept' => 'application/json',
        ])
            ->assertOk()
            ->assertJsonPath('data.name', 'Ada Okafor')
            ->assertJsonPath('data.phone', '08031234567');
    }

    public function test_blank_whatsapp_numbers_do_not_match_an_empty_phone_needle(): void
    {
        $user = User::factory()->create();
        $business = Business::factory()->create(['user_id' => $user->id]);
        Customer::factory()->create([
            'business_id' => $business->id,
            'name' => 'Blank WhatsApp',
            'phone' => '08039990000',
            'whatsapp_phone' => null,
        ]);
        Customer::factory()->create([
            'business_id' => $business->id,
            'name' => 'Empty WhatsApp',
            'phone' => '08038880000',
            'whatsapp_phone' => '',
        ]);

        $method = new ReflectionMethod(ScanController::class, 'matchCustomer');

        $matched = $method->invoke(app(ScanController::class), $business, '---');

        $this->assertNull($matched);
    }

    public function test_typed_note_returns_a_checked_draft_and_saves_nothing(): void
    {
        $this->travelTo('2026-12-28 10:00:00');
        [$business] = $this->shopWithReader([
            'name' => 'Ada Okafor',
            'phone' => '0803123',
            'template_slug' => 'female',
            'unit' => 'in',
            'measurements' => ['bust' => 36, 'waist' => 280, 'hip' => 900, 'trouser' => 40],
            'price' => '₦45,000',
            'deposit' => 20000,
            'balance' => 30000,
            'delivery_date' => '2026-02-30',
            'uncertain' => ['bust', 'made_up_field'],
        ]);
        $similar = Customer::factory()->create([
            'business_id' => $business->id,
            'name' => 'Mrs Okafor',
            'phone' => '08090000000',
        ]);
        Customer::factory()->create([
            'business_id' => Business::factory()->create(['user_id' => User::factory()->create()->id])->id,
            'name' => 'Okafor Elsewhere',
            'phone' => '08090000001',
        ]);

        $draft = $this->postJson('/api/scan/text', ['text' => 'Ada Okafor, bust 36'])
            ->assertOk()
            ->assertJsonPath('data.price', 45000)
            ->assertJsonPath('data.delivery_date', null)
            ->assertJsonPath('data.matched_customer', null)
            ->assertJsonCount(1, 'data.similar_customers')
            ->assertJsonPath('data.similar_customers.0.id', $similar->id)
            ->assertJsonMissingPath('data.measurements.hip')
            ->json('data');

        $this->assertEqualsCanonicalizing(['bust', 'waist', 'hip', 'phone', 'balance'], $draft['uncertain']);
        $this->assertSame(2, Customer::query()->count());

        Http::assertSent(fn ($request) => str_contains(
            (string) data_get($request->data(), 'messages.1.content.0.text'),
            'Today is Monday 2026-12-28',
        ) && str_contains((string) data_get($request->data(), 'messages.1.content.1.text'), 'Ada Okafor, bust 36'));
    }

    public function test_measurements_move_to_the_templates_own_field_or_the_note(): void
    {
        $this->shopWithReader([
            'template_slug' => 'female',
            'unit' => 'in',
            'measurements' => ['sleeve' => 22, 'bust' => 36, 'chest' => 41],
        ]);

        $draft = $this->postJson('/api/scan/text', ['text' => 'sleeve 22'])->assertOk()->json('data');

        $this->assertEquals(22, $draft['measurements']['sleeve_length'] ?? null);
        $this->assertArrayNotHasKey('sleeve', $draft['measurements']);
        $this->assertStringContainsString('Chest: 41', (string) $draft['note']);
    }

    public function test_voice_note_returns_only_a_transcript(): void
    {
        $this->shopWithReader([]);
        Http::fake(['https://ocr.test/v1/audio/transcriptions' => Http::response(['text' => ' Bust 36, waist 28. '])]);

        $this->post('/api/scan/voice', [
            'audio' => UploadedFile::fake()->create('note.webm', 40, 'video/webm'),
        ], ['Accept' => 'application/json'])
            ->assertOk()
            ->assertExactJson(['data' => ['transcript' => 'Bust 36, waist 28.']]);

        $this->post('/api/scan/voice', [
            'audio' => UploadedFile::fake()->create('note.pdf', 40, 'application/pdf'),
        ], ['Accept' => 'application/json'])->assertUnprocessable();
    }

    public function test_daily_limit_stops_ai_reads_for_that_shop(): void
    {
        config(['services.slip_ocr.driver' => 'fake', 'services.slip_ocr.daily_limit' => 1]);
        $user = User::factory()->create();
        Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        $this->postJson('/api/scan/text', ['text' => 'Bust 36'])->assertOk();
        $this->postJson('/api/scan/text', ['text' => 'Bust 36'])
            ->assertStatus(429)
            ->assertSee('reading limit');
    }

    /**
     * @param  array<string, mixed>  $reply
     * @return array{0: Business}
     */
    private function shopWithReader(array $reply): array
    {
        config([
            'services.slip_ocr.driver' => 'openai',
            'services.slip_ocr.api_key' => 'test-key',
            'services.slip_ocr.base_url' => 'https://ocr.test/v1',
        ]);
        Http::fake([
            'https://ocr.test/v1/chat/completions' => Http::response([
                'choices' => [['message' => ['content' => json_encode($reply)]]],
            ]),
        ]);

        $user = User::factory()->create();
        $business = Business::factory()->create(['user_id' => $user->id]);
        Sanctum::actingAs($user);

        return [$business];
    }
}
