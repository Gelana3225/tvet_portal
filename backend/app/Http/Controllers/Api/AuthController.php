<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\LoginRequest;
use App\Http\Requests\RegisterRequest;
use App\Models\AuditLog;
use App\Models\LoginHistory;
use App\Models\Role;
use App\Models\User;
use App\Models\VerificationCode;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    /**
     * Register a new applicant account
     */
    public function register(RegisterRequest $request): JsonResponse
    {
        $request->validate([
            'phone' => ['nullable', 'string', 'regex:/^(\+251|0)[79]\d{8}$/'],
        ], [
            'phone.regex' => 'Phone number must be a valid Ethiopian phone number (e.g., +251912345678 or 0912345678).',
        ]);

        // Get the applicant role
        $applicantRole = Role::where('name', 'applicant')->first();

        if (!$applicantRole) {
            Log::error('Applicant role not found');
            return response()->json([
                'message' => 'System configuration error. Please contact administrator.'
            ], 500);
        }

        // Create the user account
        $user = User::create([
            'email' => strtolower(trim($request->email)),
            'phone' => $request->phone ? trim($request->phone) : null,
            'password' => Hash::make($request->password),
            'role_id' => $applicantRole->id,
            'is_active' => true,
            'last_login_at' => now(),
        ]);

        Log::info('User created successfully', ['user_id' => $user->id]);

        // Log the user in (when session middleware is active) and create scoped token
        $remember = $request->boolean('remember', true);
        if ($request->hasSession()) {
            Auth::guard('web')->login($user, $remember);
        }

        $sessionData = $this->issueTokenAndLogHistory($user, $request, $remember);
        $verification = $this->issueVerificationCode($user, 'email', $user->email);

        $payload = [
            'message' => 'Registration successful. Please verify your email address.',
            'token' => $sessionData['plain_token'],
            'user' => $this->formatUserResponse($user->fresh()),
        ];

        if ($this->shouldExposeDevPreview() && !empty($verification['code'])) {
            $payload['dev_email_code'] = $verification['code'];
        }

        return response()->json($payload, 201);
    }

    /**
     * Login with email and password (rate-limited + login history + secure session tracking)
     */
    public function login(LoginRequest $request): JsonResponse
    {
        $email = strtolower(trim($request->email));
        $throttleKey = 'login:' . $email . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'message' => "Too many failed sign-in attempts. Please wait {$seconds} seconds before trying again."
            ], 429);
        }

        $user = User::where('email', $email)->first();

        // Verify credentials
        if (!$user || !Hash::check($request->password, $user->password)) {
            RateLimiter::hit($throttleKey, 60);

            $this->recordLoginHistory($user, $email, $request, 'failed', 'Invalid email or password');

            throw ValidationException::withMessages([
                'email' => ['The provided credentials are incorrect.'],
            ]);
        }

        // Check if user is active
        if (!$user->is_active) {
            $this->recordLoginHistory($user, $email, $request, 'failed', 'Account deactivated');
            return response()->json([
                'message' => 'Your account has been deactivated. Please contact administrator.'
            ], 403);
        }

        RateLimiter::clear($throttleKey);

        $remember = $request->boolean('remember', true);
        if ($request->hasSession()) {
            Auth::guard('web')->login($user, $remember);
        }

        $user->update(['last_login_at' => now()]);

        $sessionData = $this->issueTokenAndLogHistory($user, $request, $remember);

        return response()->json([
            'message' => 'Login successful.',
            'token' => $sessionData['plain_token'],
            'user' => $this->formatUserResponse($user),
        ], 200);
    }

    /**
     * Logout the authenticated session/token
     */
    public function logout(Request $request): JsonResponse
    {
        $user = $request->user();
        $sessionId = $request->hasSession() ? $request->session()->getId() : null;

        if ($user) {
            $token = $user->currentAccessToken();
            $tokenId = $token && isset($token->id) ? $token->id : null;

            if ($tokenId) {
                LoginHistory::where('user_id', $user->id)
                    ->where('token_id', $tokenId)
                    ->whereNull('logged_out_at')
                    ->update(['logged_out_at' => now()]);
            } elseif ($sessionId) {
                LoginHistory::where('user_id', $user->id)
                    ->where('session_id', $sessionId)
                    ->whereNull('logged_out_at')
                    ->update(['logged_out_at' => now()]);
            }

            if ($token && method_exists($token, 'delete')) {
                $token->delete();
            }
        }

        if ($request->hasSession()) {
            Auth::guard('web')->logout();
            $request->session()->invalidate();
            $request->session()->regenerateToken();
        }

        return response()->json([
            'message' => 'Logout successful.'
        ], 200);
    }

    /**
     * Get the authenticated user's information
     */
    public function user(Request $request): JsonResponse
    {
        $user = $request->user();

        if (!$user) {
            return response()->json([
                'message' => 'Unauthenticated.'
            ], 401);
        }

        return response()->json([
            'user' => $this->formatUserResponse($user),
        ], 200);
    }

    /**
     * Forgot password: issue reset token & 6-digit code
     */
    public function forgotPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email' => ['required', 'string', 'email'],
        ]);

        $email = strtolower(trim($request->email));
        $throttleKey = 'forgot:' . $email . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($throttleKey, 3)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'message' => "Please wait {$seconds} seconds before requesting another reset email."
            ], 429);
        }
        RateLimiter::hit($throttleKey, 60);

        $user = User::where('email', $email)->first();
        $devPreview = null;

        if ($user && $user->is_active) {
            $plainToken = Str::random(64);
            $code = (string) random_int(100000, 999999);

            DB::table('password_reset_tokens')->updateOrInsert(
                ['email' => $email],
                [
                    'token' => Hash::make($plainToken),
                    'code_hash' => Hash::make($code),
                    'created_at' => now(),
                ]
            );

            $frontendUrl = rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/');
            $resetUrl = "{$frontendUrl}/reset-password?token={$plainToken}&email=" . urlencode($email);

            $this->sendMailSafe(
                $email,
                'Hawa Gelan TVET College - Password Reset',
                "Hello,\n\nWe received a request to reset your password.\n\n" .
                "Your 6-digit reset code: {$code}\n" .
                "Or reset via link: {$resetUrl}\n\n" .
                "This code and link expire in 30 minutes. If you did not request this, please ignore this email.\n"
            );

            if ($this->shouldExposeDevPreview()) {
                $devPreview = [
                    'code' => $code,
                    'token' => $plainToken,
                    'reset_url' => $resetUrl,
                ];
            }
        }

        $response = [
            'message' => 'If an account matches that email address, password reset instructions have been sent.',
        ];
        if ($devPreview) {
            $response['dev_reset_preview'] = $devPreview;
        }

        return response()->json($response, 200);
    }

    /**
     * Reset password using token or 6-digit code, and revoke all existing sessions/tokens
     */
    public function resetPassword(Request $request): JsonResponse
    {
        $request->validate([
            'email' => ['required', 'string', 'email'],
            'token' => ['nullable', 'string', 'required_without:code'],
            'code' => ['nullable', 'string', 'required_without:token'],
            'password' => ['required', 'string', 'min:8', 'confirmed'],
        ], [
            'token.required_without' => 'Reset token or 6-digit verification code is required.',
            'code.required_without' => 'Reset code or token is required.',
            'password.min' => 'Password must be at least 8 characters.',
            'password.confirmed' => 'Password confirmation does not match.',
        ]);

        $email = strtolower(trim($request->email));
        $throttleKey = 'reset:' . $email . '|' . $request->ip();

        if (RateLimiter::tooManyAttempts($throttleKey, 5)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'message' => "Too many reset attempts. Please wait {$seconds} seconds."
            ], 429);
        }

        $record = DB::table('password_reset_tokens')->where('email', $email)->first();

        if (!$record || now()->subMinutes(30)->gt($record->created_at)) {
            RateLimiter::hit($throttleKey, 60);
            return response()->json([
                'message' => 'This password reset code or link is invalid or has expired.'
            ], 422);
        }

        $valid = false;
        if ($request->filled('token') && Hash::check($request->token, $record->token)) {
            $valid = true;
        } elseif ($request->filled('code') && !empty($record->code_hash) && Hash::check(trim($request->code), $record->code_hash)) {
            $valid = true;
        }

        if (!$valid) {
            RateLimiter::hit($throttleKey, 60);
            return response()->json([
                'message' => 'Invalid password reset code or token.'
            ], 422);
        }

        $user = User::where('email', $email)->first();
        if (!$user) {
            return response()->json(['message' => 'Account not found.'], 404);
        }

        $user->update([
            'password' => Hash::make($request->password),
        ]);

        // Revoke ALL active tokens and sessions across every device for security
        $user->tokens()->delete();
        DB::table('sessions')->where('user_id', $user->id)->delete();
        LoginHistory::where('user_id', $user->id)
            ->whereNull('logged_out_at')
            ->update(['logged_out_at' => now()]);

        DB::table('password_reset_tokens')->where('email', $email)->delete();
        RateLimiter::clear($throttleKey);

        $this->recordAudit($user, 'password_reset', $request);

        return response()->json([
            'message' => 'Your password has been reset successfully. All previous sessions were signed out. You can now sign in with your new password.'
        ], 200);
    }

    /**
     * Send or resend email verification code & link for authenticated user
     */
    public function sendEmailVerification(Request $request): JsonResponse
    {
        $user = $request->user();

        if ($user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Your email address is already verified.',
                'user' => $this->formatUserResponse($user),
            ], 200);
        }

        $throttleKey = 'send-email-verify:' . $user->id;
        if (RateLimiter::tooManyAttempts($throttleKey, 3)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'message' => "Please wait {$seconds} seconds before requesting another verification email."
            ], 429);
        }
        RateLimiter::hit($throttleKey, 60);

        $verification = $this->issueVerificationCode($user, 'email', $user->email);

        $payload = [
            'message' => "Verification code sent to {$user->email}.",
        ];
        if ($this->shouldExposeDevPreview()) {
            $payload['dev_code'] = $verification['code'];
            $payload['dev_verify_url'] = $verification['verify_url'];
        }

        return response()->json($payload, 200);
    }

    /**
     * Verify authenticated user's email using 6-digit code
     */
    public function verifyEmail(Request $request): JsonResponse
    {
        $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ], [
            'code.size' => 'Verification code must be exactly 6 digits.',
        ]);

        $user = $request->user();
        if ($user->hasVerifiedEmail()) {
            return response()->json([
                'message' => 'Your email address is already verified.',
                'user' => $this->formatUserResponse($user),
            ], 200);
        }

        $record = VerificationCode::where('user_id', $user->id)
            ->where('type', 'email')
            ->where('target', $user->email)
            ->whereNull('verified_at')
            ->orderByDesc('id')
            ->first();

        if (!$record || $record->expires_at->isPast()) {
            return response()->json([
                'message' => 'Verification code has expired. Please request a new code.'
            ], 422);
        }

        if ($record->attempts >= 5) {
            return response()->json([
                'message' => 'Too many invalid attempts. Please request a new verification code.'
            ], 429);
        }

        if (!Hash::check(trim($request->code), $record->code_hash)) {
            $record->increment('attempts');
            return response()->json([
                'message' => 'Invalid verification code.'
            ], 422);
        }

        $record->update(['verified_at' => now()]);
        $user->markEmailAsVerified();
        $this->recordAudit($user, 'email_verified', $request);

        return response()->json([
            'message' => 'Email address verified successfully!',
            'user' => $this->formatUserResponse($user->fresh()),
        ], 200);
    }

    /**
     * Verify email via signed link token (public endpoint)
     */
    public function verifyEmailByToken(Request $request): JsonResponse
    {
        $request->validate([
            'email' => ['required', 'string', 'email'],
            'token' => ['required', 'string'],
        ]);

        $email = strtolower(trim($request->email));
        $user = User::where('email', $email)->first();

        if (!$user) {
            return response()->json(['message' => 'Invalid verification link.'], 404);
        }

        if ($user->hasVerifiedEmail()) {
            return response()->json(['message' => 'Email address is already verified.'], 200);
        }

        $record = VerificationCode::where('user_id', $user->id)
            ->where('type', 'email')
            ->where('target', $email)
            ->whereNull('verified_at')
            ->orderByDesc('id')
            ->first();

        if (!$record || $record->expires_at->isPast() || empty($record->token_hash) || !Hash::check($request->token, $record->token_hash)) {
            return response()->json([
                'message' => 'Verification link is invalid or has expired.'
            ], 422);
        }

        $record->update(['verified_at' => now()]);
        $user->markEmailAsVerified();
        $this->recordAudit($user, 'email_verified_link', $request);

        return response()->json([
            'message' => 'Email address verified successfully!',
        ], 200);
    }

    /**
     * Optional phone verification: send 6-digit SMS OTP
     */
    public function sendPhoneVerification(Request $request): JsonResponse
    {
        $request->validate([
            'phone' => ['nullable', 'string', 'regex:/^(\+251|0)[79]\d{8}$/'],
        ], [
            'phone.regex' => 'Phone number must be a valid Ethiopian phone number (e.g., +251912345678 or 0912345678).',
        ]);

        $user = $request->user();
        $profile = $user->applicantProfile;
        $phone = trim($request->phone ?: ($user->phone ?: ($profile?->phone_number ?? '')));

        if (empty($phone)) {
            return response()->json([
                'message' => 'Please enter a valid Ethiopian phone number first.'
            ], 422);
        }

        if ($user->phone === $phone && $user->phone_verified_at) {
            return response()->json([
                'message' => 'This phone number is already verified.',
                'user' => $this->formatUserResponse($user),
            ], 200);
        }

        $throttleKey = 'send-phone-verify:' . $user->id;
        if (RateLimiter::tooManyAttempts($throttleKey, 3)) {
            $seconds = RateLimiter::availableIn($throttleKey);
            return response()->json([
                'message' => "Please wait {$seconds} seconds before requesting another OTP."
            ], 429);
        }
        RateLimiter::hit($throttleKey, 60);

        if ($user->phone !== $phone) {
            $user->forceFill([
                'phone' => $phone,
                'phone_verified_at' => null,
            ])->save();

            // Sync profile phone only when profile exists and is not yet admission-locked
            if ($profile && !$user->applications()->where('current_status', 'approved')->exists()) {
                $profile->update(['phone_number' => $phone]);
            }
        }

        $verification = $this->issueVerificationCode($user, 'phone', $phone);

        $payload = [
            'message' => "6-digit SMS verification code sent to {$phone}.",
            'user' => $this->formatUserResponse($user->fresh()),
        ];

        if ($this->shouldExposeDevPreview()) {
            $payload['dev_code'] = $verification['code'];
        }

        return response()->json($payload, 200);
    }

    /**
     * Verify phone number using 6-digit OTP
     */
    public function verifyPhone(Request $request): JsonResponse
    {
        $request->validate([
            'code' => ['required', 'string', 'size:6'],
        ], [
            'code.size' => 'OTP code must be exactly 6 digits.',
        ]);

        $user = $request->user();
        $phone = $user->phone ?: $user->applicantProfile?->phone_number;

        if (empty($phone)) {
            return response()->json([
                'message' => 'No phone number registered to verify.'
            ], 422);
        }

        $record = VerificationCode::where('user_id', $user->id)
            ->where('type', 'phone')
            ->where('target', $phone)
            ->whereNull('verified_at')
            ->orderByDesc('id')
            ->first();

        if (!$record || $record->expires_at->isPast()) {
            return response()->json([
                'message' => 'OTP code has expired. Please request a new code.'
            ], 422);
        }

        if ($record->attempts >= 5) {
            return response()->json([
                'message' => 'Too many invalid attempts. Please request a new OTP code.'
            ], 429);
        }

        if (!Hash::check(trim($request->code), $record->code_hash)) {
            $record->increment('attempts');
            return response()->json([
                'message' => 'Invalid OTP code.'
            ], 422);
        }

        $record->update(['verified_at' => now()]);
        $user->forceFill([
            'phone' => $phone,
            'phone_verified_at' => now(),
        ])->save();

        $this->recordAudit($user, 'phone_verified', $request);

        return response()->json([
            'message' => 'Phone number verified successfully!',
            'user' => $this->formatUserResponse($user->fresh()),
        ], 200);
    }

    /**
     * Change authenticated user's password (with current password verification & other-session revocation)
     */
    public function changePassword(Request $request): JsonResponse
    {
        $request->validate([
            'current_password' => ['required', 'string'],
            'password' => ['required', 'string', 'min:8', 'confirmed', 'different:current_password'],
            'revoke_other_sessions' => ['sometimes', 'boolean'],
        ], [
            'current_password.required' => 'Please enter your current password.',
            'password.min' => 'New password must be at least 8 characters.',
            'password.confirmed' => 'New password confirmation does not match.',
            'password.different' => 'New password must be different from your current password.',
        ]);

        $user = $request->user();

        if (!Hash::check($request->current_password, $user->password)) {
            return response()->json([
                'message' => 'The current password you entered is incorrect.'
            ], 422);
        }

        $user->update([
            'password' => Hash::make($request->password),
        ]);

        $revokedCount = 0;
        if ($request->boolean('revoke_other_sessions', true)) {
            $revokedCount = $this->revokeAllOtherSessionsForUser($user, $request);
        }

        $this->recordAudit($user, 'password_changed', $request);

        return response()->json([
            'message' => $revokedCount > 0
                ? "Password updated successfully. {$revokedCount} other session(s) signed out."
                : 'Password updated successfully.',
            'revoked_sessions_count' => $revokedCount,
        ], 200);
    }

    /**
     * Get recent login history for authenticated user
     */
    public function loginHistory(Request $request): JsonResponse
    {
        $user = $request->user();
        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken && isset($currentToken->id) ? $currentToken->id : null;
        $currentSessionId = $request->hasSession() ? $request->session()->getId() : null;

        $history = LoginHistory::where('user_id', $user->id)
            ->orderByDesc('logged_in_at')
            ->limit(25)
            ->get()
            ->map(function ($entry) use ($currentTokenId, $currentSessionId) {
                $isCurrent = ($currentTokenId && $entry->token_id === $currentTokenId)
                    || ($currentSessionId && $entry->session_id === $currentSessionId);

                return [
                    'id' => $entry->id,
                    'status' => $entry->status,
                    'failure_reason' => $entry->failure_reason,
                    'ip_address' => $entry->ip_address,
                    'device_name' => $entry->device_name ?: 'Unknown Device',
                    'browser' => $entry->browser,
                    'platform' => $entry->platform,
                    'remember_me' => $entry->remember_me,
                    'is_current' => $isCurrent && is_null($entry->logged_out_at),
                    'logged_in_at' => $entry->logged_in_at?->toIso8601String(),
                    'logged_out_at' => $entry->logged_out_at?->toIso8601String(),
                ];
            });

        return response()->json([
            'login_history' => $history,
        ], 200);
    }

    /**
     * List active sessions/devices (Sanctum personal access tokens)
     */
    public function sessions(Request $request): JsonResponse
    {
        $user = $request->user();

        // Purge expired tokens first so active sessions list stays accurate
        $user->tokens()->whereNotNull('expires_at')->where('expires_at', '<=', now())->delete();

        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken && isset($currentToken->id) ? $currentToken->id : null;
        $currentSessionId = $request->hasSession() ? $request->session()->getId() : null;

        $sessions = $user->tokens()
            ->orderByDesc('last_used_at')
            ->orderByDesc('created_at')
            ->get()
            ->map(function ($token) use ($currentTokenId, $currentSessionId) {
                $isCurrent = ($currentTokenId && $token->id === $currentTokenId)
                    || ($currentSessionId && $token->session_id && $token->session_id === $currentSessionId);

                return [
                    'id' => $token->id,
                    'device_name' => $token->device_name ?: ($token->name ?: 'Browser Session'),
                    'ip_address' => $token->ip_address ?: 'Unknown IP',
                    'user_agent' => $token->user_agent,
                    'is_current' => $isCurrent,
                    'last_used_at' => ($token->last_used_at ?? $token->created_at)?->toIso8601String(),
                    'expires_at' => $token->expires_at?->toIso8601String(),
                    'created_at' => $token->created_at?->toIso8601String(),
                ];
            });

        return response()->json([
            'sessions' => $sessions,
        ], 200);
    }

    /**
     * Revoke a specific active session/token owned by the user
     */
    public function revokeSession(Request $request, int $tokenId): JsonResponse
    {
        $user = $request->user();
        $token = $user->tokens()->where('id', $tokenId)->first();

        if (!$token) {
            return response()->json(['message' => 'Session not found.'], 404);
        }

        $currentToken = $user->currentAccessToken();
        $isCurrent = $currentToken && isset($currentToken->id) && $currentToken->id === $token->id;

        if ($isCurrent) {
            return response()->json([
                'message' => 'Use Sign Out to terminate your current active session.'
            ], 422);
        }

        LoginHistory::where('user_id', $user->id)
            ->where('token_id', $token->id)
            ->whereNull('logged_out_at')
            ->update(['logged_out_at' => now()]);

        if (!empty($token->session_id)) {
            DB::table('sessions')
                ->where('user_id', $user->id)
                ->where('id', $token->session_id)
                ->delete();
        }

        $token->delete();
        $this->recordAudit($user, 'session_revoked', $request, ['revoked_token_id' => $tokenId]);

        return response()->json([
            'message' => 'Session signed out successfully.'
        ], 200);
    }

    /**
     * Sign out all other devices/sessions except the current one
     */
    public function revokeOtherSessions(Request $request): JsonResponse
    {
        $user = $request->user();
        $revokedCount = $this->revokeAllOtherSessionsForUser($user, $request);
        $this->recordAudit($user, 'other_sessions_revoked', $request, ['count' => $revokedCount]);

        return response()->json([
            'message' => $revokedCount > 0
                ? "Signed out {$revokedCount} other active session(s)."
                : 'No other active sessions found.',
            'revoked_count' => $revokedCount,
        ], 200);
    }

    /**
     * Helper: issue Sanctum token with explicit expiration & metadata, plus record login history
     */
    private function issueTokenAndLogHistory(User $user, Request $request, bool $remember): array
    {
        $uaInfo = $this->parseUserAgent($request->userAgent());
        $expiresAt = $remember
            ? now()->addDays(14)
            : now()->addMinutes((int) config('session.lifetime', 120));

        $newToken = $user->createToken($uaInfo['device_name'], ['*'], $expiresAt);
        $accessToken = $newToken->accessToken;
        $sessionId = $request->hasSession() ? $request->session()->getId() : null;

        DB::table('personal_access_tokens')
            ->where('id', $accessToken->id)
            ->update([
                'ip_address' => $request->ip(),
                'user_agent' => substr((string) $request->userAgent(), 0, 500),
                'device_name' => $uaInfo['device_name'],
                'session_id' => $sessionId,
            ]);

        $this->recordLoginHistory(
            $user,
            $user->email,
            $request,
            'success',
            null,
            $accessToken->id,
            $sessionId,
            $remember,
            $uaInfo
        );

        return [
            'plain_token' => $newToken->plainTextToken,
            'token_id' => $accessToken->id,
        ];
    }

    /**
     * Helper: revoke all tokens/sessions except current
     */
    private function revokeAllOtherSessionsForUser(User $user, Request $request): int
    {
        $currentToken = $user->currentAccessToken();
        $currentTokenId = $currentToken && isset($currentToken->id) ? $currentToken->id : null;
        $currentSessionId = $request->hasSession() ? $request->session()->getId() : null;

        $otherTokensQuery = $user->tokens();
        if ($currentTokenId) {
            $otherTokensQuery->where('id', '!=', $currentTokenId);
        }

        $otherTokenIds = $otherTokensQuery->pluck('id')->all();
        $revokedCount = count($otherTokenIds);

        if ($revokedCount > 0) {
            LoginHistory::where('user_id', $user->id)
                ->whereIn('token_id', $otherTokenIds)
                ->whereNull('logged_out_at')
                ->update(['logged_out_at' => now()]);

            $user->tokens()->whereIn('id', $otherTokenIds)->delete();
        }

        $sessionQuery = DB::table('sessions')->where('user_id', $user->id);
        if ($currentSessionId) {
            $sessionQuery->where('id', '!=', $currentSessionId);
        }
        $sessionQuery->delete();

        return $revokedCount;
    }

    /**
     * Helper: generate & dispatch 6-digit verification code (email or phone)
     */
    private function issueVerificationCode(User $user, string $type, string $target): array
    {
        $code = (string) random_int(100000, 999999);
        $plainToken = $type === 'email' ? Str::random(64) : null;

        VerificationCode::create([
            'user_id' => $user->id,
            'type' => $type,
            'target' => $target,
            'code_hash' => Hash::make($code),
            'token_hash' => $plainToken ? Hash::make($plainToken) : null,
            'attempts' => 0,
            'expires_at' => now()->addMinutes(15),
            'created_at' => now(),
        ]);

        $verifyUrl = null;
        if ($type === 'email') {
            $frontendUrl = rtrim(env('FRONTEND_URL', 'http://localhost:5173'), '/');
            $verifyUrl = "{$frontendUrl}/verify-email?token={$plainToken}&email=" . urlencode($target);

            $this->sendMailSafe(
                $target,
                'Hawa Gelan TVET College - Verify Your Email',
                "Hello,\n\nYour 6-digit email verification code is: {$code}\n" .
                "Or click this link to verify: {$verifyUrl}\n\n" .
                "This code expires in 15 minutes.\n"
            );
        } else {
            Log::info("[SMS OTP] Phone verification code {$code} sent to {$target} for user #{$user->id}");
        }

        return [
            'code' => $code,
            'verify_url' => $verifyUrl,
        ];
    }

    private function sendMailSafe(string $to, string $subject, string $body): void
    {
        try {
            Mail::raw($body, function ($message) use ($to, $subject) {
                $message->to($to)->subject($subject);
            });
        } catch (\Throwable $e) {
            Log::warning('Mail dispatch fallback to log: ' . $e->getMessage(), ['to' => $to, 'subject' => $subject]);
        }
    }

    private function shouldExposeDevPreview(): bool
    {
        return app()->isLocal() && config('mail.default') === 'log';
    }

    private function recordLoginHistory(
        ?User $user,
        string $email,
        Request $request,
        string $status,
        ?string $failureReason = null,
        ?int $tokenId = null,
        ?string $sessionId = null,
        bool $rememberMe = false,
        ?array $uaInfo = null
    ): void {
        $ua = $uaInfo ?? $this->parseUserAgent($request->userAgent());

        LoginHistory::create([
            'user_id' => $user?->id,
            'email' => $email,
            'status' => $status,
            'failure_reason' => $failureReason,
            'ip_address' => $request->ip(),
            'user_agent' => substr((string) $request->userAgent(), 0, 500),
            'device_name' => $ua['device_name'],
            'browser' => $ua['browser'],
            'platform' => $ua['platform'],
            'token_id' => $tokenId,
            'session_id' => $sessionId,
            'remember_me' => $rememberMe,
            'logged_in_at' => now(),
        ]);
    }

    private function recordAudit(User $user, string $action, Request $request, array $extra = []): void
    {
        try {
            AuditLog::create([
                'user_id' => $user->id,
                'action' => $action,
                'auditable_type' => User::class,
                'auditable_id' => $user->id,
                'new_values' => $extra ?: null,
                'ip_address' => $request->ip(),
                'user_agent' => substr((string) $request->userAgent(), 0, 500),
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('Audit log failed: ' . $e->getMessage());
        }
    }

    private function parseUserAgent(?string $userAgent): array
    {
        $ua = $userAgent ?? '';
        $browser = 'Browser';
        $platform = 'Unknown OS';

        if (stripos($ua, 'Edg') !== false) {
            $browser = 'Microsoft Edge';
        } elseif (stripos($ua, 'Chrome') !== false && stripos($ua, 'Chromium') === false) {
            $browser = 'Chrome';
        } elseif (stripos($ua, 'Firefox') !== false) {
            $browser = 'Firefox';
        } elseif (stripos($ua, 'Safari') !== false && stripos($ua, 'Chrome') === false) {
            $browser = 'Safari';
        } elseif (stripos($ua, 'Postman') !== false || stripos($ua, 'curl') !== false) {
            $browser = 'API Client';
        }

        if (stripos($ua, 'Windows') !== false) {
            $platform = 'Windows';
        } elseif (stripos($ua, 'iPhone') !== false || stripos($ua, 'iPad') !== false) {
            $platform = 'iOS';
        } elseif (stripos($ua, 'Android') !== false) {
            $platform = 'Android';
        } elseif (stripos($ua, 'Mac OS') !== false || stripos($ua, 'Macintosh') !== false) {
            $platform = 'macOS';
        } elseif (stripos($ua, 'Linux') !== false) {
            $platform = 'Linux';
        }

        return [
            'browser' => $browser,
            'platform' => $platform,
            'device_name' => $platform !== 'Unknown OS' ? "{$browser} on {$platform}" : $browser,
        ];
    }

    /**
     * Format user response with profile metadata, verification flags, and photo URL
     */
    private function formatUserResponse(User $user): array
    {
        $photoUrl = null;
        $profile = $user->applicantProfile;
        if ($profile && $profile->profile_photo_path) {
            $photoUrl = url(Storage::url($profile->profile_photo_path));
        }

        $displayName = $user->name;
        if ($profile && !empty($profile->first_name)) {
            $displayName = trim($profile->first_name . ' ' . $profile->father_name);
        }

        $phone = $user->phone ?: ($profile ? $profile->phone_number : null);

        return [
            'id' => $user->id,
            'name' => $displayName ?: ($user->email ? explode('@', $user->email)[0] : 'User'),
            'email' => $user->email,
            'email_verified' => (bool) $user->email_verified_at,
            'email_verified_at' => $user->email_verified_at,
            'phone' => $phone,
            'phone_verified' => (bool) $user->phone_verified_at,
            'phone_verified_at' => $user->phone_verified_at,
            'role' => $user->role ? $user->role->name : 'applicant',
            'is_active' => $user->is_active,
            'photo_url' => $photoUrl,
            'last_login_at' => $user->last_login_at,
        ];
    }
}
