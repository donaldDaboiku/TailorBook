<?php

namespace App\Services;

use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use RuntimeException;
use Throwable;

class SlipOcr
{
    private const DEFAULT_KEYS = [
        'bust', 'waist', 'hip', 'shoulder', 'sleeve_length', 'armhole', 'neck',
        'blouse_length', 'gown_length', 'skirt_length', 'trouser_length', 'thigh',
        'knee', 'ankle', 'chest', 'stomach', 'biceps', 'shirt_length', 'inseam',
        'outseam', 'sleeve', 'length',
    ];

    /**
     * @return array{
     *   name: string|null,
     *   phone: string|null,
     *   gender: 'male'|'female'|null,
     *   style: string|null,
     *   note: string|null,
     *   template_slug: string,
     *   unit: 'cm'|'in',
     *   measurements: array<string, float>
     * }
     */
    /**
     * @param  list<array{key: string, label: string}>  $fields  the shop's enabled measurement fields
     */
    public function read(UploadedFile $image, array $fields = []): array
    {
        $driver = (string) config('services.slip_ocr.driver', 'openai');

        if ($driver === 'fake') {
            return $this->fakeResult();
        }

        $apiKey = config('services.slip_ocr.api_key');

        if (! is_string($apiKey) || trim($apiKey) === '') {
            throw new RuntimeException(
                'Slip scanning is not configured. Set SLIP_OCR_API_KEY (or OPENAI_API_KEY) on the server.',
            );
        }

        $mime = $image->getMimeType() ?: 'image/jpeg';
        $base64 = base64_encode((string) file_get_contents($image->getRealPath()));
        $dataUrl = 'data:'.$mime.';base64,'.$base64;

        $fieldList = $fields === []
            ? implode(', ', self::DEFAULT_KEYS)
            : collect($fields)->map(fn (array $field) => "{$field['key']} ({$field['label']})")->implode(', ');

        $prompt = <<<PROMPT
Read this handwritten or printed tailor measurement slip from Nigeria. Handwriting may be untidy; read it as a tailor would.
Return JSON only with these keys:
- name: person name or null
- phone: mobile number digits as written or null
- gender: "male", "female", or null
- style: garment/style name or null
- note: other free text notes or null
- template_slug: "female", "male", or "child"
- unit: "in" or "cm" (prefer inches if unclear)
- measurements: object of field_key -> positive number

Measurement keys this shop uses, as key (label on their slips):
{$fieldList}

Map common abbreviations to those keys (e.g. B/Bust, W/Waist, H/Hip, SH/Shoulder, SL/Sleeve, TL/Trouser length, BL/Blouse length).
If a measurement has no matching key (e.g. Underbust, Round sleeve, Tommy waist), add it to note as "Label: value" instead of dropping it.
Ignore money amounts and dates. If a value is unreadable, omit it.
PROMPT;

        try {
            $response = Http::baseUrl((string) config('services.slip_ocr.base_url'))
                ->withToken(trim($apiKey))
                ->acceptJson()
                ->timeout((int) config('services.slip_ocr.timeout', 60))
                // One retry for a busy or failing provider; quota/key errors fail straight away.
                ->retry(2, 1000, fn (Throwable $e) => $e instanceof RequestException && $this->retryable($e->response), throw: false)
                ->post('/chat/completions', [
                    'model' => (string) config('services.slip_ocr.model', 'gpt-4o-mini'),
                    'temperature' => 0,
                    'response_format' => ['type' => 'json_object'],
                    'messages' => [
                        [
                            'role' => 'system',
                            'content' => 'You extract structured tailor slip data. Reply with valid JSON only.',
                        ],
                        [
                            'role' => 'user',
                            'content' => [
                                ['type' => 'text', 'text' => $prompt],
                                [
                                    'type' => 'image_url',
                                    'image_url' => [
                                        'url' => $dataUrl,
                                        'detail' => 'high',
                                    ],
                                ],
                            ],
                        ],
                    ],
                ]);
        } catch (Throwable $exception) {
            throw new RuntimeException('Could not reach the slip reader. Check your connection and try again.', 0, $exception);
        }

        if (! $response->successful()) {
            Log::warning('Slip OCR request failed.', [
                'status' => $response->status(),
                'code' => data_get($response->json(), 'error.code'),
                'error' => Str::limit((string) data_get($response->json(), 'error.message', $response->body()), 300),
            ]);

            throw new RuntimeException($this->failureMessage($response));
        }

        $content = data_get($response->json(), 'choices.0.message.content');

        if (! is_string($content) || trim($content) === '') {
            throw new RuntimeException('The slip reader returned an empty result.');
        }

        $decoded = json_decode($content, true);

        if (! is_array($decoded)) {
            throw new RuntimeException('The slip reader returned invalid data.');
        }

        return $this->normalize($decoded, array_column($fields, 'key'));
    }

    private function retryable(Response $response): bool
    {
        return $response->serverError()
            || ($response->status() === 429 && data_get($response->json(), 'error.code') !== 'insufficient_quota');
    }

