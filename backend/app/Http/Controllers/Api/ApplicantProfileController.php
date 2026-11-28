<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\StoreApplicantProfileRequest;
use App\Http\Requests\UpdateApplicantProfileRequest;
use App\Models\ApplicantProfile;
use App\Services\SafeImageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class ApplicantProfileController extends Controller
{
    /**
     * Get the authenticated user's profile
     */
    public function show(Request $request): JsonResponse
    {
        $user = $request->user();
        $profile = $user->applicantProfile;

        if (!$profile) {
            return response()->json([
                'message' => 'Profile not found. Please create your profile.',
                'profile' => null
            ], 404);
        }

        return response()->json([
            'profile' => $this->formatProfileResponse($profile)
        ], 200);
    }

    /**
     * Create a new applicant profile
     */
    public function store(StoreApplicantProfileRequest $request): JsonResponse
    {
        $user = $request->user();

        // Check if profile already exists
        if ($user->applicantProfile) {
            return response()->json([
                'message' => 'Profile already exists. Use update endpoint to modify.'
            ], 409);
        }

        $data = $request->validated();
        $data['user_id'] = $user->id;

        if (array_key_exists('phone', $data)) {
            $data['phone_number'] = $data['phone'] ?: null;
        } else {
            $data['phone_number'] = null;
        }

        // Handle photo upload
        if ($request->hasFile('photo')) {
            $data['profile_photo_path'] = $this->handlePhotoUpload($request->file('photo'), $user->id);
        }

        $profile = ApplicantProfile::create($data);

        if (!empty($data['phone_number']) && $user->phone !== $data['phone_number']) {
            $user->forceFill([
                'phone' => $data['phone_number'],
                'phone_verified_at' => null,
            ])->save();
        }

        return response()->json([
            'message' => 'Profile created successfully.',
            'profile' => $this->formatProfileResponse($profile)
        ], 201);
    }

    /**
     * Update the authenticated user's profile
     */
    public function update(UpdateApplicantProfileRequest $request): JsonResponse
    {
        $user = $request->user();
        $profile = $user->applicantProfile;

        if (!$profile) {
            return response()->json([
                'message' => 'Profile not found. Please create your profile first.'
            ], 404);
        }

        // Prevent modification if student's application has been approved by admin
        if ($user->applications()->where('current_status', 'approved')->exists()) {
            return response()->json([
                'message' => 'Profile cannot be edited after official admission approval. Please contact the Registrar Office for modifications.'
            ], 403);
        }

        $data = $request->validated();

        if (array_key_exists('phone', $data)) {
            $data['phone_number'] = $data['phone'] ?: null;
        }

        // Handle photo upload
        if ($request->hasFile('photo')) {
            // Delete old photo if exists
            if ($profile->profile_photo_path) {
                Storage::disk('public')->delete($profile->profile_photo_path);
            }
            $data['profile_photo_path'] = $this->handlePhotoUpload($request->file('photo'), $user->id);
        }

        $profile->update($data);

        if (array_key_exists('phone_number', $data) && $user->phone !== $data['phone_number']) {
            $user->forceFill([
                'phone' => $data['phone_number'],
                'phone_verified_at' => null,
            ])->save();
        }

        return response()->json([
            'message' => 'Profile updated successfully.',
            'profile' => $this->formatProfileResponse($profile)
        ], 200);
    }

    /**
     * Upload or update the authenticated user's profile photo
     */
    public function uploadPhoto(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'image', 'mimes:jpeg,jpg,png', 'max:2048', 'dimensions:min_width=200,min_height=200'],
        ], [
            'photo.required' => 'Please select a photo file to upload.',
            'photo.image' => 'The file must be an image.',
            'photo.mimes' => 'Only JPG, JPEG, and PNG images are allowed.',
            'photo.max' => 'The photo must not exceed 2MB.',
            'photo.dimensions' => 'The photo resolution is too low. Please upload a clear photo at least 200x200 pixels.',
        ]);

        $user = $request->user();
        $profile = $user->applicantProfile;

        // Prevent modification if student's application has been approved by admin
        if ($user->applications()->where('current_status', 'approved')->exists()) {
            return response()->json([
                'message' => 'Profile photo cannot be modified after official admission approval.'
            ], 403);
        }

        $path = $this->handlePhotoUpload($request->file('photo'), $user->id);

        if ($profile) {
            if ($profile->profile_photo_path) {
                Storage::disk('public')->delete($profile->profile_photo_path);
            }
            $profile->update(['profile_photo_path' => $path]);
        } else {
            $nameParts = explode(' ', trim($user->name ?? 'Applicant Student'));
            $profile = ApplicantProfile::create([
                'user_id' => $user->id,
                'first_name' => $nameParts[0] ?? 'Applicant',
                'father_name' => $nameParts[1] ?? 'Student',
                'grandfather_name' => $nameParts[2] ?? 'Candidate',
                'gender' => 'male',
                'date_of_birth' => '2004-01-01',
                'nationality' => 'Ethiopian',
                'region' => 'Oromia',
                'zone' => 'Kelem Wollega',
                'woreda' => 'Hawagalan',
                'kebele' => '01',
                'profile_photo_path' => $path,
            ]);
        }

        return response()->json([
            'message' => 'Profile photo uploaded successfully.',
            'profile' => $this->formatProfileResponse($profile->fresh()),
            'photo_url' => url(Storage::url($path)),
        ], 200);
    }

    /**
     * Delete the authenticated user's profile photo
     */
    public function deletePhoto(Request $request): JsonResponse
    {
        $user = $request->user();
        $profile = $user->applicantProfile;

        if (!$profile || !$profile->profile_photo_path) {
            return response()->json([
                'message' => 'No photo to delete.'
            ], 404);
        }

        // Delete the photo file
        Storage::disk('public')->delete($profile->profile_photo_path);

        // Update profile
        $profile->update(['profile_photo_path' => null]);

        return response()->json([
            'message' => 'Photo deleted successfully.'
        ], 200);
    }

    /**
     * Handle photo upload safely by validating binary pixels and stripping EXIF/metadata via GD.
     */
    private function handlePhotoUpload($file, $userId): string
    {
        $baseFilename = 'applicant_' . $userId . '_' . time();
        $result = app(SafeImageService::class)->sanitizeAndStore(
            $file,
            'applicant_photos',
            $baseFilename,
            200,
            200,
            'photo'
        );

        return $result['path'];
    }

    /**
     * Format profile response
     */
    private function formatProfileResponse(ApplicantProfile $profile): array
    {
        return [
            'id' => $profile->id,
            'first_name' => $profile->first_name,
            'local_first_name' => $profile->local_first_name,
            'father_name' => $profile->father_name,
            'local_father_name' => $profile->local_father_name,
            'grandfather_name' => $profile->grandfather_name,
            'local_grandfather_name' => $profile->local_grandfather_name,
            'full_name' => $profile->first_name . ' ' . $profile->father_name . ' ' . $profile->grandfather_name,
            'gender' => $profile->gender,
            'date_of_birth' => $profile->date_of_birth ? $profile->date_of_birth->format('Y-m-d') : null,
            'nationality' => $profile->nationality,
            'place_of_birth' => $profile->place_of_birth,
            'local_place_of_birth' => $profile->local_place_of_birth,
            'mother_tongue' => $profile->mother_tongue,
            'national_id_number' => $profile->national_id_number,
            'marital_status' => $profile->marital_status,
            'health_status' => $profile->health_status,
            'photo_url' => $profile->profile_photo_path ? url(Storage::url($profile->profile_photo_path)) : null,
            'phone' => $profile->phone_number,
            'email' => $profile->email ?: ($profile->user ? $profile->user->email : ''),
            'is_approved' => $profile->user ? $profile->user->applications()->where('current_status', 'approved')->exists() : false,
            'is_admitted' => $profile->user ? $profile->user->applications()->where('current_status', 'approved')->exists() : false,
            'address' => [
                'region' => $profile->region,
                'zone' => $profile->zone,
                'woreda' => $profile->woreda,
                'kebele' => $profile->kebele,
                'house_number' => $profile->house_number ?? '',
            ],
            'emergency_contact' => [
                'name' => $profile->emergency_contact_name,
                'phone' => $profile->emergency_contact_phone,
                'relationship' => $profile->emergency_contact_relationship,
            ],
            'created_at' => $profile->created_at,
            'updated_at' => $profile->updated_at,
        ];
    }
}
