<?php

namespace App\Services;

use App\Enums\SubscriptionStatus;
use App\Enums\UserRole;
use App\Mail\ShopNoticeMail;
use App\Models\EmailAutomation;
use App\Models\EmailLog;
use App\Models\ShopNotice;
use App\Models\ShopReview;
use App\Models\SubscriptionPayment;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Throwable;

class ShopNotices
{
    public function welcomeTrial(User $user): void
    {
        if (! EmailAutomation::isEnabled('welcome_trial')) {
            return;
        }

        $until = $user->subscribed_until?->toDateString() ?? 'the end of the trial';
        $phone = (string) config('services.support.whatsapp');

        $this->send(
            $user,
            "You're in! Welcome to TailorMate",
            "Hi {$user->name},\n\nThank you for choosing TailorMate. We built it for tailors and fashion designers like you, so you never lose a measurement, forget a payment or chase a customer again.\n\nWhat you can do with your account:\n- Save customers and their measurements safely\n- Track every job, deposit and balance\n- See exactly who owes you\n- Record your expenses to know your real profit\n- Message customers on WhatsApp when their outfit is ready\n\nYour first steps:\nLog in at tailormate.gitsystemng.com, add one customer, and create their first job. It takes less than 5 minutes.\n\nWe're here for you. If you get stuck or have an idea to make TailorMate better, reply to this email or WhatsApp us on {$phone}. We read every message.\n\nWelcome aboard,\nTailorMate by GITSYSTEM\n\nYour free trial runs until {$until}.\nTerms: {$this->appUrl()}/terms.pdf\nPrivacy notice: {$this->appUrl()}/privacy-notice.pdf",
            'welcome_trial',
        );
    }

    public function welcomeSubscriber(User $user): void
    {
        if (! EmailAutomation::isEnabled('welcome_subscriber')) {
            return;
        }

        $until = $user->subscribed_until?->toDateString() ?? 'the end of the plan';
        $shop = $this->shopName($user);

        $this->send(
            $user,
            'Welcome. Your TailorMate plan is active',
            "Welcome, {$user->name}.\n\n{$shop} is on the paid TailorMate plan until {$until}. A reminder is sent 7 days before that date.\n\nTerms: {$this->appUrl()}/terms.pdf\nPrivacy notice: {$this->appUrl()}/privacy-notice.pdf\n\nOpen the app: {$this->appUrl()}",
            'welcome_subscriber',
        );
    }

    public function renewalConfirmed(User $user): void
    {
        if (! EmailAutomation::isEnabled('renewal_confirmed')) {
            return;
        }

        $until = $user->subscribed_until?->toDateString() ?? 'the new end date';
        $shop = $this->shopName($user);

        $this->send(
            $user,
            'Your TailorMate plan was renewed',
            "{$shop} is renewed until {$until}.\n\nOpen the app: {$this->appUrl()}",
            'renewal_confirmed',
        );
    }

