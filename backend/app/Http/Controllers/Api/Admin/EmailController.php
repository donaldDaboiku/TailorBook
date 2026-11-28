<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Mail\ShopNoticeMail;
use App\Models\EmailAutomation;
use App\Models\EmailCampaign;
use App\Models\EmailLog;
use App\Models\EmailTemplate;
use App\Models\User;
use App\Services\EmailCampaignDispatcher;
use App\Services\EmailCentreBootstrap;
use App\Services\EmailSegments;
use App\Services\EmailTemplateRenderer;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Throwable;

class EmailController extends Controller
{
    public function __construct(
        private EmailSegments $segments,
        private EmailCampaignDispatcher $dispatcher,
        private EmailTemplateRenderer $renderer,
        private EmailCentreBootstrap $bootstrap,
    ) {}

    public function dashboard(): JsonResponse
    {
        return $this->withEmailSchema(function () {
            $this->bootstrap->seedDefaults();

            $catalogue = $this->segments->catalogue();
            $segmentCounts = [];

            foreach (array_keys($catalogue) as $key) {
                $segmentCounts[$key] = $this->segments->count($key);
            }

            return response()->json([
                'data' => [
                    'sent_today' => EmailLog::query()
                        ->where('status', 'sent')
                        ->whereDate('sent_at', now()->toDateString())
                        ->count(),
                    'failed_today' => EmailLog::query()
                        ->where('status', 'failed')
                        ->whereDate('sent_at', now()->toDateString())
                        ->count(),
                    'campaigns_queued' => EmailCampaign::query()
                        ->whereIn('status', ['queued', 'sending'])
                        ->count(),
                    'automations_enabled' => EmailAutomation::query()->where('enabled', true)->count(),
                    'automations_total' => EmailAutomation::query()->count(),
                    'templates' => EmailTemplate::query()->where('is_active', true)->count(),
                    'marketing_consent' => $segmentCounts['marketing_consent'] ?? 0,
                    'segments' => $segmentCounts,
                    'variables' => $this->renderer->approvedVariables(),
                    'mailer' => config('mail.default'),
                    'from' => [
                        'address' => config('mail.from.address'),
                        'name' => config('mail.from.name'),
                    ],
                ],
            ]);
        });
    }

    public function segments(): JsonResponse
    {
        return $this->withEmailSchema(function () {
            $rows = [];

            foreach ($this->segments->catalogue() as $key => $meta) {
                $rows[] = [
                    'key' => $key,
                    'label' => $meta['label'],
                    'description' => $meta['description'],
                    'count' => $this->segments->count($key),
                ];
            }

            return response()->json(['data' => $rows]);
        });
    }

    public function automations(): JsonResponse
    {
        return $this->withEmailSchema(function () {
            $this->bootstrap->seedDefaults();

            return response()->json([
                'data' => EmailAutomation::query()->orderBy('name')->get(),
            ]);
        });
    }

    public function updateAutomation(Request $request, string $kind): JsonResponse
    {
        $automation = EmailAutomation::query()->findOrFail($kind);

        $data = $request->validate([
            'enabled' => ['sometimes', 'boolean'],
            'offset_days' => ['sometimes', 'integer', 'min:0', 'max:90'],
        ]);

        $automation->fill($data)->save();

        return response()->json(['data' => $automation->fresh()]);
    }

    public function templates(): JsonResponse
    {
        return $this->withEmailSchema(function () {
            $this->bootstrap->seedDefaults();

            return response()->json([
                'data' => EmailTemplate::query()->orderBy('name')->get(),
                'variables' => $this->renderer->approvedVariables(),
            ]);
        });
    }

    public function updateTemplate(Request $request, EmailTemplate $template): JsonResponse
    {
        $data = $request->validate([
            'name' => ['sometimes', 'string', 'max:120'],
            'subject' => ['sometimes', 'string', 'max:180'],
            'body_text' => ['sometimes', 'string', 'max:20000'],
            'is_active' => ['sometimes', 'boolean'],
        ]);

        $template->fill($data)->save();

        return response()->json(['data' => $template->fresh()]);
    }

