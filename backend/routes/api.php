<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AdmissionPeriodController;
use App\Http\Controllers\Api\ApplicantProfileController;
use App\Http\Controllers\Api\ApplicationController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\DepartmentController;
use App\Http\Controllers\Api\OccupationController;
use App\Http\Controllers\Api\QualificationLevelController;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

// Public routes
Route::get('/health', function () {
    return response()->json([
        'status' => 'ok',
        'timestamp' => now()->toIso8601String(),
        'service' => 'Hawagalan TVET College API',
    ]);
});

// Authentication routes (public)
Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
    Route::post('/forgot-password', [AuthController::class, 'forgotPassword']);
    Route::post('/reset-password', [AuthController::class, 'resetPassword']);
    Route::post('/email/verify-token', [AuthController::class, 'verifyEmailByToken']);
});

// Public reference data
Route::prefix('reference')->group(function () {
    Route::get('/departments', [DepartmentController::class, 'index']);
    Route::get('/departments/{id}', [DepartmentController::class, 'show']);
    Route::get('/occupations', [OccupationController::class, 'index']);
    Route::get('/occupations/{id}', [OccupationController::class, 'show']);
    Route::get('/qualification-levels', [QualificationLevelController::class, 'index']);
    Route::get('/qualification-levels/{id}', [QualificationLevelController::class, 'show']);
    Route::get('/admission-periods', [AdmissionPeriodController::class, 'index']);
    Route::get('/admission-periods/active', [AdmissionPeriodController::class, 'active']);
    Route::get('/admission-periods/{id}', [AdmissionPeriodController::class, 'show']);
});

// Protected routes (require authentication)
Route::middleware(['auth:sanctum'])->group(function () {
    // Auth & Security routes
    Route::prefix('auth')->group(function () {
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::get('/user', [AuthController::class, 'user']);
        Route::post('/change-password', [AuthController::class, 'changePassword']);
        Route::post('/email/send-verification', [AuthController::class, 'sendEmailVerification']);
        Route::post('/email/verify', [AuthController::class, 'verifyEmail']);
        Route::post('/phone/send-verification', [AuthController::class, 'sendPhoneVerification']);
        Route::post('/phone/verify', [AuthController::class, 'verifyPhone']);
        Route::get('/login-history', [AuthController::class, 'loginHistory']);
        Route::get('/sessions', [AuthController::class, 'sessions']);
        Route::delete('/sessions/{tokenId}', [AuthController::class, 'revokeSession']);
        Route::post('/sessions/revoke-others', [AuthController::class, 'revokeOtherSessions']);
    });
    
    // Applicant profile routes
    Route::prefix('profile')->group(function () {
        Route::get('/', [ApplicantProfileController::class, 'show']);
        Route::post('/', [ApplicantProfileController::class, 'store']);
        Route::post('/photo', [ApplicantProfileController::class, 'uploadPhoto'])->middleware('throttle:20,1');
        Route::put('/', [ApplicantProfileController::class, 'update']);
        Route::delete('/photo', [ApplicantProfileController::class, 'deletePhoto']);
    });
    
    // Application routes
    Route::prefix('applications')->group(function () {
        Route::get('/', [ApplicationController::class, 'index']);
        Route::post('/', [ApplicationController::class, 'store']);
        Route::get('/{id}', [ApplicationController::class, 'show']);
        Route::put('/{id}', [ApplicationController::class, 'update']);
        Route::post('/{id}/submit', [ApplicationController::class, 'submit']);
        Route::post('/{id}/documents', [ApplicationController::class, 'uploadDocument'])->middleware('throttle:20,1');
        Route::delete('/{applicationId}/documents/{documentId}', [ApplicationController::class, 'deleteDocument']);
    });

    // Admin & Registrar routes
    Route::prefix('admin')->group(function () {
        Route::get('/stats', [AdminController::class, 'stats']);
        Route::get('/applications', [AdminController::class, 'applications']);
        Route::get('/applications/{id}', [AdminController::class, 'applicationDetail']);
        Route::post('/applications/{id}/status', [AdminController::class, 'updateApplicationStatus']);
        Route::get('/students', [AdminController::class, 'students']);
        Route::get('/admission-periods', [AdminController::class, 'admissionPeriods']);
        Route::post('/admission-periods', [AdminController::class, 'storeAdmissionPeriod']);
        Route::put('/admission-periods/{id}', [AdminController::class, 'updateAdmissionPeriod']);
    });
});
