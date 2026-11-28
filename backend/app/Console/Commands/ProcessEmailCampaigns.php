<?php

namespace App\Console\Commands;

use App\Services\EmailCampaignDispatcher;
use Illuminate\Console\Command;

class ProcessEmailCampaigns extends Command
{
    protected $signature = 'emails:process {--batch=40 : Max recipients per campaign per run}';

    protected $description = 'Send queued Email Centre campaign batches (shared-hosting safe)';

    public function handle(EmailCampaignDispatcher $dispatcher): int
    {
        $batch = max(1, (int) $this->option('batch'));
        $sent = $dispatcher->process($batch);
        $this->info("Sent {$sent} campaign email(s).");

        return self::SUCCESS;
    }
}
