<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('catalogue_items', function (Blueprint $table) {
            $table->string('image_extra_path')->nullable()->after('image_side_path');
        });

        Schema::table('subscription_payments', function (Blueprint $table) {
            $table->unsignedSmallInteger('plan_days')->nullable()->after('purpose');
        });
    }

    public function down(): void
    {
        Schema::table('catalogue_items', function (Blueprint $table) {
            $table->dropColumn('image_extra_path');
        });

        Schema::table('subscription_payments', function (Blueprint $table) {
            $table->dropColumn('plan_days');
        });
    }
};
