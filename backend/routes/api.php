<?php

use App\Http\Controllers\Api\Admin\EmailController as AdminEmailController;
use App\Http\Controllers\Api\Admin\FeedbackController as AdminFeedbackController;
use App\Http\Controllers\Api\Admin\PaymentController as AdminPaymentController;
use App\Http\Controllers\Api\Admin\ReferralController as AdminReferralController;
use App\Http\Controllers\Api\Admin\ReviewController as AdminReviewController;
use App\Http\Controllers\Api\Admin\ShopController as AdminShopController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BillingController;
use App\Http\Controllers\Api\BusinessController;
use App\Http\Controllers\Api\CatalogueController;
use App\Http\Controllers\Api\CustomerController;
use App\Http\Controllers\Api\CustomerJobController;
use App\Http\Controllers\Api\ExpenseCategoryController;
use App\Http\Controllers\Api\ExpenseController;
use App\Http\Controllers\Api\FinanceController;
use App\Http\Controllers\Api\HomeController;
use App\Http\Controllers\Api\MeasurementController;
use App\Http\Controllers\Api\MeasurementTemplateController;
use App\Http\Controllers\Api\PaymentController;
use App\Http\Controllers\Api\PublicController;
use App\Http\Controllers\Api\ReceiptController;
use App\Http\Controllers\Api\ReferralController;
use App\Http\Controllers\Api\ScanController;
use App\Http\Controllers\Api\ShopReviewController;
use App\Http\Controllers\Api\WhatsAppController;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;

Route::get('/health', function () {
    // ponytail: Render has no cron. The daily health ping is the clock for shop notices.
    // shop_notices stops a second email the same day. Demo data is never wiped from this public route.
    if (Cache::add('shop-notices:'.now()->toDateString(), true, now()->endOfDay())) {
        try {
            Artisan::call('shops:notify');
        } catch (Throwable $exception) {
            Log::warning('Shop notices could not be sent.', [
                'error' => $exception->getMessage(),
            ]);
        }
    }

    // ponytail: short batch only — shared hosting has no Supervisor worker.
    if (Cache::add('email-campaigns:'.now()->format('Y-m-d-H-i'), true, now()->addMinutes(2))) {
        try {
            Artisan::call('emails:process', ['--batch' => 40]);
        } catch (Throwable $exception) {
            Log::warning('Email campaigns could not be processed.', [
                'error' => $exception->getMessage(),
            ]);
        }
    }

    return response()->json([
        'status' => 'ok',
        'app' => config('app.name'),
    ]);
})->middleware('throttle:60,1');

Route::middleware('throttle:20,1')->group(function () {
    Route::post('/auth/register', [AuthController::class, 'register']);
    Route::post('/auth/login', [AuthController::class, 'login']);
    Route::post('/auth/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/auth/reset-password', [AuthController::class, 'resetPassword']);
});

Route::post('/billing/webhook', [BillingController::class, 'webhook'])
    ->middleware('throttle:60,1');

Route::middleware('throttle:30,1')->group(function () {
    Route::get('/public/presence', [PublicController::class, 'presence']);
    Route::get('/public/reviews', [PublicController::class, 'reviews']);
});
Route::post('/public/feedback', [PublicController::class, 'feedback'])
    ->middleware('throttle:5,1');