    private function failureMessage(Response $response): string
    {
        $status = $response->status();
        $code = (string) data_get($response->json(), 'error.code', '');

        return match (true) {
            in_array($status, [401, 403], true) => 'Slip scanning is unavailable: the server\'s AI key was rejected. Please tell TailorMate support.',
            $code === 'insufficient_quota' => 'Slip scanning is unavailable: the AI account has run out of credit. Please tell TailorMate support.',
            $status === 429 => 'The slip reader is busy. Wait a minute and try again.',
            $status === 404 || $code === 'model_not_found' => 'Slip scanning is unavailable: the AI model is not set up. Please tell TailorMate support.',
            $status === 413 => 'That photo is too large. Take the picture again a little further from the slip.',
            $response->serverError() => 'The slip reader is having problems. Try again in a few minutes.',
            default => 'The slip reader could not read that photo. Try a clearer picture.',
        };
    }

    /**
     * @param  array<string, mixed>  $raw
     * @return array{
     *   name: string|null,
     *   phone: string|null,
     *   gender: 'male'|'female'|null,
     *   style: string|null,
     *   note: string|null,
     *   template_slug: string,
     *   unit: 'cm'|'in',
     *   measurements: array<string, float>
     * }
     */
    /**
     * @param  list<string>  $shopKeys
     */
    public function normalize(array $raw, array $shopKeys = []): array
    {
        $allowed = array_values(array_unique([...self::DEFAULT_KEYS, ...$shopKeys]));

        $aliases = [
            'bust_chest' => 'bust',
            'chest_bust' => 'chest',
            'sl' => 'sleeve_length',
            'sleeve' => 'sleeve_length',
            'tl' => 'trouser_length',
            'trouser' => 'trouser_length',
            'round_neck' => 'neck',
            'shoulder_width' => 'shoulder',
        ];

        $measurements = [];
        $rawMeasurements = $raw['measurements'] ?? [];

        if (is_array($rawMeasurements)) {
            foreach ($rawMeasurements as $key => $value) {
                $field = Str::snake(strtolower(trim((string) $key)));
                // Keep a key the shop really uses (e.g. the child template's "sleeve").
                $field = in_array($field, $shopKeys, true) ? $field : ($aliases[$field] ?? $field);

                if (! in_array($field, $allowed, true)) {
                    continue;
                }

                if (! is_numeric($value)) {
                    continue;
                }

                $number = (float) $value;

                if ($number <= 0 || $number > 500) {
                    continue;
                }

                $measurements[$field] = round($number, 2);
            }
        }

        $gender = $raw['gender'] ?? null;
        $gender = is_string($gender) ? strtolower(trim($gender)) : null;
        if (! in_array($gender, ['male', 'female'], true)) {
            $gender = null;
        }

        $template = $raw['template_slug'] ?? null;
        $template = is_string($template) ? strtolower(trim($template)) : 'female';
        if (! in_array($template, ['female', 'male', 'child'], true)) {
            $template = $gender === 'male' ? 'male' : 'female';
        }

        $unit = $raw['unit'] ?? 'in';
        $unit = is_string($unit) ? strtolower(trim($unit)) : 'in';
        if (! in_array($unit, ['cm', 'in'], true)) {
            $unit = 'in';
        }

        $phone = $this->digitsPhone($raw['phone'] ?? null);
        $name = $this->nullableText($raw['name'] ?? null, 120);
        $style = $this->nullableText($raw['style'] ?? null, 120);
        $note = $this->nullableText($raw['note'] ?? null, 500);

        return [
            'name' => $name,
            'phone' => $phone,
            'gender' => $gender,
            'style' => $style,
            'note' => $note,
            'template_slug' => $template,
            'unit' => $unit,
            'measurements' => $measurements,
        ];
    }

    /**
     * @return array{
     *   name: string|null,
     *   phone: string|null,
     *   gender: 'male'|'female'|null,
     *   style: string|null,
     *   note: string|null,
     *   template_slug: string,
     *   unit: 'cm'|'in',
     *   measurements: array<string, float>
     * }
     */
    private function fakeResult(): array
    {
        return [
            'name' => 'Ada Okafor',
            'phone' => '08031234567',
            'gender' => 'female',
            'style' => 'Ceremony dress',
            'note' => 'Needed for Saturday',
            'template_slug' => 'female',
            'unit' => 'in',
            'measurements' => [
                'bust' => 36.0,
                'waist' => 28.0,
                'hip' => 40.0,
                'shoulder' => 15.0,
            ],
        ];
    }

    private function nullableText(mixed $value, int $max): ?string
    {
        if (! is_string($value)) {
            return null;
        }

        $text = trim(preg_replace('/\s+/', ' ', $value) ?? '');

        if ($text === '') {
            return null;
        }

        return Str::limit($text, $max, '');
    }

    private function digitsPhone(mixed $value): ?string
    {
        if (! is_string($value) && ! is_numeric($value)) {
            return null;
        }

        $digits = preg_replace('/\D+/', '', (string) $value) ?? '';

        if (strlen($digits) < 7 || strlen($digits) > 15) {
            return null;
        }

        return $digits;
    }
}