    public function testTemplate(Request $request, EmailTemplate $template): JsonResponse
    {
        $data = $request->validate([
            'email' => ['required', 'email'],
        ]);

        /** @var User $admin */
        $admin = $request->user();
        $subject = $this->renderer->render($template->subject, $admin);
        $body = $this->renderer->render($template->body_text, $admin);

        Mail::to($data['email'])->send(new ShopNoticeMail('[TEST] '.$subject, $body));

        EmailLog::query()->create([
            'user_id' => $admin->id,
            'email' => $data['email'],
            'subject' => '[TEST] '.$subject,
            'category' => 'transactional',
            'automation_kind' => 'template_test',
            'status' => 'sent',
            'sent_at' => now(),
        ]);

        return response()->json(['message' => 'Test email sent.']);
    }

    public function campaigns(): JsonResponse
    {
        return $this->withEmailSchema(function () {
            return response()->json([
                'data' => EmailCampaign::query()
                    ->orderByDesc('id')
                    ->limit(50)
                    ->get(),
            ]);
        });
    }

    public function storeCampaign(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'subject' => ['required', 'string', 'max:180'],
            'body_text' => ['required', 'string', 'max:20000'],
            'segment' => ['required', 'string', Rule::in(array_keys($this->segments->catalogue()))],
            'category' => ['required', 'string', Rule::in(['marketing', 'transactional'])],
        ]);

        $count = $this->segments->count($data['segment']);

        if ($data['category'] === 'marketing') {
            $count = $this->segments->query($data['segment'])
                ->whereNotNull('marketing_consent_at')
                ->whereNull('marketing_unsubscribed_at')
                ->count();
        }

        $campaign = EmailCampaign::query()->create([
            ...$data,
            'status' => 'draft',
            'created_by' => $request->user()?->id,
            'recipient_count' => $count,
        ]);

        return response()->json(['data' => $campaign], 201);
    }

    public function confirmCampaign(EmailCampaign $campaign): JsonResponse
    {
        $campaign = $this->dispatcher->queue($campaign);
        // Shared hosting: process a first batch immediately; remainder via emails:process / health.
        $this->dispatcher->processCampaign($campaign->fresh() ?? $campaign, 40);

        return response()->json(['data' => $campaign->fresh()]);
    }

    public function cancelCampaign(EmailCampaign $campaign): JsonResponse
    {
        return response()->json(['data' => $this->dispatcher->cancel($campaign)]);
    }

    public function logs(Request $request): JsonResponse
    {
        return $this->withEmailSchema(function () use ($request) {
            $query = EmailLog::query()->orderByDesc('id');

            if ($request->filled('status')) {
                $query->where('status', (string) $request->query('status'));
            }

            if ($request->filled('category')) {
                $query->where('category', (string) $request->query('category'));
            }

            return response()->json([
                'data' => $query->limit(100)->get(),
            ]);
        });
    }

    public function updateConsent(Request $request, User $user): JsonResponse
    {
        abort_unless($user->role === UserRole::Tailor, 404);

        if (! Schema::hasColumn('users', 'marketing_consent_at')) {
            return $this->missingSchemaResponse();
        }

        $data = $request->validate([
            'consent' => ['required', 'boolean'],
        ]);

        if ($data['consent']) {
            $user->forceFill([
                'marketing_consent_at' => $user->marketing_consent_at ?? now(),
                'marketing_unsubscribed_at' => null,
            ])->save();
        } else {
            $user->forceFill([
                'marketing_unsubscribed_at' => now(),
            ])->save();
        }

        return response()->json([
            'data' => [
                'id' => $user->id,
                'marketing_consent_at' => $user->marketing_consent_at,
                'marketing_unsubscribed_at' => $user->marketing_unsubscribed_at,
                'allows_marketing' => $user->allowsMarketingEmail(),
            ],
        ]);
    }

    /**
     * @param  callable(): JsonResponse  $callback
     */
    private function withEmailSchema(callable $callback): JsonResponse
    {
        if (! Schema::hasTable('email_logs')
            || ! Schema::hasTable('email_campaigns')
            || ! Schema::hasTable('email_automations')
            || ! Schema::hasTable('email_templates')
            || ! Schema::hasColumn('users', 'marketing_consent_at')) {
            return $this->missingSchemaResponse();
        }

        try {
            return $callback();
        } catch (QueryException $exception) {
            return $this->missingSchemaResponse($exception);
        }
    }

    private function missingSchemaResponse(?Throwable $exception = null): JsonResponse
    {
        if ($exception !== null) {
            report($exception);
        }

        return response()->json([
            'message' => 'Email Centre database tables are missing. On the server run: php artisan migrate --force',
        ], 503);
    }
}