Route::middleware(['auth:sanctum', 'active', 'demo.readonly'])->group(function () {
    Route::get('/auth/me', [AuthController::class, 'me']);
    Route::put('/auth/profile', [AuthController::class, 'updateProfile']);
    Route::post('/auth/logout', [AuthController::class, 'logout']);
    Route::delete('/auth/account', [AuthController::class, 'destroy']);
    Route::get('/business/export', [BusinessController::class, 'export']);
    Route::put('/business', [BusinessController::class, 'update']);
    Route::post('/business/logo', [BusinessController::class, 'uploadLogo']);
    Route::get('/business/logo', [BusinessController::class, 'logo']);
    Route::get('/review', [ShopReviewController::class, 'show']);
    Route::put('/review', [ShopReviewController::class, 'update']);

    Route::get('/billing/plan', [BillingController::class, 'plan']);
    Route::post('/billing/checkout', [BillingController::class, 'checkout'])
        ->middleware('throttle:10,1');
    Route::post('/billing/verify', [BillingController::class, 'verify'])
        ->middleware('throttle:20,1');

    Route::middleware('throttle:15,1,ai-capture')->group(function () {
        Route::post('/scan/slip', [ScanController::class, 'slip']);
        Route::post('/scan/text', [ScanController::class, 'text']);
        Route::post('/scan/voice', [ScanController::class, 'voice']);
    });

    Route::get('/customers', [CustomerController::class, 'index']);
    Route::post('/customers', [CustomerController::class, 'store']);
    Route::get('/customers/{customer}', [CustomerController::class, 'show']);
    Route::put('/customers/{customer}', [CustomerController::class, 'update']);
    Route::delete('/customers/{customer}', [CustomerController::class, 'destroy']);
    Route::post('/customers/{customer}/erase', [CustomerController::class, 'erase']);
    Route::get('/customers/{customer}/records', [CustomerController::class, 'records']);
    Route::get('/customers/{customer}/whatsapp-templates', [WhatsAppController::class, 'templates']);

    Route::get('/measurement-templates', [MeasurementTemplateController::class, 'index']);
    Route::put('/measurement-templates/{slug}/fields', [MeasurementTemplateController::class, 'updateFields']);
    Route::get('/customers/{customer}/measurements', [MeasurementController::class, 'index']);
    Route::post('/customers/{customer}/measurements', [MeasurementController::class, 'store']);
    Route::get('/customers/{customer}/measurements/{measurement}', [MeasurementController::class, 'show']);

    Route::get('/customers/{customer}/jobs', [CustomerJobController::class, 'index']);
    Route::post('/customers/{customer}/jobs', [CustomerJobController::class, 'store']);
    Route::put('/customers/{customer}/jobs/{job}', [CustomerJobController::class, 'update']);
    Route::get('/customers/{customer}/jobs/{job}', [CustomerJobController::class, 'show']);
    Route::delete('/customers/{customer}/jobs/{job}', [CustomerJobController::class, 'destroy']);

    Route::get('/customers/{customer}/payments', [PaymentController::class, 'index']);
    Route::post('/customers/{customer}/payments', [PaymentController::class, 'store']);
    Route::get('/customers/{customer}/payments/{payment}/receipt', [ReceiptController::class, 'show']);
    Route::post('/customers/{customer}/payments/{payment}/receipt/email', [ReceiptController::class, 'email']);
    Route::delete('/customers/{customer}/payments/{payment}', [PaymentController::class, 'destroy']);

    Route::get('/expense-categories', [ExpenseCategoryController::class, 'index']);
    Route::get('/expenses', [ExpenseController::class, 'index']);
    Route::post('/expenses', [ExpenseController::class, 'store']);
    Route::delete('/expenses/{expense}', [ExpenseController::class, 'destroy']);

    Route::get('/finance/summary', [FinanceController::class, 'summary']);
    Route::get('/home', [HomeController::class, 'show']);
    Route::get('/jobs', [HomeController::class, 'jobs']);
    Route::get('/catalogue', [CatalogueController::class, 'index']);
    Route::post('/catalogue', [CatalogueController::class, 'store']);
    Route::post('/catalogue/extra', [CatalogueController::class, 'extra'])
        ->middleware('throttle:10,1');
    Route::get('/referral', [ReferralController::class, 'show']);
    Route::get('/catalogue/{catalogueItem}/image', [CatalogueController::class, 'image']);
    Route::delete('/catalogue/{catalogueItem}', [CatalogueController::class, 'destroy']);

    Route::middleware('admin')->prefix('admin')->group(function () {
        Route::get('/shops', [AdminShopController::class, 'index']);
        Route::post('/shops/{user}/suspend', [AdminShopController::class, 'suspend']);
        Route::post('/shops/{user}/unsuspend', [AdminShopController::class, 'unsuspend']);
        Route::put('/shops/{user}/state', [AdminShopController::class, 'updateState']);
        Route::put('/shops/{user}/subscription', [AdminShopController::class, 'updateSubscription']);
        Route::put('/shops/{user}/catalogue', [AdminShopController::class, 'updateCatalogue']);
        Route::put('/subscription-price', [AdminShopController::class, 'updateSubscriptionPrice']);
        Route::put('/catalogue-price', [AdminShopController::class, 'updateCataloguePrice']);
        Route::get('/referrals', [AdminReferralController::class, 'index']);
        Route::put('/referrals', [AdminReferralController::class, 'update']);
        Route::post('/referrals/shops/{reward}/reject', [AdminReferralController::class, 'rejectShop']);
        Route::post('/referrals/{reward}/approve', [AdminReferralController::class, 'approve']);
        Route::post('/referrals/{reward}/reject', [AdminReferralController::class, 'reject']);
        Route::post('/salespeople', [AdminReferralController::class, 'storeSalesperson']);
        Route::put('/salespeople/{salesperson}', [AdminReferralController::class, 'updateSalesperson']);
        Route::put('/shops/{user}/password', [AdminShopController::class, 'resetPassword']);
        Route::get('/shops/{user}/payments', [AdminPaymentController::class, 'forShop']);
        Route::get('/payments', [AdminPaymentController::class, 'index']);
        Route::get('/feedback', [AdminFeedbackController::class, 'index']);
        Route::get('/reviews', [AdminReviewController::class, 'index']);
        Route::put('/reviews/{shopReview}', [AdminReviewController::class, 'update']);

        Route::get('/email/dashboard', [AdminEmailController::class, 'dashboard']);
        Route::get('/email/segments', [AdminEmailController::class, 'segments']);
        Route::get('/email/automations', [AdminEmailController::class, 'automations']);
        Route::put('/email/automations/{kind}', [AdminEmailController::class, 'updateAutomation']);
        Route::get('/email/templates', [AdminEmailController::class, 'templates']);
        Route::put('/email/templates/{template}', [AdminEmailController::class, 'updateTemplate']);
        Route::post('/email/templates/{template}/test', [AdminEmailController::class, 'testTemplate'])
            ->middleware('throttle:10,1');
        Route::get('/email/campaigns', [AdminEmailController::class, 'campaigns']);
        Route::post('/email/campaigns', [AdminEmailController::class, 'storeCampaign']);
        Route::post('/email/campaigns/{campaign}/confirm', [AdminEmailController::class, 'confirmCampaign'])
            ->middleware('throttle:10,1');
        Route::post('/email/campaigns/{campaign}/cancel', [AdminEmailController::class, 'cancelCampaign']);
        Route::get('/email/logs', [AdminEmailController::class, 'logs']);
        Route::put('/email/shops/{user}/consent', [AdminEmailController::class, 'updateConsent']);
    });
});
