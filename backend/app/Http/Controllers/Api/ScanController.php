<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Business;
use App\Models\Customer;
use App\Services\MeasurementTemplates;
use App\Services\SlipOcr;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use RuntimeException;

class ScanController extends Controller
{
    public function slip(Request $request, SlipOcr $ocr): JsonResponse
    {
        $business = $this->business($request);
        $data = $request->validate([
            'image' => ['required', 'file', 'image', 'max:8192'],
        ]);

        return $this->draft($business, fn (array $fields) => $ocr->read($data['image'], $fields));
    }

    public function text(Request $request, SlipOcr $ocr): JsonResponse
    {
        $business = $this->business($request);
        $data = $request->validate([
            'text' => ['required', 'string', 'max:4000'],
        ]);

        return $this->draft($business, fn (array $fields) => $ocr->readText($data['text'], $fields));
    }

    public function voice(Request $request, SlipOcr $ocr): JsonResponse
    {
        $business = $this->business($request);
        // Browsers label audio-only WebM and MP4 recordings as video.
        $data = $request->validate([
            'audio' => [
                'required',
                'file',
                'max:10240',
                'mimetypes:audio/webm,video/webm,audio/mp4,video/mp4,audio/x-m4a,audio/m4a,audio/mpeg,audio/ogg,application/ogg,audio/wav,audio/x-wav',
            ],
        ], [
            'audio.mimetypes' => 'That recording type is not supported.',
            'audio.max' => 'That recording is too long. Keep it under 2 minutes.',
        ]);

        return $this->guarded($business, fn () => response()->json([
            'data' => ['transcript' => $ocr->transcribe($data['audio'])],
        ]));
    }

    /**
     * Nothing is saved here. The shop checks the draft, then saves through the normal routes.
     *
     * @param  callable(list<array{key: string, label: string}>): array<string, mixed>  $read
     */
    private function draft(Business $business, callable $read): JsonResponse
    {
        return $this->guarded($business, function () use ($business, $read) {
            $templates = MeasurementTemplates::forBusiness($business, true);
            $fields = $templates
                ->flatMap(fn (array $template) => $template['fields'])
                ->unique('key')
                ->map(fn (array $field) => ['key' => $field['key'], 'label' => $field['label']])
                ->values()
                ->all();

            $draft = $read($fields);
            $matched = $this->matchCustomer($business, $draft['phone']);
            $template = $templates->firstWhere('slug', $draft['template_slug']) ?? $templates->first();

            return response()->json([
                'data' => [
                    ...$this->fitTemplate($draft, $template, array_column($fields, 'label', 'key')),
                    'template_slug' => $template['slug'] ?? $draft['template_slug'],
                    'matched_customer' => $matched === null ? null : $this->customerSummary($matched),
                    'similar_customers' => $this->similarCustomers($business, $draft['name'], $matched),
                ],
            ]);
        });
    }

    /**
     * @param  callable(): JsonResponse  $work
     */
    private function guarded(Business $business, callable $work): JsonResponse
    {
        $key = 'ai-capture:'.$business->id;

        if (RateLimiter::tooManyAttempts($key, (int) config('services.slip_ocr.daily_limit'))) {
            return response()->json([
                'message' => 'This shop has reached today\'s AI reading limit. Enter the details by hand, or try again tomorrow.',
            ], 429);
        }

        RateLimiter::hit($key, 86400);

        try {
            return $work();
        } catch (RuntimeException $exception) {
            return response()->json(['message' => $exception->getMessage()], 422);
        }
    }

    /**
     * Keep the fields this template shows. Anything else goes in the note, so nothing read is lost.
     *
     * @param  array<string, mixed>  $draft
     * @param  array<string, mixed>|null  $template
     * @param  array<string, string>  $labels
     * @return array<string, mixed>
     */
    private function fitTemplate(array $draft, ?array $template, array $labels): array
    {
        $keys = collect($template['fields'] ?? [])->pluck('key')->all();
        // The same measurement has a different name on another template.
        $twins = ['sleeve' => 'sleeve_length', 'sleeve_length' => 'sleeve', 'bust' => 'chest', 'chest' => 'bust'];
        $kept = array_intersect_key($draft['measurements'], array_flip($keys));
        $extra = [];

        foreach (array_diff_key($draft['measurements'], $kept) as $key => $value) {
            $twin = $twins[$key] ?? null;

            if ($twin !== null && in_array($twin, $keys, true) && ! isset($kept[$twin])) {
                $kept[$twin] = $value;
                $draft['uncertain'] = array_map(fn (string $flag) => $flag === $key ? $twin : $flag, $draft['uncertain']);
            } else {
                $extra[] = ($labels[$key] ?? $key).': '.$value;
            }
        }

        $draft['measurements'] = $kept;
        $draft['note'] = implode("\n", array_filter([$draft['note'], ...$extra])) ?: null;

        return $draft;
    }

    /**
     * Clients with a similar name, so the shop can pick one instead of adding a duplicate.
     *
     * @return list<array{id: string, name: string, phone: string}>
     */
    private function similarCustomers(Business $business, ?string $name, ?Customer $matched): array
    {
        $word = collect(preg_split('/\s+/', (string) $name) ?: [])
            ->sortByDesc(fn (string $part) => mb_strlen($part))
            ->first();

        if (! is_string($word) || mb_strlen($word) < 3) {
            return [];
        }

        return Customer::query()
            ->where('business_id', $business->id)
            ->where('name', 'like', '%'.addcslashes($word, '%_\\').'%')
            ->when($matched !== null, fn ($query) => $query->whereKeyNot($matched->id))
            ->orderBy('name')
            ->limit(5)
            ->get(['id', 'name', 'phone'])
            ->map(fn (Customer $customer) => $this->customerSummary($customer))
            ->all();
    }

    /**
     * @return array{id: string, name: string, phone: string}
     */
    private function customerSummary(Customer $customer): array
    {
        return [
            'id' => $customer->id,
            'name' => $customer->name,
            'phone' => $customer->phone,
        ];
    }

    private function matchCustomer(Business $business, ?string $phone): ?Customer
    {
        if ($phone === null || $phone === '') {
            return null;
        }

        $needle = $this->phoneTail($phone);

        // Empty needle must not match blank customer phone/WhatsApp tails ('' === '').
        if ($needle === '') {
            return null;
        }

        return Customer::query()
            ->where('business_id', $business->id)
            ->get(['id', 'name', 'phone', 'whatsapp_phone'])
            ->first(function (Customer $customer) use ($needle) {
                $phoneTail = $this->phoneTail((string) $customer->phone);
                if ($phoneTail !== '' && $phoneTail === $needle) {
                    return true;
                }

                $whatsapp = trim((string) $customer->whatsapp_phone);
                if ($whatsapp === '') {
                    return false;
                }

                $whatsappTail = $this->phoneTail($whatsapp);

                return $whatsappTail !== '' && $whatsappTail === $needle;
            });
    }

    private function phoneTail(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?? '';

        if ($digits === '') {
            return '';
        }

        return strlen($digits) > 10 ? substr($digits, -10) : $digits;
    }

    private function business(Request $request): Business
    {
        $business = $request->user()?->business;

        abort_unless($business instanceof Business, 403, 'Set up your shop first.');

        return $business;
    }
}