    public function sendDue(): int
    {
        $today = now()->toDateString();
        $soon = now()->addDays(7)->toDateString();
        $trialDays = max(1, (int) config('services.paystack.trial_days', 7));
        $sent = 0;

        User::query()
            ->where('role', UserRole::Tailor)
            ->whereNull('suspended_at')
            ->whereNotNull('subscribed_until')
            ->with('business')
            ->orderBy('id')
            ->each(function (User $user) use (&$sent, $today, $soon, $trialDays): void {
                $until = $user->subscribed_until?->toDateString();

                if ($until === null) {
                    return;
                }

                $access = $user->subscriptionAccessStatus();
                $shop = $this->shopName($user);
                $app = $this->appUrl();

                if ($access === 'trial') {
                    $day3Until = now()->addDays(max(0, $trialDays - 3))->toDateString();
                    $day4Until = now()->addDays(max(0, $trialDays - 4))->toDateString();
                    $day6Until = now()->addDays(max(0, $trialDays - 6))->toDateString();

                    if (EmailAutomation::isEnabled('trial_day3') && $until === $day3Until) {
                        $sent += $this->once(
                            $user,
                            'trial_day3',
                            $until,
                            'Discover what TailorMate can do for your business',
                            "Hi {$user->name},\n\n{$shop} is a few days into the free trial. Try adding one client, one job, and one expense so you can see balances clearly.\n\nOpen the app: {$app}",
                        );
                    }

                    if (EmailAutomation::isEnabled('trial_day4') && $until === $day4Until) {
                        $sent += $this->once(
                            $user,
                            'trial_day4',
                            $until,
                            'Your free trial is halfway through',
                            "Hi {$user->name},\n\nThe free trial for {$shop} ends on {$until}. Keep using customers, jobs, and expenses while it is open.\n\nOpen the app: {$app}",
                        );
                    }

                    if (EmailAutomation::isEnabled('trial_day6') && $until === $day6Until) {
                        $daysLeft = max(0, $trialDays - 6);
                        $when = $daysLeft === 1
                            ? 'tomorrow'
                            : "on {$until} ({$daysLeft} days left)";
                        $subject = $daysLeft === 1
                            ? 'Your free trial ends tomorrow'
                            : 'Your free trial ends soon';

                        $sent += $this->once(
                            $user,
                            'trial_day6',
                            $until,
                            $subject,
                            "Hi {$user->name},\n\nThe free trial for {$shop} ends {$when}. Subscribe in the app before that day to keep the shop open.\n\nOpen the app: {$app}",
                        );
                    }

                    if (EmailAutomation::isEnabled('review_trial') && $until === $day6Until) {
                        $sent += $this->askForReview($user, 'review_trial', $until, "{$shop} is almost through the free trial.");
                    }

                    if (EmailAutomation::isEnabled('trial_ending') && $until === $soon) {
                        $sent += $this->once($user, 'trial_ending', $until, 'Your TailorMate trial ends soon', "The free trial for {$shop} ends on {$until}. Subscribe in the app before that day to keep the shop open.\n\nOpen the app: {$app}");
                    }
                }

                // Conversion and expiry only while still Free + expired (never after subscribe).
                if ($access === 'expired' && $user->subscription_status === SubscriptionStatus::Free && $until < $today) {
                    if (EmailAutomation::isEnabled('trial_ended')) {
                        $sent += $this->once($user, 'trial_ended', $until, 'Your TailorMate trial has ended', "The free trial for {$shop} ended on {$until}. Subscribe in the app to open customers, jobs, and expenses again.\n\nOpen the app: {$app}");
                    }

                    $convert1 = now()->subDays(EmailAutomation::offsetDays('trial_convert_1', 1))->toDateString();
                    $convert3 = now()->subDays(EmailAutomation::offsetDays('trial_convert_3', 3))->toDateString();

                    if (EmailAutomation::isEnabled('trial_convert_1') && $until === $convert1) {
                        $sent += $this->once(
                            $user,
                            'trial_convert_1',
                            $until,
                            'Continue using TailorMate',
                            "Hi {$user->name},\n\nThe free trial for {$shop} ended on {$until}. Subscribe in the app to keep customers, jobs, and expenses open.\n\nOpen the app: {$app}",
                        );
                    }

                    if (EmailAutomation::isEnabled('trial_convert_3') && $until === $convert3) {
                        $sent += $this->once(
                            $user,
                            'trial_convert_3',
                            $until,
                            'Continue using TailorMate',
                            "Hi {$user->name},\n\n{$shop} has been closed since {$until}. Subscribe when you are ready to open it again.\n\nOpen the app: {$app}",
                        );
                    }
                }

                if ($access === 'subscribed') {
                    $renew3 = now()->addDays(EmailAutomation::offsetDays('renewal_due_3', 3))->toDateString();

                    if (EmailAutomation::isEnabled('renewal_due') && $until === $soon) {
                        $sent += $this->once($user, 'renewal_due', $until, 'Your TailorMate plan ends soon', "The paid plan for {$shop} ends on {$until}. Renew in the app before that day.\n\nOpen the app: {$app}");
                    }

                    if (EmailAutomation::isEnabled('renewal_due_3') && $until === $renew3) {
                        $sent += $this->once(
                            $user,
                            'renewal_due_3',
                            $until,
                            'Your TailorMate plan ends soon',
                            "The paid plan for {$shop} ends on {$until}. Renew in the app before that day.\n\nOpen the app: {$app}",
                        );
                    }

                    $sent += $this->subscriberReviewRequests($user, $shop);
                }

                if ($access === 'expired' && $user->subscription_status === SubscriptionStatus::Subscribed && $until < $today) {
                    if (EmailAutomation::isEnabled('renewal_ended')) {
                        $sent += $this->once($user, 'renewal_ended', $until, 'Your TailorMate plan has ended', "The paid plan for {$shop} ended on {$until}. Renew in the app to open the shop again.\n\nOpen the app: {$app}");
                    }
                }
            });

        $sent += $this->sendReengagement();

        return $sent;
    }

