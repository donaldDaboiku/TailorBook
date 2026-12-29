<?php

return [

    /*
    |--------------------------------------------------------------------------
    | Third Party Services
    |--------------------------------------------------------------------------
    |
    | This file is for storing the credentials for third party services such
    | as Resend, Postmark, AWS, and more. This file provides the de facto
    | location for this type of information, allowing packages to have
    | a conventional file to locate the various service credentials.
    |
    */

    'postmark' => [
        'key' => env('POSTMARK_API_KEY'),
    ],

    'resend' => [
        'key' => env('RESEND_API_KEY'),
    ],

    'ses' => [
        'key' => env('AWS_ACCESS_KEY_ID'),
        'secret' => env('AWS_SECRET_ACCESS_KEY'),
        'region' => env('AWS_DEFAULT_REGION', 'us-east-1'),
    ],

    'slack' => [
        'notifications' => [
            'bot_user_oauth_token' => env('SLACK_BOT_USER_OAUTH_TOKEN'),
            'channel' => env('SLACK_BOT_USER_DEFAULT_CHANNEL'),
        ],
    ],

    'support' => [
        'email' => env('SUPPORT_EMAIL') ?: 'gitsystemng@gmail.com',
        'phone' => env('SUPPORT_PHONE') ?: '08100197402',
        'whatsapp' => env('SUPPORT_WHATSAPP') ?: '08100197402',
        'instagram' => env('SOCIAL_INSTAGRAM') ?: 'https://www.instagram.com/gitsystemng/',
        'facebook' => env('SOCIAL_FACEBOOK') ?: 'https://www.facebook.com/gitsystemng',
        'tiktok' => env('SOCIAL_TIKTOK') ?: 'https://www.tiktok.com/@gitsystemng',
        'x' => env('SOCIAL_X') ?: 'https://x.com/gitsystemng',
    ],

    'paystack' => [
        'secret_key' => env('PAYSTACK_SECRET_KEY'),
        'public_key' => env('PAYSTACK_PUBLIC_KEY'),
        'plan_amount' => (int) env('PAYSTACK_PLAN_AMOUNT', 500000),
        'plan_days' => (int) env('PAYSTACK_PLAN_DAYS', 30),
        'trial_days' => (int) env('TRIAL_DAYS', 7),
        'plan_label' => env('PAYSTACK_PLAN_LABEL', 'Monthly shop plan'),
        // Defaults to 10 months' price for a year (2 months free).
        'yearly_amount' => (int) env('PAYSTACK_YEARLY_AMOUNT') ?: 10 * (int) env('PAYSTACK_PLAN_AMOUNT', 500000),
        'yearly_days' => (int) env('PAYSTACK_YEARLY_DAYS') ?: 365,
        'catalogue_free' => 40,
        'catalogue_pack' => 10,
        'catalogue_pack_amount' => 100000,
        'callback_url' => rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/').'/?billing=1',
    ],

    'demo' => [
        'email' => env('DEMO_ACCOUNT_EMAIL'),
        'password' => env('DEMO_ACCOUNT_PASSWORD'),
    ],

    'slip_ocr' => [
        'driver' => env('SLIP_OCR_DRIVER', 'openai'),
        'api_key' => env('SLIP_OCR_API_KEY', env('OPENAI_API_KEY')),
        'base_url' => rtrim((string) env('SLIP_OCR_BASE_URL', 'https://api.openai.com/v1'), '/'),
        'model' => env('SLIP_OCR_MODEL', 'gpt-4o-mini'),
        'transcribe_model' => env('SLIP_OCR_TRANSCRIBE_MODEL', 'gpt-4o-mini-transcribe'),
        'timeout' => (int) env('SLIP_OCR_TIMEOUT', 60),
        // AI reads per shop per day. Caps the bill until credits exist.
        'daily_limit' => (int) env('SLIP_OCR_DAILY_LIMIT', 100),
    ],

];
