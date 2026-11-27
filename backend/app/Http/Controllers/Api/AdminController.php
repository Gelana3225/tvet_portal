<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\AdmissionPeriod;
use App\Models\ApplicantProfile;
use App\Models\Application;
use App\Models\ApplicationStatusHistory;
use App\Models\Department;
use App\Models\Occupation;
use App\Models\QualificationLevel;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class AdminController extends Controller
{
    /**
     * Check if user is authorized as admin or registrar
     */
    private function authorizeStaff(Request $request)
    {
        $user = $request->user();
        if (!$user || (!$user->isAdmin() && !$user->isRegistrar())) {
            abort(403, 'Unauthorized. Staff access required.');
        }
        return $user;
    }

    /**
     * Dashboard statistics overview
     */
    public function stats(Request $request): JsonResponse
    {
        $this->authorizeStaff($request);

        // Exclude rejected applications from Admin Dashboard overview metrics and queue
        $totalApplications = Application::where('current_status', '!=', 'rejected')->count();
        $submittedCount = Application::where('current_status', 'submitted')->count();
        $underReviewCount = Application::where('current_status', 'under_review')->count();
        $approvedCount = Application::where('current_status', 'approved')->count();
        $rejectedCount = Application::where('current_status', 'rejected')->count();
        $correctionRequiredCount = Application::where('current_status', 'correction_required')->count();
        $draftCount = Application::where('current_status', 'draft')->count();

        $totalStudents = Student::count();
        $totalUsers = User::count();
        $totalApplicants = User::whereHas('role', function ($q) {
            $q->where('name', 'applicant');
        })->where(function ($q) {
            $q->whereDoesntHave('applications')
              ->orWhereHas('applications', fn($aq) => $aq->where('current_status', '!=', 'rejected'));
        })->count();

        $activePeriod = AdmissionPeriod::where('status', 'open')
            ->orderBy('opening_date', 'desc')
            ->first();

        // Real Department Capacity & Quotas
        $departmentsData = Department::where('is_active', true)->get()->map(function($dept) {
            $appsCount = Application::where('department_id', $dept->id)
                ->where('current_status', '!=', 'rejected')
                ->count();
            $admittedCount = Application::where('department_id', $dept->id)->where('current_status', 'approved')->count();
            $inReviewCount = Application::where('department_id', $dept->id)->whereIn('current_status', ['submitted', 'under_review'])->count();
            // Default baseline capacity of 100 seats per TVET department (Total college capacity: 500)
            $capacity = 100;
            $fulfillment = $capacity > 0 ? round(($admittedCount / $capacity) * 100, 1) : 0;
            return [
                'id' => $dept->id,
                'name' => $dept->name,
                'code' => $dept->code,
                'capacity' => $capacity,
                'applications_count' => $appsCount,
                'admitted_count' => $admittedCount,
                'in_review_count' => $inReviewCount,
                'fulfillment_percent' => $fulfillment,
            ];
        })->values();

        $totalCapacity = $departmentsData->sum('capacity') ?: 500;
        $overallFulfillment = $totalCapacity > 0 ? round(($approvedCount / $totalCapacity) * 100, 1) : 0;
        $admissionRate = $totalApplications > 0 ? round(($approvedCount / $totalApplications) * 100, 1) : 0;

        // Real Monthly Intake Trend (Last 6 months, excluding rejected applications)
        $monthlyTrend = [];
        $now = now();
        for ($i = 5; $i >= 0; $i--) {
            $date = $now->copy()->subMonths($i);
            $m = (int) $date->format('n');
            $y = (int) $date->format('Y');
            $mName = $date->format('M');
            $appCount = Application::whereYear('created_at', $y)
                ->whereMonth('created_at', $m)
                ->where('current_status', '!=', 'rejected')
                ->count();
            $admitted = Application::whereYear('created_at', $y)->whereMonth('created_at', $m)->where('current_status', 'approved')->count();
            $monthlyTrend[] = [
                'month' => $mName,
                'year' => $y,
                'applications' => $appCount,
                'admitted' => $admitted,
            ];
        }

        // Qualification Levels Breakdown (excluding rejected)
        $levelsData = QualificationLevel::all()->map(function($lvl) {
            return [
                'id' => $lvl->id,
                'name' => $lvl->name,
                'code' => $lvl->code,
                'count' => Application::where('qualification_level_id', $lvl->id)
                    ->where('current_status', '!=', 'rejected')
                    ->count(),
            ];
        });

        // Gender Distribution (excluding rejected-only applicants)
        $maleCount = ApplicantProfile::where('gender', 'male')
            ->where(function ($q) {
                $q->whereDoesntHave('user.applications')
                  ->orWhereHas('user.applications', fn($aq) => $aq->where('current_status', '!=', 'rejected'));
            })
            ->count();
        $femaleCount = ApplicantProfile::where('gender', 'female')
            ->where(function ($q) {
                $q->whereDoesntHave('user.applications')
                  ->orWhereHas('user.applications', fn($aq) => $aq->where('current_status', '!=', 'rejected'));
            })
            ->count();

        $recentApplications = Application::with(['user.applicantProfile', 'department', 'occupation', 'qualificationLevel', 'documents'])
            ->where('current_status', '!=', 'rejected')
            ->orderBy('created_at', 'desc')
            ->limit(6)
            ->get()
            ->map(function ($app) {
                $profile = $app->user ? $app->user->applicantProfile : null;
                $name = $profile && $profile->full_name
                    ? $profile->full_name
                    : ($app->user ? ($app->user->name ?: $app->user->email) : 'Unknown');

                $photoPath = $profile ? ($profile->profile_photo_path ?: $profile->photo_path) : null;
                if (!$photoPath && $app->documents) {
                    $photoDoc = $app->documents->first(function ($doc) {
                        if ($doc->document_type !== 'photo' || empty($doc->file_path)) {
                            return false;
                        }
                        $ext = strtolower(pathinfo($doc->file_path, PATHINFO_EXTENSION));
                        return in_array($ext, ['jpg', 'jpeg', 'png', 'webp', 'gif']);
                    });
                    if ($photoDoc) {
                        $photoPath = $photoDoc->file_path;
                    }
                }
                $photo = $photoPath ? url(Storage::url($photoPath)) : null;

                return [
                    'id' => $app->id,
                    'application_number' => $app->application_number,
                    'applicant_name' => $name,
                    'applicant_email' => $app->user ? $app->user->email : '',
                    'applicant_photo' => $photo,
                    'department' => $app->department ? $app->department->name : '-',
                    'occupation' => $app->occupation ? $app->occupation->name : '-',
                    'level' => $app->qualificationLevel ? $app->qualificationLevel->name : 'Level I',
                    'status' => $app->current_status,
                    'documents_count' => $app->documents ? $app->documents->count() : 0,
                    'submitted_at' => $app->submitted_at,
                    'created_at' => $app->created_at,
                ];
            });

        return response()->json([
            'stats' => [
                'total_applications' => $totalApplications,
                'submitted' => $submittedCount,
                'under_review' => $underReviewCount,
                'approved' => $approvedCount,
                'rejected' => $rejectedCount,
                'correction_required' => $correctionRequiredCount,
                'draft' => $draftCount,
                'total_students' => $totalStudents,
                'total_applicants' => $totalApplicants,
                'total_users' => $totalUsers,
                'total_capacity' => $totalCapacity,
                'overall_fulfillment' => $overallFulfillment,
                'admission_rate' => $admissionRate,
                'gender_distribution' => [
                    'male' => $maleCount,
                    'female' => $femaleCount,
                ],
                'departments' => $departmentsData,
                'qualification_levels' => $levelsData,
                'monthly_trend' => $monthlyTrend,
                'active_period' => $activePeriod ? [
                    'id' => $activePeriod->id,
                    'name' => $activePeriod->name,
                    'academic_year' => $activePeriod->academic_year,
                    'opening_date' => $activePeriod->opening_date,
                    'closing_date' => $activePeriod->closing_date,
                    'status' => $activePeriod->status,
                ] : null,
            ],
            'recent_applications' => $recentApplications,
        ], 200);
    }

    /**
     * List all applications with filtering
     */
    public function applications(Request $request): JsonResponse
    {
        $this->authorizeStaff($request);

        $query = Application::with([
            'user.applicantProfile',
            'department',
            'occupation',
            'qualificationLevel',
            'admissionPeriod',
        ]);

        if ($request->filled('status') && $request->status !== 'all') {
            $query->where('current_status', $request->status);
        }

        if ($request->filled('department_id')) {
            $query->where('department_id', $request->department_id);
        }

        if ($request->filled('admission_period_id')) {
            $query->where('admission_period_id', $request->admission_period_id);
        }

        if ($request->filled('search')) {
            $search = $request->search;
            $query->where(function ($q) use ($search) {
                $q->where('application_number', 'like', "%{$search}%")
                  ->orWhereHas('user', function ($uq) use ($search) {
                      $uq->where('email', 'like', "%{$search}%")
                         ->orWhereHas('applicantProfile', function ($pq) use ($search) {
                             $pq->where('first_name', 'like', "%{$search}%")
                                ->orWhere('father_name', 'like', "%{$search}%")
                                ->orWhere('grandfather_name', 'like', "%{$search}%");
                         });
                  });
            });
        }

        $applications = $query->orderBy('created_at', 'desc')->get();

        return response()->json([
            'applications' => $applications->map(function ($app) {
                $profile = $app->user ? $app->user->applicantProfile : null;
                return [
                    'id' => $app->id,
                    'application_number' => $app->application_number,
                    'status' => $app->current_status,
                    'applicant' => [
                        'id' => $app->user ? $app->user->id : null,
                        'email' => $app->user ? $app->user->email : '',
                        'full_name' => $profile ? $profile->full_name : ($app->user ? $app->user->email : 'N/A'),
                        'phone' => $profile ? $profile->phone_number : 'N/A',
                        'gender' => $profile ? $profile->gender : 'N/A',
                    ],
                    'department' => $app->department ? [
                        'id' => $app->department->id,
                        'name' => $app->department->name,
                        'code' => $app->department->code,
                    ] : null,
                    'occupation' => $app->occupation ? [
                        'id' => $app->occupation->id,
                        'name' => $app->occupation->name,
                        'code' => $app->occupation->code,
                    ] : null,
                    'qualification_level' => $app->qualificationLevel ? [
                        'id' => $app->qualificationLevel->id,
                        'name' => $app->qualificationLevel->name,
                    ] : null,
                    'admission_period' => $app->admissionPeriod ? [
                        'id' => $app->admissionPeriod->id,
                        'name' => $app->admissionPeriod->name,
                    ] : null,
                    'submitted_at' => $app->submitted_at,
                    'created_at' => $app->created_at,
                ];
            }),
        ], 200);
    }

    /**
     * Show single application details for review
     */
    public function applicationDetail(Request $request, $id): JsonResponse
    {
        $this->authorizeStaff($request);

        $application = Application::with([
            'user.applicantProfile',
            'department',
            'occupation',
            'qualificationLevel',
            'admissionPeriod',
            'documents',
            'statusHistories.changer',
            'reviewer',
            'student',
        ])->find($id);

        if (!$application) {
            return response()->json(['message' => 'Application not found.'], 404);
        }

        $profile = $application->user ? $application->user->applicantProfile : null;

        $photoPath = $profile ? ($profile->profile_photo_path ?: $profile->photo_path) : null;
        if (!$photoPath && $application->documents) {
            $photoDoc = $application->documents->firstWhere('document_type', 'photo');
            if ($photoDoc) {
                $photoPath = $photoDoc->file_path;
            }
        }
        $photoUrl = $photoPath ? url(Storage::url($photoPath)) : null;

        return response()->json([
            'application' => [
                'id' => $application->id,
                'application_number' => $application->application_number,
                'status' => $application->current_status,
                'declaration_accepted' => (bool)$application->declaration_accepted,
                'submitted_at' => $application->submitted_at,
                'reviewed_at' => $application->reviewed_at,
                'approval_notes' => $application->approval_notes,
                'rejection_reason' => $application->rejection_reason,
                'correction_notes' => $application->correction_notes,
                'reviewer' => $application->reviewer ? [
                    'id' => $application->reviewer->id,
                    'email' => $application->reviewer->email,
                ] : null,
                'applicant' => [
                    'id' => $application->user ? $application->user->id : null,
                    'email' => $application->user ? $application->user->email : '',
                    'profile' => $profile ? [
                        'full_name' => $profile->full_name,
                        'first_name' => $profile->first_name,
                        'father_name' => $profile->father_name,
                        'grandfather_name' => $profile->grandfather_name,
                        'gender' => $profile->gender,
                        'date_of_birth' => $profile->date_of_birth ? $profile->date_of_birth->format('Y-m-d') : null,
                        'nationality' => $profile->nationality,
                        'phone' => $profile->phone_number ?: $profile->phone,
                        'national_id_number' => $profile->national_id_number,
                        'mother_tongue' => $profile->mother_tongue,
                        'place_of_birth' => $profile->place_of_birth,
                        'marital_status' => $profile->marital_status,
                        'health_status' => $profile->health_status,
                        'photo_url' => $photoUrl,
                        'region' => $profile->region,
                        'zone' => $profile->zone,
                        'woreda' => $profile->woreda,
                        'kebele' => $profile->kebele,
                        'house_number' => $profile->house_number,
                        'emergency_contact_name' => $profile->emergency_contact_name,
                        'emergency_contact_phone' => $profile->emergency_contact_phone,
                        'emergency_contact_relationship' => $profile->emergency_contact_relationship,
                    ] : null,
                ],
                'program' => [
                    'admission_period' => $application->admissionPeriod ? [
                        'id' => $application->admissionPeriod->id,
                        'name' => $application->admissionPeriod->name,
                        'academic_year' => $application->admissionPeriod->academic_year,
                    ] : null,
                    'department' => $application->department ? [
                        'id' => $application->department->id,
                        'name' => $application->department->name,
                        'code' => $application->department->code,
                    ] : null,
                    'occupation' => $application->occupation ? [
                        'id' => $application->occupation->id,
                        'name' => $application->occupation->name,
                        'code' => $application->occupation->code,
                    ] : null,
                    'qualification_level' => $application->qualificationLevel ? [
                        'id' => $application->qualificationLevel->id,
                        'name' => $application->qualificationLevel->name,
                    ] : null,
                ],
                'qualifications' => [
                    'previous_school_name' => $application->previous_school_name ?: $application->previous_school,
                    'previous_school_address' => $application->previous_school_address,
                    'highest_education_level' => $application->highest_education_level,
                    'completion_year' => $application->completion_year,
                    'certificate_info' => $application->certificate_info,
                    'primary_school_name' => $application->primary_school_name,
                    'primary_school_start_year' => $application->primary_school_start_year,
                    'primary_school_end_year' => $application->primary_school_end_year,
                    'primary_school_woreda' => $application->primary_school_woreda,
                    'primary_school_kebele' => $application->primary_school_kebele,
                    'secondary_school_name' => $application->secondary_school_name,
                    'secondary_school_start_year' => $application->secondary_school_start_year,
                    'secondary_school_end_year' => $application->secondary_school_end_year,
                    'secondary_school_woreda' => $application->secondary_school_woreda,
                    'secondary_school_kebele' => $application->secondary_school_kebele,
                    'preparatory_school_name' => $application->preparatory_school_name,
                    'preparatory_school_start_year' => $application->preparatory_school_start_year,
                    'preparatory_school_end_year' => $application->preparatory_school_end_year,
                    'preparatory_school_woreda' => $application->preparatory_school_woreda,
                    'preparatory_school_kebele' => $application->preparatory_school_kebele,
                    'grade_10_result' => $application->grade_10_result,
                    'grade_12_result' => $application->grade_12_result,
                    'has_disability' => $application->has_disability,
                    'disability_description' => $application->disability_description,
                ],
                'documents' => $application->documents->map(function ($doc) {
                    return [
                        'id' => $doc->id,
                        'document_type' => $doc->document_type,
                        'file_name' => $doc->original_filename,
                        'file_url' => url(Storage::url($doc->file_path)),
                        'file_size' => $doc->file_size,
                        'is_verified' => $doc->is_verified,
                        'uploaded_at' => $doc->created_at,
                    ];
                }),
                'status_history' => $application->statusHistories->map(function ($h) {
                    return [
                        'id' => $h->id,
                        'previous_status' => $h->previous_status,
                        'new_status' => $h->new_status,
                        'notes' => $h->notes,
                        'changed_by' => $h->changer ? $h->changer->email : 'System',
                        'created_at' => $h->created_at,
                    ];
                }),
                'student' => $application->student ? [
                    'id' => $application->student->id,
                    'student_id' => $application->student->student_id,
                    'status' => $application->student->status,
                ] : null,
            ],
        ], 200);
    }

    /**
     * Update application status (review, approve, reject, request correction)
     */
    public function updateApplicationStatus(Request $request, $id): JsonResponse
    {
        $staff = $this->authorizeStaff($request);

        $request->validate([
            'status' => ['required', 'in:under_review,approved,rejected,correction_required'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'rejection_reason' => ['nullable', 'required_if:status,rejected', 'string', 'max:1000'],
            'correction_notes' => ['nullable', 'required_if:status,correction_required', 'string', 'max:1000'],
        ]);

        $application = Application::with('admissionPeriod')->find($id);

        if (!$application) {
            return response()->json(['message' => 'Application not found.'], 404);
        }

        $prevStatus = $application->current_status;
        $newStatus = $request->status;

        DB::beginTransaction();
        try {
            $updateData = [
                'current_status' => $newStatus,
                'reviewed_by' => $staff->id,
                'reviewed_at' => now(),
            ];

            if ($newStatus === 'approved') {
                $updateData['approval_notes'] = $request->notes;

                // Create official Student record if not already created
                if (!$application->student) {
                    $year = date('Y');
                    $maxStudent = Student::max('id') ?? 0;
                    $studentIdNumber = sprintf('HTC-%s-%04d', $year, $maxStudent + 1);

                    Student::create([
                        'student_id' => $studentIdNumber,
                        'application_id' => $application->id,
                        'user_id' => $application->user_id,
                        'department_id' => $application->department_id,
                        'occupation_id' => $application->occupation_id,
                        'qualification_level_id' => $application->qualification_level_id,
                        'enrollment_date' => now(),
                        'academic_year' => $application->admissionPeriod ? $application->admissionPeriod->academic_year : date('Y') . '/' . (date('Y') + 1),
                        'status' => 'active',
                        'approved_by' => $staff->id,
                        'approved_at' => now(),
                    ]);
                }
            } elseif ($newStatus === 'rejected') {
                $updateData['rejection_reason'] = $request->rejection_reason ?: $request->notes;
            } elseif ($newStatus === 'correction_required') {
                $updateData['correction_notes'] = $request->correction_notes ?: $request->notes;
            }

            $application->update($updateData);

            // Log history
            ApplicationStatusHistory::create([
                'application_id' => $application->id,
                'previous_status' => $prevStatus,
                'new_status' => $newStatus,
                'changed_by' => $staff->id,
                'notes' => $request->notes ?: ucfirst(str_replace('_', ' ', $newStatus)),
            ]);

            DB::commit();

            return response()->json([
                'message' => 'Application status updated to ' . str_replace('_', ' ', $newStatus) . ' successfully.',
                'status' => $newStatus,
            ], 200);

        } catch (\Exception $e) {
            DB::rollBack();
            return response()->json([
                'message' => 'Failed to update application status.',
                'error' => $e->getMessage(),
            ], 500);
        }
    }

    /**
     * List all students
     */
    public function students(Request $request): JsonResponse
    {
        $this->authorizeStaff($request);

        $students = Student::with([
            'user.applicantProfile',
            'department',
            'occupation',
            'qualificationLevel',
            'application.documents',
        ])->orderBy('created_at', 'desc')->get();

        return response()->json([
            'students' => $students->map(function ($s) {
                $profile = $s->user ? $s->user->applicantProfile : null;

                // Resolve full name:
                $fullName = '';
                if ($profile) {
                    $fullName = trim("{$profile->first_name} {$profile->father_name} {$profile->grandfather_name}");
                    if (empty($fullName) && !empty($profile->full_name)) {
                        $fullName = trim($profile->full_name);
                    }
                }
                if (empty($fullName) && $s->user) {
                    $fullName = $s->user->name ?: $s->user->email;
                }

                // Resolve photo URL
                $photoUrl = null;
                if ($profile && $profile->profile_photo_path) {
                    $photoUrl = url(Storage::url($profile->profile_photo_path));
                } elseif ($s->application) {
                    $photoDoc = $s->application->documents->firstWhere('document_type', 'photo');
                    if ($photoDoc && $photoDoc->file_path) {
                        $photoUrl = url(Storage::url($photoDoc->file_path));
                    }
                }

                // Resolve academic year start
                $yearPart = (int)substr($s->academic_year ?: date('Y'), 0, 4);
                if ($yearPart < 2000) {
                    $yearPart = (int)date('Y');
                }
                $expiryYear = $yearPart + 3;

                return [
                    'id' => $s->id,
                    'student_id' => $s->student_id,
                    'full_name' => $fullName ?: 'N/A',
                    'first_name' => $profile ? ($profile->first_name ?: '') : '',
                    'father_name' => $profile ? ($profile->father_name ?: '') : '',
                    'grandfather_name' => $profile ? ($profile->grandfather_name ?: '') : '',
                    'email' => $s->user ? $s->user->email : '',
                    'phone' => $profile ? ($profile->phone_number ?: ($s->user ? $s->user->phone : '')) : ($s->user ? $s->user->phone : ''),
                    'gender' => $profile && $profile->gender ? ucfirst($profile->gender) : 'Male',
                    'date_of_birth' => $profile && $profile->date_of_birth ? $profile->date_of_birth->format('d/m/Y') : '01/01/2000',
                    'nationality' => $profile ? ($profile->nationality ?: 'Ethiopian') : 'Ethiopian',
                    'region' => $profile ? ($profile->region ?: 'Oromia') : 'Oromia',
                    'zone' => $profile ? ($profile->zone ?: 'Kelem Wollega') : 'Kelem Wollega',
                    'woreda' => $profile ? ($profile->woreda ?: 'Hawa Gelan') : 'Hawa Gelan',
                    'kebele' => $profile ? ($profile->kebele ?: '01') : '01',
                    'house_number' => $profile ? ($profile->house_number ?: '') : '',
                    'emergency_contact_name' => $profile ? ($profile->emergency_contact_name ?: '') : '',
                    'emergency_contact_phone' => $profile ? ($profile->emergency_contact_phone ?: '') : '',
                    'emergency_contact_relationship' => $profile ? ($profile->emergency_contact_relationship ?: '') : '',
                    'department' => $s->department ? $s->department->name : '-',
                    'department_code' => $s->department ? $s->department->code : '',
                    'occupation' => $s->occupation ? $s->occupation->name : '-',
                    'occupation_code' => $s->occupation ? $s->occupation->code : '',
                    'qualification_level' => $s->qualificationLevel ? $s->qualificationLevel->name : '-',
                    'academic_year' => $s->academic_year ?: '2026/2027',
                    'enrollment_date' => $s->enrollment_date ? $s->enrollment_date->format('d/m/Y') : date('d/m/Y'),
                    'issue_date' => $s->approved_at ? $s->approved_at->format('d/m/Y') : ($s->created_at ? $s->created_at->format('d/m/Y') : date('d/m/Y')),
                    'expiry_date' => "30/06/{$expiryYear}",
                    'photo_url' => $photoUrl,
                    'status' => $s->status ?: 'active',
                ];
            }),
        ], 200);
    }

    /**
     * List all admission periods for admin management
     */
    public function admissionPeriods(Request $request): JsonResponse
    {
        $this->authorizeStaff($request);

        $periods = AdmissionPeriod::withCount('applications')
            ->orderBy('created_at', 'desc')
            ->get();

        return response()->json([
            'admission_periods' => $periods->map(function ($period) {
                return [
                    'id' => $period->id,
                    'name' => $period->name,
                    'academic_year' => $period->academic_year,
                    'opening_date' => $period->opening_date ? $period->opening_date->format('Y-m-d') : null,
                    'closing_date' => $period->closing_date ? $period->closing_date->format('Y-m-d') : null,
                    'status' => $period->status,
                    'description' => $period->description,
                    'applications_count' => $period->applications_count,
                    'is_active' => $period->isActive(),
                    'created_at' => $period->created_at,
                ];
            }),
        ], 200);
    }

    /**
     * Store admission period
     */
    public function storeAdmissionPeriod(Request $request): JsonResponse
    {
        $staff = $this->authorizeStaff($request);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'academic_year' => ['required', 'string', 'max:20'],
            'opening_date' => ['required', 'date'],
            'closing_date' => ['required', 'date', 'after:opening_date'],
            'status' => ['required', 'in:draft,open,closed'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        $data['created_by'] = $staff->id;

        $period = AdmissionPeriod::create($data);

        return response()->json([
            'message' => 'Admission period created successfully.',
            'admission_period' => $period,
        ], 201);
    }

    /**
     * Update admission period
     */
    public function updateAdmissionPeriod(Request $request, $id): JsonResponse
    {
        $this->authorizeStaff($request);

        $period = AdmissionPeriod::find($id);
        if (!$period) {
            return response()->json(['message' => 'Admission period not found.'], 404);
        }

        $data = $request->validate([
            'name' => ['sometimes', 'required', 'string', 'max:255'],
            'academic_year' => ['sometimes', 'required', 'string', 'max:20'],
            'opening_date' => ['sometimes', 'required', 'date'],
            'closing_date' => ['sometimes', 'required', 'date'],
            'status' => ['sometimes', 'required', 'in:draft,open,closed'],
            'description' => ['nullable', 'string', 'max:1000'],
        ]);

        $period->update($data);

        return response()->json([
            'message' => 'Admission period updated successfully.',
            'admission_period' => $period,
        ], 200);
    }
}