    /**
     * Email every active registered shop about Smart capture (once).
     */
    public function announceScanSlip(): int
    {
        $sent = 0;
        $campaignDay = '2026-12-29';
        $app = $this->appUrl();

        User::query()
            ->where('role', UserRole::Tailor)
            ->whereNull('suspended_at')
            ->where('is_demo_account', false)
            ->with('business')
            ->orderBy('id')
            ->each(function (User $user) use (&$sent, $campaignDay, $app): void {
                $shop = $this->shopName($user);
                $body = "Hi {$user->name},\n\n"
                    ."Good news for {$shop}: TailorMate can now fill a client form from a photo, handwriting, a typed note, or your voice.\n\n"
                    ."What it does\n"
                    ."- Reads the name, mobile number, style, fabric, instructions, measurements, price, deposit, and delivery date when they are there\n"
                    ."- Lets you check and correct every field\n"
                    ."- Saves only after you confirm. It can add the client, a measurement set, and an order with a deposit\n\n"
                    ."How to use it\n"
                    ."1. Open TailorMate on your phone and sign in.\n"
                    ."2. Tap Clients.\n"
                    ."3. Tap Smart capture.\n"
                    ."4. Choose Photo, Write, Type, or Voice.\n"
                    ."5. Tap Read and fill the form. You need internet for this step.\n"
                    ."6. Check the fields. Anything marked Check this needs a close look.\n"
                    ."7. If a similar client is shown, choose that client or New client.\n"
                    ."8. Tap Confirm and save.\n\n"
                    ."Tips\n"
                    ."- For a photo: bright light, flat paper, the whole slip in the frame\n"
                    ."- For a voice note: say each measurement with its number, and correct the words before the form is filled\n"
                    ."- The photo, writing, note, or recording is sent to an AI service to be read. TailorMate does not keep the photo or recording\n"
                    ."- If reading is unavailable, tap Fill the form by hand\n\n"
                    ."Open the app: {$app}\n\n"
                    ."TailorMate by GITSYSTEM";

                $sent += $this->once(
                    $user,
                    'feature_smart_capture',
                    $campaignDay,
                    'New on TailorMate: Smart capture',
                    $body,
                );
            });

        return $sent;
    }

    private function sendReengagement(): int
    {
        if (! EmailAutomation::isEnabled('reengagement')) {
            return 0;
        }

        $offset = EmailAutomation::offsetDays('reengagement', 14);
        $cutoff = now()->subDays($offset);
        $sent = 0;
        $app = $this->appUrl();

        User::query()
            ->where('role', UserRole::Tailor)
            ->whereNull('suspended_at')
            ->where(function ($query): void {
                $query->where('is_demo_account', false)->orWhereNull('is_demo_account');
            })
            ->whereNotNull('last_login_at')
            ->where('last_login_at', '<=', $cutoff)
            ->with('business')
            ->orderBy('id')
            ->each(function (User $user) use (&$sent, $app): void {
                $access = $user->subscriptionAccessStatus();

                if (! in_array($access, ['free', 'trial', 'subscribed'], true)) {
                    return;
                }

                $loginDay = $user->last_login_at?->toDateString();

                if ($loginDay === null) {
                    return;
                }

                $shop = $this->shopName($user);
                $sent += $this->once(
                    $user,
                    'reengagement',
                    $loginDay,
                    'We miss you at TailorMate',
                    "Hi {$user->name},\n\n{$shop} has been quiet on TailorMate. Open the app to check jobs and balances.\n\nOpen the app: {$app}",
                );
            });

        return $sent;
    }

