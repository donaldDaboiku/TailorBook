<?php

namespace App\Console\Commands;

use App\Enums\UserRole;
use App\Models\User;
use App\Services\ShopNotices;
use Illuminate\Console\Command;

class AnnounceScanSlip extends Command
{
    protected $signature = 'shops:announce-scan {--dry-run : Count shops without sending mail}';

    protected $description = 'Email registered shops about Smart capture, once per shop';

    public function handle(ShopNotices $notices): int
    {
        if ($this->option('dry-run')) {
            $count = User::query()
                ->where('role', UserRole::Tailor)
                ->whereNull('suspended_at')
                ->where('is_demo_account', false)
                ->count();

            $this->info("Would email {$count} registered shop(s) about Smart capture. No messages sent.");

            return self::SUCCESS;
        }

        $sent = $notices->announceScanSlip();
        $this->info("Sent {$sent} Smart capture announcement(s).");

        return self::SUCCESS;
    }
}
