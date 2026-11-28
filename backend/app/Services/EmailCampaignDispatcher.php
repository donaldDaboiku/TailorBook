<?php

namespace App\Services;

use App\Mail\ShopNoticeMail;
use App\Models\EmailCampaign;
use App\Models\EmailCampaignRecipient;
use App\Models\EmailLog;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class EmailCampaignDispatcher
{
    public function __construct(
        private EmailSegments $segments,
        private EmailTemplateRenderer $renderer,
    ) {}

    public function queue(EmailCampaign $campaign): EmailCampaign
    {
        abort_unless(in_array($campaign->status, ['draft', 'cancelled'], true), 422, 'Campaign cannot be queued.');

        $users = $this->segments->users($campaign->segment);

        if ($campaign->category === 'marketing') {
            $users = $users->filter(fn (User $user) => $this->allowsMarketing($user))->values();
        }

        $users = $users->filter(function (User $user) {
            return filter_var($user->email, FILTER_VALIDATE_EMAIL) !== false;
        })->values();

        DB::transaction(function () use ($campaign, $users): void {
            $campaign->recipients()->delete();

            foreach ($users as $user) {
                $campaign->recipients()->create([
                    'user_id' => $user->id,
                    'email' => $user->email,
                    'status' => 'pending',
                ]);
            }

            $campaign->forceFill([
                'status' => 'queued',
                'recipient_count' => $users->count(),
                'sent_count' => 0,
                'failed_count' => 0,
                'confirmed_at' => now(),
                'started_at' => null,
                'finished_at' => null,
            ])->save();
        });

        return $campaign->fresh('recipients') ?? $campaign;
    }

    public function process(int $batchSize = 25): int
    {
        $sent = 0;

        EmailCampaign::query()
            ->whereIn('status', ['queued', 'sending'])
            ->orderBy('id')
            ->each(function (EmailCampaign $campaign) use (&$sent, $batchSize): void {
                $sent += $this->processCampaign($campaign, $batchSize);
            });

        return $sent;
    }

    public function processCampaign(EmailCampaign $campaign, int $batchSize = 25): int
    {
        if ($campaign->status === 'cancelled') {
            return 0;
        }

        if ($campaign->status === 'queued') {
            $campaign->forceFill([
                'status' => 'sending',
                'started_at' => $campaign->started_at ?? now(),
            ])->save();
        }

        $rows = EmailCampaignRecipient::query()
            ->where('campaign_id', $campaign->id)
            ->where('status', 'pending')
            ->with('user.business')
            ->orderBy('id')
            ->limit($batchSize)
            ->get();

        $sent = 0;

        foreach ($rows as $row) {
            $user = $row->user;

            if ($user === null || $user->isSuspended() || $user->isDemoAccount()) {
                $row->forceFill([
                    'status' => 'skipped',
                    'error' => 'Recipient no longer eligible',
                ])->save();
                continue;
            }

            if ($campaign->category === 'marketing' && ! $this->allowsMarketing($user)) {
                $row->forceFill([
                    'status' => 'skipped',
                    'error' => 'Marketing consent missing',
                ])->save();
                continue;
            }

            $subject = $this->renderer->render($campaign->subject, $user);
            $body = $this->renderer->render($campaign->body_text, $user);

            try {
                Mail::to($user->email)->send(new ShopNoticeMail($subject, $body));

                $row->forceFill([
                    'status' => 'sent',
                    'sent_at' => now(),
                    'error' => null,
                ])->save();

                EmailLog::query()->create([
                    'user_id' => $user->id,
                    'email' => $user->email,
                    'subject' => $subject,
                    'category' => $campaign->category,
                    'campaign_id' => $campaign->id,
                    'automation_kind' => null,
                    'status' => 'sent',
                    'sent_at' => now(),
                ]);

                $campaign->increment('sent_count');
                $sent++;
            } catch (Throwable $exception) {
                Log::warning('Campaign email failed.', [
                    'campaign_id' => $campaign->id,
                    'user_id' => $user->id,
                    'error' => $exception->getMessage(),
                ]);

                $row->forceFill([
                    'status' => 'failed',
                    'error' => mb_substr($exception->getMessage(), 0, 190),
                ])->save();

                EmailLog::query()->create([
                    'user_id' => $user->id,
                    'email' => $user->email,
                    'subject' => $subject,
                    'category' => $campaign->category,
                    'campaign_id' => $campaign->id,
                    'status' => 'failed',
                    'error' => mb_substr($exception->getMessage(), 0, 190),
                    'sent_at' => now(),
                ]);

                $campaign->increment('failed_count');
            }
        }

        $pending = EmailCampaignRecipient::query()
            ->where('campaign_id', $campaign->id)
            ->where('status', 'pending')
            ->exists();

        if (! $pending) {
            $failedOnly = EmailCampaignRecipient::query()
                ->where('campaign_id', $campaign->id)
                ->where('status', 'failed')
                ->exists();
            $anySent = EmailCampaignRecipient::query()
                ->where('campaign_id', $campaign->id)
                ->where('status', 'sent')
                ->exists();

            $campaign->forceFill([
                'status' => $anySent || ! $failedOnly ? 'sent' : 'failed',
                'finished_at' => now(),
            ])->save();
        }

        return $sent;
    }

    public function cancel(EmailCampaign $campaign): EmailCampaign
    {
        abort_unless(in_array($campaign->status, ['draft', 'queued', 'sending'], true), 422, 'Campaign cannot be cancelled.');

        $campaign->forceFill([
            'status' => 'cancelled',
            'finished_at' => now(),
        ])->save();

        EmailCampaignRecipient::query()
            ->where('campaign_id', $campaign->id)
            ->where('status', 'pending')
            ->update(['status' => 'skipped', 'error' => 'Campaign cancelled']);

        return $campaign->fresh() ?? $campaign;
    }

    private function allowsMarketing(User $user): bool
    {
        return $user->marketing_consent_at !== null && $user->marketing_unsubscribed_at === null;
    }
}
