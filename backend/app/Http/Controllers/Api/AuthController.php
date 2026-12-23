<?php

namespace App\Http\Controllers\Api;

use App\Enums\MeasurementUnit;
use App\Enums\SubscriptionStatus;
use App\Enums\UserRole;
use App\Http\Controllers\Controller;
use App\Http\Requests\Auth\DeleteAccountRequest;
use App\Http\Requests\Auth\ForgotPasswordRequest;
use App\Http\Requests\Auth\LoginRequest;
use App\Http\Requests\Auth\RegisterRequest;
use App\Http\Requests\Auth\ResetPasswordRequest;
use App\Http\Requests\Auth\UpdateProfileRequest;
use App\Http\Resources\UserResource;
use App\Models\Business;
use App\Models\User;
use App\Services\DeleteAccount;
use App\Services\Referrals;
use App\Services\ShopNotices;
use Illuminate\Auth\Events\PasswordReset;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Password;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Laravel\Sanctum\PersonalAccessToken;

class AuthController extends Controller
{
    public function register(RegisterRequest $request): JsonResponse
    {
        $data = $request->validated();
        $phone = $data['phone'];
        $referrals = app(Referrals::class);
        $referrer = $referrals->resolve($data['invite_code'] ?? null);

        $user = DB::transaction(function () use ($data, $phone, $referrals, $referrer) {
            $user = User::query()->create([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'role' => UserRole::Tailor,
                'subscription_status' => SubscriptionStatus::Free,
                'subscribed_until' => now()->addDays((int) config('services.paystack.trial_days'))->toDateString(),
            ]);

            $business = Business::query()->create([
                'user_id' => $user->id,
                'name' => $data['business_name'],
                'phone' => $phone,
                'whatsapp_phone' => $phone,
                'country' => strtoupper($data['country']),
                'state' => $data['state'],
                'measurement_unit' => MeasurementUnit::from($data['measurement_unit']),
                'currency' => strtoupper($data['currency']),
            ]);

            $referrals->assign($business, $referrer);
            $referrals->ensureCode($business);
            $referrals->noteSignup($business);
            $user->forceFill([
                'privacy_accepted_at' => now(),
                'marketing_consent_at' => ! empty($data['marketing_consent']) ? now() : null,
            ])->save();

            return $user->load('business');
        });

        $user->forceFill(['last_login_at' => now()])->save();
        $token = $user->createToken('phone')->plainTextToken;
        $user = $user->fresh()->load('business');
        app(ShopNotices::class)->welcomeTrial($user);

        return response()->json([
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => UserResource::make($user),
        ], 201);
    }

    public function login(LoginRequest $request): JsonResponse
    {
        $credentials = $request->validated();

        $user = User::query()->where('email', $credentials['email'])->first();

        if (! $user || ! Hash::check($credentials['password'], $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Those login details are wrong.'],
            ]);
        }

        if ($user->isSuspended()) {
            throw ValidationException::withMessages([
                'email' => ['This account is suspended. Contact support.'],
            ]);
        }

        // Expired shops may still sign in so they can renew via Paystack.

        $user->forceFill(['last_login_at' => now()])->save();
        $user->load('business');
        $token = $user->createToken('phone')->plainTextToken;

        return response()->json([
            'token' => $token,
            'token_type' => 'Bearer',
            'user' => UserResource::make($user),
        ]);
    }

    public function me(Request $request): UserResource
    {
        return UserResource::make($request->user()->load('business'));
    }

    public function updateProfile(UpdateProfileRequest $request): UserResource
    {
        $user = $request->user();
        $data = $request->validated();

        $user->update([
            'name' => $data['name'],
            'email' => $data['email'],
        ]);

        if (array_key_exists('marketing_consent', $data) && (bool) $data['marketing_consent'] !== $user->allowsMarketingEmail()) {
            $user->setMarketingConsent((bool) $data['marketing_consent']);
        }

        return UserResource::make($user->fresh()->load('business'));
    }

    public function logout(Request $request): JsonResponse
    {
        $token = $request->user()->currentAccessToken();

        if ($token instanceof PersonalAccessToken) {
            $token->delete();
        }

        return response()->json([
            'message' => 'Signed out.',
        ]);
    }

    public function destroy(DeleteAccountRequest $request): JsonResponse
    {
        DeleteAccount::run($request->user());

        return response()->json([
            'message' => 'Account deleted.',
        ]);
    }

    public function forgotPassword(ForgotPasswordRequest $request): JsonResponse
    {
        // Always the same message so emails cannot be probed.
        // Missing emails still call sendResetLink; Laravel returns INVALID_USER and does not mail.
        // Demo accounts are skipped so the sample login cannot be reset.
        $user = User::query()->where('email', $request->validated('email'))->first();

        if (! $user?->isDemoAccount()) {
            Password::sendResetLink($request->only('email'));
        }

        return response()->json([
            'message' => 'If that email is registered, a reset link was sent.',
        ]);
    }

    public function resetPassword(ResetPasswordRequest $request): JsonResponse
    {
        $status = Password::reset(
            $request->only('email', 'password', 'password_confirmation', 'token'),
            function (User $user, string $password) {
                if ($user->isDemoAccount()) {
                    throw ValidationException::withMessages([
                        'email' => ['Demo account passwords cannot be changed.'],
                    ]);
                }

                $user->forceFill([
                    'password' => $password,
                    'remember_token' => Str::random(60),
                ])->save();

                $user->tokens()->delete();

                event(new PasswordReset($user));
            },
        );

        if ($status !== Password::PASSWORD_RESET) {
            throw ValidationException::withMessages([
                'email' => [__($status)],
            ]);
        }

        return response()->json([
            'message' => 'Password updated. You can sign in now.',
        ]);
    }
}