    private function subscriberReviewRequests(User $user, string $shop): int
    {
        $firstPaid = SubscriptionPayment::query()
            ->where('user_id', $user->id)
            ->where('purpose', 'plan')
            ->where('status', 'success')
            ->whereNull('refunded_at')
            ->min('paid_at');

        if ($firstPaid === null) {
            return 0;
        }

        $sent = 0;
        $milestones = [
            'review_3_months' => [90, '3 months'],
            'review_1_year' => [365, 'a year'],
        ];

        foreach ($milestones as $kind => [$defaultDays, $label]) {
            $due = Carbon::parse($firstPaid)->addDays(EmailAutomation::offsetDays($kind, $defaultDays))->startOfDay();

            // A 7-day window so a missed daily run still sends; once() keeps it to one email.
            if (! EmailAutomation::isEnabled($kind) || now()->lt($due) || now()->gt($due->copy()->addDays(7))) {
                continue;
            }

            $sent += $this->askForReview($user, $kind, $due->toDateString(), "{$shop} has used TailorMate for {$label}.");
        }

        return $sent;
    }

    private function askForReview(User $user, string $kind, string $noticeOn, string $lead): int
    {
        $businessId = $user->business?->id;

        $reviewedRecently = $businessId !== null && ShopReview::query()
            ->where('business_id', $businessId)
            ->where('submitted_at', '>=', now()->subDays(30))
            ->exists();

        if ($reviewedRecently) {
            return 0;
        }

        return $this->once(
            $user,
            $kind,
            $noticeOn,
            'How is TailorMate working for you?',
            "Hi {$user->name},\n\n{$lead} Would you tell other tailors what you think? It takes one minute:\n\n1. Open the app: {$this->appUrl()}\n2. Tap More, then Review TailorMate\n3. Pick the stars and write a few words\n\nThank you,\nTailorMate by GITSYSTEM",
        );
    }

    private function once(User $user, string $kind, string $until, string $subject, string $body): int
    {
        $row = ShopNotice::query()->firstOrCreate([
            'user_id' => $user->id,
            'kind' => $kind,
            'notice_on' => $until,
        ]);

        if (! $row->wasRecentlyCreated) {
            return 0;
        }

        // Re-check status before dispatch for conversion-style notices.
        if (str_starts_with($kind, 'trial_convert') || $kind === 'trial_ended') {
            $user->refresh();

            if ($user->subscriptionAccessStatus() !== 'expired'
                || $user->subscription_status !== SubscriptionStatus::Free) {
                return 0;
            }
        }

        $this->send($user, $subject, $body, $kind);

        return 1;
    }

    private function send(User $user, string $subject, string $body, ?string $kind = null): void
    {
        if (filter_var($user->email, FILTER_VALIDATE_EMAIL) === false) {
            return;
        }

        try {
            Mail::to($user->email)->send(new ShopNoticeMail($subject, $body));

            EmailLog::query()->create([
                'user_id' => $user->id,
                'email' => $user->email,
                'subject' => $subject,
                'category' => 'transactional',
                'automation_kind' => $kind,
                'status' => 'sent',
                'sent_at' => now(),
            ]);
        } catch (Throwable $exception) {
            Log::warning('Shop notice email failed.', [
                'user_id' => $user->id,
                'error' => $exception->getMessage(),
            ]);

            EmailLog::query()->create([
                'user_id' => $user->id,
                'email' => $user->email,
                'subject' => $subject,
                'category' => 'transactional',
                'automation_kind' => $kind,
                'status' => 'failed',
                'error' => mb_substr($exception->getMessage(), 0, 190),
                'sent_at' => now(),
            ]);
        }
    }

    private function shopName(User $user): string
    {
        $name = $user->business?->name;

        return is_string($name) && trim($name) !== '' ? trim($name) : 'Your shop';
    }

    private function appUrl(): string
    {
        $callback = (string) config('services.paystack.callback_url');
        $base = preg_replace('#/\?billing=1$#', '', $callback);

        return is_string($base) && $base !== '' ? $base : $callback;
    }
}
