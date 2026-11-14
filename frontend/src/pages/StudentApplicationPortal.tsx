import React, { useState, useEffect } from 'react';
import { useParams, Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { applicationApi, profileApi, referenceApi } from '../services/api';
import DocumentPreviewModal from '../components/DocumentPreviewModal';
import { resolvePhotoUrl } from '../components/StudentIDCardModal';

const MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB Limit
const MAX_FILE_SIZE_LABEL = '2 MB';

type TabKey = 'personal' | 'program' | 'education' | 'emergency' | 'documents' | 'agreement' | 'help';

const StudentApplicationPortal: React.FC = () => {
  const { user } = useAuth();
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();

  const [activeTab, setActiveTab] = useState<TabKey>(() => {
    const tabParam = searchParams.get('tab') as TabKey;
    const validTabs: TabKey[] = ['personal', 'program', 'education', 'emergency', 'documents', 'agreement', 'help'];
    return validTabs.includes(tabParam) ? tabParam : 'personal';
  });

  useEffect(() => {
    const tabParam = searchParams.get('tab') as TabKey;
    const validTabs: TabKey[] = ['personal', 'program', 'education', 'emergency', 'documents', 'agreement', 'help'];
    if (tabParam && validTabs.includes(tabParam) && tabParam !== activeTab) {
      setActiveTab(tabParam);
    }
  }, [searchParams]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Reference data
  const [departments, setDepartments] = useState<any[]>([]);
  const [occupations, setOccupations] = useState<any[]>([]);
  const [qualificationLevels, setQualificationLevels] = useState<any[]>([]);
  const [admissionPeriods, setAdmissionPeriods] = useState<any[]>([]);
  const [activePeriod, setActivePeriod] = useState<any>(null);

  // Profile Form Data (Personal, Address, Emergency)
  const [profile, setProfile] = useState<any>(null);
  const [profileData, setProfileData] = useState({
    first_name: '',
    local_first_name: '',
    father_name: '',
    local_father_name: '',
    grandfather_name: '',
    local_grandfather_name: '',
    gender: 'male',
    date_of_birth: '2004-01-01',
    nationality: 'Ethiopian',
    place_of_birth: '',
    local_place_of_birth: '',
    mother_tongue: 'Afaan Oromo',
    national_id_number: '',
    marital_status: 'Single',
    health_status: 'Normal',
    phone: '',
    email: '',
    region: 'Oromia',
    zone: 'Kelem Wollega',
    woreda: 'Hawagalan',
    kebele: '01',
    house_number: '',
    emergency_contact_name: '',
    emergency_contact_phone: '',
    emergency_contact_relationship: 'Parent',
  });

  // Application Data (Program, Trade, School, Documents)
  const [currentApp, setCurrentApp] = useState<any>(null);
  const [appData, setAppData] = useState({
    admission_period_id: '',
    department_id: '',
    occupation_id: '',
    qualification_level_id: '',
    primary_school_name: '',
    primary_school_start_year: '',
    primary_school_end_year: '',
    primary_school_woreda: '',
    primary_school_kebele: '',
    secondary_school_name: '',
    secondary_school_start_year: '',
    secondary_school_end_year: '',
    secondary_school_woreda: '',
    secondary_school_kebele: '',
    preparatory_school_name: '',
    preparatory_school_start_year: '',
    preparatory_school_end_year: '',
    preparatory_school_woreda: '',
    preparatory_school_kebele: '',
    previous_school_name: '',
    previous_school_address: '',
    grade_10_result: '',
    grade_12_result: '',
    has_disability: false,
    disability_description: '',
  });

  // Document upload state & error map
  const [docErrors, setDocErrors] = useState<Record<string, string>>({});
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [agreeTerms, setAgreeTerms] = useState(false);

  useEffect(() => {
    initPortalData();
  }, [id]);

  useEffect(() => {
    if (appData.department_id) {
      loadOccupations(parseInt(appData.department_id));
    } else {
      setOccupations([]);
    }
  }, [appData.department_id]);

  const initPortalData = async () => {
    try {
      setLoading(true);
      setError('');

      const [deptsRes, qualsRes, periodsRes, activePeriodRes, profileRes, appsRes] =
        await Promise.allSettled([
          referenceApi.getDepartments(),
          referenceApi.getQualificationLevels(),
          referenceApi.getAdmissionPeriods(),
          referenceApi.getActiveAdmissionPeriod(),
          profileApi.getProfile(),
          applicationApi.getApplications(),
        ]);

      if (deptsRes.status === 'fulfilled') setDepartments(deptsRes.value?.departments || []);
      if (qualsRes.status === 'fulfilled') setQualificationLevels(qualsRes.value?.qualification_levels || []);
      if (periodsRes.status === 'fulfilled') setAdmissionPeriods(periodsRes.value?.admission_periods || []);
      if (activePeriodRes.status === 'fulfilled' && activePeriodRes.value?.admission_period) {
        setActivePeriod(activePeriodRes.value.admission_period);
      }

      // Populate profile data if exists
      if (profileRes.status === 'fulfilled' && profileRes.value?.profile) {
        const p = profileRes.value.profile;
        setProfile(p);
        setProfileData({
          first_name: p.first_name || '',
          local_first_name: p.local_first_name || '',
          father_name: p.father_name || '',
          local_father_name: p.local_father_name || '',
          grandfather_name: p.grandfather_name || '',
          local_grandfather_name: p.local_grandfather_name || '',
          gender: p.gender || 'male',
          date_of_birth: p.date_of_birth || '2004-01-01',
          nationality: p.nationality || 'Ethiopian',
          place_of_birth: p.place_of_birth || '',
          local_place_of_birth: p.local_place_of_birth || '',
          mother_tongue: p.mother_tongue || 'Afaan Oromo',
          national_id_number: p.national_id_number || '',
          marital_status: p.marital_status || 'Single',
          health_status: p.health_status || 'Normal',
          phone: p.phone || '',
          email: p.email || user?.email || '',
          region: p.address?.region || 'Oromia',
          zone: p.address?.zone || 'Kelem Wollega',
          woreda: p.address?.woreda || 'Hawagalan',
          kebele: p.address?.kebele || '01',
          house_number: p.address?.house_number || '',
          emergency_contact_name: p.emergency_contact?.name || '',
          emergency_contact_phone: p.emergency_contact?.phone || '',
          emergency_contact_relationship: p.emergency_contact?.relationship || 'Parent',
        });
      } else {
        setProfileData((prev) => ({ ...prev, email: user?.email || '' }));
      }

      // Check for application
      let targetApp = null;
      if (id) {
        try {
          const singleAppRes = await applicationApi.getApplication(parseInt(id));
          targetApp = singleAppRes?.application;
        } catch (e) {
          console.warn('Could not load specific app ID:', id);
        }
      }

      if (!targetApp && appsRes.status === 'fulfilled') {
        const apps = appsRes.value?.applications || [];
        targetApp = apps.length > 0 ? apps[0] : null;
      }

      if (targetApp) {
        setCurrentApp(targetApp);
        const fallbackPeriodId = activePeriodRes.status === 'fulfilled' ? activePeriodRes.value?.admission_period?.id : '';
        setAppData({
          admission_period_id: String(targetApp.admission_period_id || fallbackPeriodId || ''),
          department_id: String(targetApp.department_id || ''),
          occupation_id: String(targetApp.occupation_id || ''),
          qualification_level_id: String(targetApp.qualification_level_id || ''),
          primary_school_name: targetApp.primary_school_name || '',
          primary_school_start_year: targetApp.primary_school_start_year || '',
          primary_school_end_year: targetApp.primary_school_end_year || '',
          primary_school_woreda: targetApp.primary_school_woreda || '',
          primary_school_kebele: targetApp.primary_school_kebele || '',
          secondary_school_name: targetApp.secondary_school_name || targetApp.previous_school_name || targetApp.previous_school || '',
          secondary_school_start_year: targetApp.secondary_school_start_year || '',
          secondary_school_end_year: targetApp.secondary_school_end_year || '',
          secondary_school_woreda: targetApp.secondary_school_woreda || '',
          secondary_school_kebele: targetApp.secondary_school_kebele || '',
          preparatory_school_name: targetApp.preparatory_school_name || '',
          preparatory_school_start_year: targetApp.preparatory_school_start_year || '',
          preparatory_school_end_year: targetApp.preparatory_school_end_year || '',
          preparatory_school_woreda: targetApp.preparatory_school_woreda || '',
          preparatory_school_kebele: targetApp.preparatory_school_kebele || '',
          previous_school_name: targetApp.previous_school_name || targetApp.previous_school || '',
          previous_school_address: targetApp.previous_school_address || '',
          grade_10_result: targetApp.grade_10_result ? String(targetApp.grade_10_result) : '',
          grade_12_result: targetApp.grade_12_result ? String(targetApp.grade_12_result) : '',
          has_disability: !!targetApp.has_disability,
          disability_description: targetApp.disability_description || '',
        });

        if (targetApp.department_id) {
          loadOccupations(targetApp.department_id);
        }
      } else if (activePeriodRes.status === 'fulfilled' && activePeriodRes.value?.admission_period) {
        setAppData((prev) => ({
          ...prev,
          admission_period_id: String(activePeriodRes.value.admission_period.id),
        }));
      }
    } catch (err: any) {
      console.error('Portal init error:', err);
      setError('Failed to initialize application portal. Please refresh.');
    } finally {
      setLoading(false);
    }
  };

  const loadOccupations = async (departmentId: number) => {
    try {
      const data = await referenceApi.getOccupations(departmentId);
      setOccupations(data.occupations || []);
    } catch (err) {
      console.error('Failed to load occupations:', err);
    }
  };

  // Full name for top banner
  const studentFullName =
    profileData.first_name || profileData.father_name
      ? `${profileData.first_name} ${profileData.father_name} ${profileData.grandfather_name}`.trim()
      : user?.name || user?.email?.split('@')[0] || 'Trainee Applicant';

  const isSubmitted = currentApp && currentApp.status && currentApp.status !== 'draft' && currentApp.status !== 'correction_required';

  // =========================================================================
  // ACTIONS: SAVE PERSONAL & ADDRESS (TAB 1)
  // =========================================================================
  const handleSavePersonal = async (advanceTo?: TabKey) => {
    try {
      setSaving(true);
      setError('');
      setSuccess('');

      if (!profileData.first_name || !profileData.father_name) {
        setError('Please provide at least your First Name and Father Name.');
        return;
      }

      // Build payload and sanitize empty contact fields for draft saving
      const payload: any = { ...profileData };
      if (!payload.phone || !payload.phone.trim()) delete payload.phone;
      if (!payload.emergency_contact_phone || !payload.emergency_contact_phone.trim()) delete payload.emergency_contact_phone;
      if (!payload.emergency_contact_name || !payload.emergency_contact_name.trim()) delete payload.emergency_contact_name;
      if (!payload.emergency_contact_relationship || !payload.emergency_contact_relationship.trim()) delete payload.emergency_contact_relationship;

      if (profile) {
        await profileApi.updateProfile(payload);
      } else {
        await profileApi.createProfile(payload);
      }

      // Reload fresh profile
      const pRes = await profileApi.getProfile();
      if (pRes?.profile) setProfile(pRes.profile);

      setSuccess('Personal and address information saved successfully!');
      if (advanceTo) setActiveTab(advanceTo);
    } catch (err: any) {
      console.error('Save personal error:', err);
      setError(err.response?.data?.message || 'Failed to save personal information.');
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // ACTIONS: SAVE PROGRAM & DEPARTMENT (TAB 2)
  // =========================================================================
  const handleSaveProgram = async (advanceTo?: TabKey) => {
    try {
      setSaving(true);
      setError('');
      setSuccess('');

      if (!appData.department_id || !appData.occupation_id || !appData.qualification_level_id) {
        setError('Please select your Department, Trade (Occupation), and Qualification Level.');
        return;
      }

      const activePeriodId = appData.admission_period_id || (activePeriod ? String(activePeriod.id) : '');
      if (!activePeriodId) {
        setError('No active admission period found.');
        return;
      }

      const payload: any = {
        admission_period_id: parseInt(activePeriodId, 10),
        department_id: parseInt(appData.department_id, 10),
        occupation_id: parseInt(appData.occupation_id, 10),
        qualification_level_id: parseInt(appData.qualification_level_id, 10),
      };

      // Only include school details if already populated, preventing empty strings from wiping out existing records
      if (appData.secondary_school_name) payload.secondary_school_name = appData.secondary_school_name;
      if (appData.primary_school_name) payload.primary_school_name = appData.primary_school_name;
      if (appData.preparatory_school_name) payload.preparatory_school_name = appData.preparatory_school_name;

      let savedApp;
      if (currentApp?.id) {
        const res = await applicationApi.updateApplication(currentApp.id, payload);
        savedApp = res.application;
      } else {
        const res = await applicationApi.createApplication(payload);
        savedApp = res.application;
      }

      if (savedApp) setCurrentApp(savedApp);
      setSuccess('TVET Department and Trade selections saved successfully!');
      if (advanceTo) setActiveTab(advanceTo);
    } catch (err: any) {
      console.error('Save program error:', err);
      setError(err.response?.data?.message || 'Failed to save program selections.');
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // ACTIONS: SAVE SCHOOL & EDUCATION (TAB 3)
  // =========================================================================
  const handleSaveEducation = async (advanceTo?: TabKey) => {
    try {
      setSaving(true);
      setError('');
      setSuccess('');

      if (!currentApp?.id) {
        // Auto-create draft if not yet started
        if (!appData.department_id) {
          setError('Please complete the Department & Trade step first.');
          setActiveTab('program');
          return;
        }
      }

      const previousSchoolFallback = appData.secondary_school_name
        || appData.preparatory_school_name
        || appData.primary_school_name
        || appData.previous_school_name
        || 'Not Specified';

      const payload = {
        ...appData,
        previous_school_name: previousSchoolFallback,
        grade_10_result: appData.grade_10_result ? parseFloat(appData.grade_10_result) : null,
        grade_12_result: appData.grade_12_result ? parseFloat(appData.grade_12_result) : null,
      };

      if (currentApp?.id) {
        const res = await applicationApi.updateApplication(currentApp.id, payload);
        if (res?.application) setCurrentApp(res.application);
      }

      setSuccess('Educational background saved successfully!');
      if (advanceTo) setActiveTab(advanceTo);
    } catch (err: any) {
      console.error('Save education error:', err);
      setError(err.response?.data?.message || 'Failed to save educational background.');
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // ACTIONS: SAVE EMERGENCY CONTACT (TAB 4)
  // =========================================================================
  const handleSaveEmergency = async (advanceTo?: TabKey) => {
    try {
      setSaving(true);
      setError('');
      setSuccess('');

      if (!profileData.phone) {
        setError('Please provide a valid primary phone number.');
        return;
      }

      if (profile) {
        await profileApi.updateProfile(profileData);
      } else {
        await profileApi.createProfile(profileData);
      }

      // Reload fresh profile
      const pRes = await profileApi.getProfile();
      if (pRes?.profile) setProfile(pRes.profile);

      setSuccess('Contact and emergency details saved successfully!');
      if (advanceTo) setActiveTab(advanceTo);
    } catch (err: any) {
      console.error('Save emergency error:', err);
      setError(err.response?.data?.message || 'Failed to save contact and emergency details.');
    } finally {
      setSaving(false);
    }
  };

  // =========================================================================
  // ACTIONS: UPLOAD DOCUMENT / PHOTO WITH 2MB VALIDATION & LIVE PREVIEW (TAB 5)
  // =========================================================================
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, documentType: string) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Reset error for this specific document
    setDocErrors((prev) => ({ ...prev, [documentType]: '' }));
    setError('');
    setSuccess('');

    // 1. Client-Side Size Validation (Immediate warning if > 2MB)
    if (file.size > MAX_FILE_SIZE_BYTES) {
      const fileSizeMB = (file.size / (1024 * 1024)).toFixed(2);
      const errorMsg = `File "${file.name}" is ${fileSizeMB} MB, which exceeds the allowed limit of ${MAX_FILE_SIZE_LABEL}. Please compress or minimize your file and re-upload.`;
      setDocErrors((prev) => ({ ...prev, [documentType]: errorMsg }));
      setError(errorMsg);
      e.target.value = '';
      return;
    }

    // 2. Client-Side Format Validation
    const validExtensions = ['pdf', 'jpg', 'jpeg', 'png'];
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !validExtensions.includes(ext)) {
      const errorMsg = `File "${file.name}" has an unsupported format. Only PDF, JPG, and PNG files are accepted.`;
      setDocErrors((prev) => ({ ...prev, [documentType]: errorMsg }));
      setError(errorMsg);
      e.target.value = '';
      return;
    }

    // Auto-create application draft if user jumps straight to documents
    let appId = currentApp?.id;
    if (!appId) {
      try {
        const activePeriodId = appData.admission_period_id || (activePeriod ? String(activePeriod.id) : '1');
        const defaultDept = departments[0]?.id || 1;
        const defaultOcc = occupations[0]?.id || 1;
        const defaultQual = qualificationLevels[0]?.id || 1;

        const res = await applicationApi.createApplication({
          admission_period_id: parseInt(activePeriodId, 10),
          department_id: defaultDept,
          occupation_id: defaultOcc,
          qualification_level_id: defaultQual,
        });
        appId = res.application.id;
        setCurrentApp(res.application);
      } catch (err) {
        setError('Please complete the Department & Trade step before uploading documents.');
        setActiveTab('program');
        return;
      }
    }

    setUploading(true);
    try {
      if (documentType === 'passport_photo') {
        // Upload as profile photo
        await profileApi.uploadPhoto(file);
        // Also upload to application documents
        await applicationApi.uploadDocument(appId, 'photo', file);
      } else {
        await applicationApi.uploadDocument(appId, documentType, file);
      }

      // Reload fresh application documents and profile
      const [freshApp, freshProfile] = await Promise.all([
        applicationApi.getApplication(appId),
        profileApi.getProfile(),
      ]);
      if (freshApp?.application) setCurrentApp(freshApp.application);
      if (freshProfile?.profile) setProfile(freshProfile.profile);

      setSuccess(`Document uploaded successfully!`);
    } catch (err: any) {
      console.error('File upload error:', err);
      const errMsg = err.response?.data?.message || 'Failed to upload document.';
      setDocErrors((prev) => ({ ...prev, [documentType]: errMsg }));
      setError(errMsg);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  // =========================================================================
  // ACTIONS: FINAL APPLICATION SUBMISSION (TAB 6)
  // =========================================================================
  const handleSubmitApplication = async () => {
    try {
      setSubmitting(true);
      setError('');
      setSuccess('');

      if (!currentApp?.id) {
        setError('No active application found to submit. Please complete all steps.');
        return;
      }

      if (!agreeTerms) {
        setError('Please check and accept the student agreement and code of conduct.');
        return;
      }

      if (!profileData.phone) {
        setError('Please provide your primary phone number in the Family & Emergency tab before final submission.');
        setActiveTab('emergency');
        return;
      }

      if (!profileData.emergency_contact_name || !profileData.emergency_contact_phone) {
        setError('Please complete the emergency contact details in the Family & Emergency tab before final submission.');
        setActiveTab('emergency');
        return;
      }

      const res = await applicationApi.submitApplication(currentApp.id);
      setCurrentApp(res.application);
      setSuccess('Congratulations! Your application has been submitted successfully to the Admissions Office.');
    } catch (err: any) {
      console.error('Submit application error:', err);
      setError(err.response?.data?.message || 'Failed to submit application. Ensure all required documents are uploaded.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col justify-center items-center py-28 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 border border-emerald-500/30 flex items-center justify-center animate-spin">
          <div className="w-6 h-6 border-2 border-emerald-600 border-t-transparent rounded-full"></div>
        </div>
        <div className="text-center">
          <p className="text-sm font-bold text-slate-800 dark:text-white">Loading Student Application Portal...</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Retrieving official records and admissions forms</p>
        </div>
      </div>
    );
  }

  // Find document helper
  const getUploadedDoc = (type: string) => {
    if (!currentApp?.documents) return null;
    return currentApp.documents.find((d: any) => d.document_type === type);
  };

  const photoDoc = getUploadedDoc('photo');
  const transcriptDoc = getUploadedDoc('transcript');
  const certDoc = getUploadedDoc('certificate');
  const idDoc = getUploadedDoc('id_card');

  const currentPhotoUrl = resolvePhotoUrl(profile?.photo_url || profile?.profile_photo_path || (photoDoc ? (photoDoc.file_url || photoDoc.file_path) : null));

  return (
    <div className="w-full max-w-full space-y-3 pb-8 font-sans min-w-0">
      {/* Global Alerts */}
      {error && (
        <div className="bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 p-2.5 rounded-lg text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 shrink-0"></span>
            <span className="font-bold">Notice:</span>
            <span>{error}</span>
          </div>
          <button onClick={() => setError('')} className="font-bold text-rose-600 dark:text-rose-400 hover:opacity-80">×</button>
        </div>
      )}

      {success && (
        <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 p-2.5 rounded-lg text-xs flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0"></span>
            <span className="font-bold">Success:</span>
            <span>{success}</span>
          </div>
          <button onClick={() => setSuccess('')} className="font-bold text-emerald-600 hover:opacity-80">×</button>
        </div>
      )}

      {/* =========================================================================
          2. HORIZONTAL TAB NAVIGATION BAR (COMPACT & CLEAN)
      ========================================================================= */}
      <div className="vision-card rounded-xl p-1 shadow-xs border border-slate-200 dark:border-white/10 w-full overflow-hidden">
        <nav className="flex flex-wrap items-center gap-1 text-[11px] sm:text-xs font-semibold w-full" aria-label="Tabs">
          <button
            type="button"
            onClick={() => setActiveTab('personal')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'personal'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Personal</span>
            {profile?.first_name && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('program')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'program'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Department & Trade</span>
            {appData.department_id && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('education')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'education'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Education</span>
            {(appData.secondary_school_name || appData.primary_school_name || appData.previous_school_name) && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('emergency')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'emergency'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Family & Emergency</span>
            {profileData.phone && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('documents')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'documents'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Documents</span>
            {currentApp?.documents?.length > 0 && (
              <span className="text-[10px] bg-white/20 px-1.5 py-0.2 rounded-full font-mono">
                {currentApp.documents.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('agreement')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'agreement'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Agreement</span>
            {isSubmitted && <span className="w-1.5 h-1.5 rounded-full bg-emerald-300"></span>}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('help')}
            className={`flex items-center space-x-1.5 px-3 py-1.5 rounded-lg transition cursor-pointer ${
              activeTab === 'help'
                ? 'bg-emerald-700 text-white shadow-xs font-bold'
                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5'
            }`}
          >
            <span>Help</span>
          </button>
        </nav>
      </div>

      {/* =========================================================================
          3. TAB CONTENT CARDS (FORM UNDER ACTIVE NAVIGATION TAB)
      ========================================================================= */}
      <div className="vision-card rounded-xl p-4 sm:p-5 shadow-sm border border-slate-200 dark:border-white/10 space-y-4">

        {/* -----------------------------------------------------------------------
            TAB 1: PERSONAL & LOCATION INFORMATION
        ------------------------------------------------------------------------ */}
        {activeTab === 'personal' && (
          <div className="space-y-4 animate-fade-in">
            {/* Section 1: BASIC INFORMATION */}
            <div>
              <div className="flex items-center space-x-2 mb-3 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  BASIC INFORMATION
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    First Name *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.first_name}
                    onChange={(e) => setProfileData({ ...profileData, first_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Father Name *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.father_name}
                    onChange={(e) => setProfileData({ ...profileData, father_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Grandfather Name *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.grandfather_name}
                    onChange={(e) => setProfileData({ ...profileData, grandfather_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* DOB, Gender, Mother Tongue */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mt-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Date of Birth *
                  </label>
                  <input
                    type="date"
                    disabled={isSubmitted}
                    value={profileData.date_of_birth}
                    onChange={(e) => setProfileData({ ...profileData, date_of_birth: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Gender *
                  </label>
                  <select
                    disabled={isSubmitted}
                    value={profileData.gender}
                    onChange={(e) => setProfileData({ ...profileData, gender: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Mother Tongue
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.mother_tongue}
                    onChange={(e) => setProfileData({ ...profileData, mother_tongue: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* National ID, Place of Birth, Marital Status */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mt-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    National ID / FAN Number
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.national_id_number}
                    onChange={(e) => setProfileData({ ...profileData, national_id_number: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Place of Birth
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.place_of_birth}
                    onChange={(e) => setProfileData({ ...profileData, place_of_birth: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Marital Status
                  </label>
                  <select
                    disabled={isSubmitted}
                    value={profileData.marital_status}
                    onChange={(e) => setProfileData({ ...profileData, marital_status: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Single">Single</option>
                    <option value="Married">Married</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Section 2: LOCATION AND ADDRESS */}
            <div className="pt-1">
              <div className="flex items-center space-x-2 mb-3 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  LOCATION AND ADDRESS
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Citizenship
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profileData.nationality}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-100 dark:bg-[#0f1735]/60 border border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Country
                  </label>
                  <input
                    type="text"
                    disabled
                    value="Ethiopia"
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-100 dark:bg-[#0f1735]/60 border border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3 mt-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Region *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.region}
                    onChange={(e) => setProfileData({ ...profileData, region: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Zone *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.zone}
                    onChange={(e) => setProfileData({ ...profileData, zone: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Woreda *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.woreda}
                    onChange={(e) => setProfileData({ ...profileData, woreda: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3 mt-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Kebele *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.kebele}
                    onChange={(e) => setProfileData({ ...profileData, kebele: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    House Number
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.house_number}
                    onChange={(e) => setProfileData({ ...profileData, house_number: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
              <div></div>
              <div className="flex items-center space-x-2.5">
                {!isSubmitted && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSavePersonal()}
                    className="btn-save-changes px-4 py-2 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center space-x-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                    </svg>
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSavePersonal('program')}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center space-x-1"
                >
                  <span>Continue to Dept & Trade</span>
                  <span>&rarr;</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------------
            TAB 2: PROGRAM & DEPARTMENT SELECTION
        ------------------------------------------------------------------------ */}
        {activeTab === 'program' && (
          <div className="space-y-4 animate-fade-in">
            {/* Section 1: ADMISSION PERIOD */}
            <div>
              <div className="flex items-center space-x-2 mb-3 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  ADMISSION INTAKE CYCLE
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Active Intake Cycle *
                </label>
                <select
                  disabled={isSubmitted}
                  value={appData.admission_period_id}
                  onChange={(e) => setAppData({ ...appData, admission_period_id: e.target.value })}
                  className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                >
                  {admissionPeriods.map((period: any) => (
                    <option key={period.id} value={period.id}>
                      {period.name} ({period.academic_year}) {period.is_active ? '— [LIVE & OPEN]' : ''}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Section 2: TVET PROGRAM & OCCUPATION SELECTION */}
            <div className="pt-1">
              <div className="flex items-center space-x-2 mb-3 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  PROGRAM & TRADE SELECTION
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Department *
                  </label>
                  <select
                    disabled={isSubmitted}
                    value={appData.department_id}
                    onChange={(e) => setAppData({ ...appData, department_id: e.target.value, occupation_id: '' })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Select Department</option>
                    {departments.map((dept: any) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name} ({dept.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Occupation (Trade) *
                  </label>
                  <select
                    disabled={isSubmitted || !appData.department_id}
                    value={appData.occupation_id}
                    onChange={(e) => setAppData({ ...appData, occupation_id: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none disabled:opacity-50"
                  >
                    <option value="">Select Occupation / Trade</option>
                    {occupations.map((occ: any) => (
                      <option key={occ.id} value={occ.id}>
                        {occ.name} ({occ.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Qualification Level *
                  </label>
                  <select
                    disabled={isSubmitted}
                    value={appData.qualification_level_id}
                    onChange={(e) => setAppData({ ...appData, qualification_level_id: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="">Select TVET Level</option>
                    {qualificationLevels.map((lvl: any) => (
                      <option key={lvl.id} value={lvl.id}>
                        {lvl.name} ({lvl.code})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('personal')}
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition"
              >
                &larr; Back to Personal
              </button>
              <div className="flex items-center space-x-2.5">
                {!isSubmitted && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveProgram()}
                    className="btn-save-changes px-4 py-2 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center space-x-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                    </svg>
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveProgram('education')}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center space-x-1"
                >
                  <span>Continue to Education</span>
                  <span>&rarr;</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------------
            TAB 3: SCHOOL & EDUCATIONAL BACKGROUND
        ------------------------------------------------------------------------ */}
        {activeTab === 'education' && (
          <div className="space-y-4 animate-fade-in">
            {/* Section 1: PRIMARY SCHOOL (GRADES 1 - 8) */}
            <div className="space-y-2.5">
              <div className="flex items-center space-x-2 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Primary School Information (Grades 1 – 8)
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Primary School Name *
                </label>
                <input
                  type="text"
                  disabled={isSubmitted}
                  placeholder="e.g. Robi Primary School"
                  value={appData.primary_school_name}
                  onChange={(e) => setAppData({ ...appData, primary_school_name: e.target.value })}
                  className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Start Year (Period From)
                  </label>
                  <input
                    type="number"
                    disabled={isSubmitted}
                    placeholder="YYYY (e.g. 2012)"
                    value={appData.primary_school_start_year}
                    onChange={(e) => setAppData({ ...appData, primary_school_start_year: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    End Year (Period To)
                  </label>
                  <input
                    type="number"
                    disabled={isSubmitted}
                    placeholder="YYYY (e.g. 2020)"
                    value={appData.primary_school_end_year}
                    onChange={(e) => setAppData({ ...appData, primary_school_end_year: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    School Location (Woreda)
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    placeholder="e.g. Hawa Gelan"
                    value={appData.primary_school_woreda}
                    onChange={(e) => setAppData({ ...appData, primary_school_woreda: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    School Location (Kebele)
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    placeholder="e.g. 01 / Robi"
                    value={appData.primary_school_kebele}
                    onChange={(e) => setAppData({ ...appData, primary_school_kebele: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: SECONDARY SCHOOL (GRADES 9 - 10) */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center space-x-2 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Secondary School Information (Grades 9 – 10)
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Secondary School Name *
                </label>
                <input
                  type="text"
                  disabled={isSubmitted}
                  placeholder="e.g. Gelan Secondary School"
                  value={appData.secondary_school_name}
                  onChange={(e) => setAppData({ ...appData, secondary_school_name: e.target.value })}
                  className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Start Year (Period From)
                  </label>
                  <input
                    type="number"
                    disabled={isSubmitted}
                    placeholder="YYYY (e.g. 2020)"
                    value={appData.secondary_school_start_year}
                    onChange={(e) => setAppData({ ...appData, secondary_school_start_year: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    End Year (Period To)
                  </label>
                  <input
                    type="number"
                    disabled={isSubmitted}
                    placeholder="YYYY (e.g. 2022)"
                    value={appData.secondary_school_end_year}
                    onChange={(e) => setAppData({ ...appData, secondary_school_end_year: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    School Location (Woreda)
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    placeholder="e.g. Hawa Gelan"
                    value={appData.secondary_school_woreda}
                    onChange={(e) => setAppData({ ...appData, secondary_school_woreda: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    School Location (Kebele)
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    placeholder="e.g. 02 / Robi"
                    value={appData.secondary_school_kebele}
                    onChange={(e) => setAppData({ ...appData, secondary_school_kebele: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: PREPARATORY SCHOOL (GRADES 11 - 12) */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center space-x-2 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  Preparatory School Information (Grades 11 – 12)
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium">(If completed or attended)</span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Preparatory School Name <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <input
                  type="text"
                  disabled={isSubmitted}
                  placeholder="e.g. Hawa Gelan Preparatory School"
                  value={appData.preparatory_school_name}
                  onChange={(e) => setAppData({ ...appData, preparatory_school_name: e.target.value })}
                  className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Start Year (Period From)
                  </label>
                  <input
                    type="number"
                    disabled={isSubmitted}
                    placeholder="YYYY (e.g. 2022)"
                    value={appData.preparatory_school_start_year}
                    onChange={(e) => setAppData({ ...appData, preparatory_school_start_year: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    End Year (Period To)
                  </label>
                  <input
                    type="number"
                    disabled={isSubmitted}
                    placeholder="YYYY (e.g. 2024)"
                    value={appData.preparatory_school_end_year}
                    onChange={(e) => setAppData({ ...appData, preparatory_school_end_year: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    School Location (Woreda)
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    placeholder="e.g. Hawa Gelan"
                    value={appData.preparatory_school_woreda}
                    onChange={(e) => setAppData({ ...appData, preparatory_school_woreda: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    School Location (Kebele)
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    placeholder="e.g. 03 / Robi"
                    value={appData.preparatory_school_kebele}
                    onChange={(e) => setAppData({ ...appData, preparatory_school_kebele: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('program')}
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition"
              >
                &larr; Back to Dept & Trade
              </button>
              <div className="flex items-center space-x-2.5">
                {!isSubmitted && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveEducation()}
                    className="btn-save-changes px-4 py-2 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center space-x-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                    </svg>
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveEducation('emergency')}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center space-x-1"
                >
                  <span>Continue to Family</span>
                  <span>&rarr;</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------------
            TAB 4: FAMILY & EMERGENCY CONTACT
        ------------------------------------------------------------------------ */}
        {activeTab === 'emergency' && (
          <div className="space-y-4 animate-fade-in">
            {/* Section 1: CANDIDATE CONTACT */}
            <div>
              <div className="flex items-center space-x-2 mb-3 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  TRAINEE CONTACT INFORMATION
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Student Primary Phone *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.phone}
                    onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                  <span className="text-[10px] text-slate-400 mt-0.5 block">Format: Ethiopian mobile (09... or 07...)</span>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Student Email Address
                  </label>
                  <input
                    type="email"
                    disabled
                    value={profileData.email}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-100 dark:bg-[#0f1735]/60 border border-slate-300 dark:border-white/10 text-slate-600 dark:text-slate-300 cursor-not-allowed"
                  />
                </div>
              </div>
            </div>

            {/* Section 2: EMERGENCY CONTACT / GUARDIAN */}
            <div className="pt-1">
              <div className="flex items-center space-x-2 mb-3 border-b border-blue-500/20 pb-1.5">
                <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                  EMERGENCY CONTACT & GUARDIAN
                </span>
                <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Contact Person Name *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.emergency_contact_name}
                    onChange={(e) => setProfileData({ ...profileData, emergency_contact_name: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Relationship *
                  </label>
                  <select
                    disabled={isSubmitted}
                    value={profileData.emergency_contact_relationship}
                    onChange={(e) => setProfileData({ ...profileData, emergency_contact_relationship: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  >
                    <option value="Parent">Parent (Father / Mother)</option>
                    <option value="Guardian">Legal Guardian</option>
                    <option value="Sibling">Brother / Sister</option>
                    <option value="Spouse">Spouse</option>
                    <option value="Relative">Other Relative</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Emergency Phone *
                  </label>
                  <input
                    type="text"
                    disabled={isSubmitted}
                    value={profileData.emergency_contact_phone}
                    onChange={(e) => setProfileData({ ...profileData, emergency_contact_phone: e.target.value })}
                    className="w-full px-2.5 py-1.5 sm:py-2 rounded-lg text-xs font-mono bg-slate-50 dark:bg-[#0f1735] border border-slate-300 dark:border-white/10 text-slate-900 dark:text-white focus:border-blue-500 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* Action Bar */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('education')}
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition"
              >
                &larr; Back to Education
              </button>
              <div className="flex items-center space-x-2.5">
                {!isSubmitted && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleSaveEmergency()}
                    className="btn-save-changes px-4 py-2 rounded-lg text-xs font-bold transition shadow-xs cursor-pointer disabled:opacity-50 inline-flex items-center space-x-1.5"
                  >
                    <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V9a2 2 0 00-2-2h-3m-1 4l-3 3m0 0l-3-3m3 3V4" />
                    </svg>
                    <span>{saving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => handleSaveEmergency('documents')}
                  className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer disabled:opacity-50 flex items-center space-x-1"
                >
                  <span>Continue to Documents</span>
                  <span>&rarr;</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------------
            TAB 5: DOCUMENTS & PASSPORT PHOTO UPLOAD (WITH 2MB CHECK & VIEW MODAL)
        ------------------------------------------------------------------------ */}
        {activeTab === 'documents' && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center justify-between border-b border-blue-500/20 pb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                OFFICIAL ACADEMIC DOCUMENTS & PROFILE PHOTOGRAPH
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                Max {MAX_FILE_SIZE_LABEL} per file (PDF, JPG, PNG)
              </span>
            </div>

            {/* Passport Photo Upload Box */}
            <div className="p-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1735]/40 flex flex-col sm:flex-row items-center justify-between gap-3">
              <div className="flex items-center space-x-3">
                {currentPhotoUrl ? (
                  <img
                    src={currentPhotoUrl}
                    alt="Passport Profile"
                    className="w-12 h-12 rounded-lg object-cover border-2 border-emerald-500 shadow-xs"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-lg bg-slate-200 dark:bg-white/10 flex items-center justify-center text-slate-400">
                    <svg className="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                    </svg>
                  </div>
                )}
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white uppercase">
                    Passport Profile Photograph *
                  </h4>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Clear front-facing portrait for your official Student ID Badge.
                  </p>
                  {docErrors['passport_photo'] && (
                    <p className="text-[10px] text-rose-500 font-bold mt-0.5">
                      {docErrors['passport_photo']}
                    </p>
                  )}
                </div>
              </div>

              <div className="flex items-center space-x-2">
                {currentPhotoUrl && (
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewDoc({
                        file_name: 'Passport Photo',
                        file_url: currentPhotoUrl,
                        document_type: 'photo',
                      })
                    }
                    className="px-3 py-1.5 rounded-lg text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 border border-blue-500/30 transition cursor-pointer"
                  >
                    View
                  </button>
                )}
                <label className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 transition shadow-xs cursor-pointer inline-flex items-center space-x-1">
                  <span>{uploading ? 'Uploading...' : currentPhotoUrl ? 'Replace Photo' : 'Upload Photo'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/jpg"
                    disabled={isSubmitted || uploading}
                    onChange={(e) => handleFileUpload(e, 'passport_photo')}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            {/* Document Rows: Transcript, Certificate, National ID */}
            <div className="space-y-2.5">
              {[
                { type: 'transcript', label: 'Academic Transcript', req: true, doc: transcriptDoc },
                { type: 'certificate', label: 'Grade 10 / 12 Certificate', req: true, doc: certDoc },
                { type: 'id_card', label: 'National ID Card / Kebele ID', req: true, doc: idDoc },
              ].map(({ type, label, req, doc }) => (
                <div
                  key={type}
                  className="p-3 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1735]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                >
                  <div>
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-slate-900 dark:text-white">
                        {label}
                      </span>
                      {req && <span className="text-rose-500 text-xs font-bold">*</span>}
                      {doc ? (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 inline-flex items-center space-x-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                          <span>Uploaded</span>
                        </span>
                      ) : (
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-slate-200 dark:bg-white/10 text-slate-500">
                          Pending
                        </span>
                      )}
                    </div>
                    {doc && (
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 font-mono">
                        {doc.original_filename || doc.file_name} · {(doc.file_size / 1024).toFixed(1)} KB
                      </p>
                    )}
                    {docErrors[type] && (
                      <p className="text-[10px] text-rose-500 font-bold mt-0.5">
                        {docErrors[type]}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    {doc && (
                      <button
                        type="button"
                        onClick={() => setPreviewDoc(doc)}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 dark:hover:bg-blue-500/20 border border-blue-500/30 transition cursor-pointer"
                      >
                        View
                      </button>
                    )}
                    <label className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-700 dark:text-white bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 transition shadow-xs cursor-pointer inline-flex items-center space-x-1">
                      <span>{doc ? 'Re-upload' : 'Upload File'}</span>
                      <input
                        type="file"
                        accept=".pdf,.jpg,.jpeg,.png"
                        disabled={isSubmitted || uploading}
                        onChange={(e) => handleFileUpload(e, type)}
                        className="hidden"
                      />
                    </label>
                  </div>
                </div>
              ))}
            </div>

            {/* Action Bar */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setActiveTab('emergency')}
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition"
              >
                &larr; Back to Family & Contact
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('agreement')}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm transition cursor-pointer flex items-center space-x-1"
              >
                <span>Continue to Agreement</span>
                <span>&rarr;</span>
              </button>
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------------
            TAB 6: AGREEMENT & FINAL SUBMIT
        ------------------------------------------------------------------------ */}
        {activeTab === 'agreement' && (
          <div className="space-y-4 animate-fade-in">
            <div className="flex items-center space-x-2 border-b border-blue-500/20 pb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                FINAL APPLICATION REVIEW & AGREEMENT
              </span>
              <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
            </div>

            {/* Complete Dossier Overview Box */}
            <div className="p-3.5 sm:p-4 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-50 dark:bg-[#0f1735]/40 space-y-3">
              <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-600 dark:text-emerald-400">
                Dossier Overview Summary
              </h4>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Full Name:</span>
                  <strong className="text-slate-900 dark:text-white font-bold">{studentFullName}</strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">DOB / Gender:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-medium">
                    {profileData.date_of_birth} ({profileData.gender})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Primary Phone:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-mono font-medium">{profileData.phone || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Selected Department:</span>
                  <strong className="text-blue-600 dark:text-blue-400 font-bold">
                    {departments.find((d: any) => String(d.id) === String(appData.department_id))?.name || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Selected Trade:</span>
                  <strong className="text-slate-900 dark:text-white font-bold">
                    {occupations.find((o: any) => String(o.id) === String(appData.occupation_id))?.name || '—'}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Qualification Level:</span>
                  <span className="text-slate-800 dark:text-slate-200 font-bold">
                    {qualificationLevels.find((l: any) => String(l.id) === String(appData.qualification_level_id))?.name || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Origin:</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {profileData.region}, {profileData.zone}, {profileData.woreda}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">School Education:</span>
                  <span className="text-slate-800 dark:text-slate-200">
                    {appData.secondary_school_name || appData.preparatory_school_name || appData.primary_school_name || appData.previous_school_name || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 font-semibold block text-[11px]">Uploaded Documents:</span>
                  <span className="text-emerald-600 dark:text-emerald-400 font-bold">
                    {currentApp?.documents?.length || 0} files verified
                  </span>
                </div>
              </div>
            </div>

            {/* Student Agreement Checkbox */}
            <div className="p-3 rounded-lg border border-amber-500/30 bg-amber-500/5 space-y-2">
              <div className="flex items-start space-x-2.5">
                <input
                  type="checkbox"
                  id="agree_terms"
                  disabled={isSubmitted}
                  checked={agreeTerms || isSubmitted}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="w-4 h-4 mt-0.5 rounded text-emerald-600 focus:ring-0 cursor-pointer"
                />
                <label htmlFor="agree_terms" className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed cursor-pointer">
                  <strong>Student Agreement & Code of Conduct:</strong> I hereby certify that all information, personal biodata, and academic credentials provided in this application are genuine and accurate. I agree to abide by the institutional regulations, academic standards, and disciplinary rules of <strong>Hawa Gelan TVET College</strong> and the <strong>Oromia TVET Bureau</strong>.
                </label>
              </div>
            </div>

            {/* Submission Status or Action Button */}
            <div className="pt-3 border-t border-slate-200 dark:border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setActiveTab('documents')}
                className="px-3.5 py-2 rounded-lg text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 transition"
              >
                &larr; Back to Documents
              </button>

              {isSubmitted ? (
                <div className="flex items-center space-x-3">
                  <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center space-x-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span>Application Submitted Successfully</span>
                  </span>
                  <Link
                    to="/dashboard"
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-[#0075ff] hover:bg-[#0060df] text-white shadow-sm transition"
                  >
                    View Status on Dashboard &rarr;
                  </Link>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={submitting || !agreeTerms}
                  onClick={handleSubmitApplication}
                  className="px-6 py-2.5 rounded-lg text-xs sm:text-sm font-black bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-500/20 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed flex items-center space-x-1.5"
                >
                  <span>{submitting ? 'Submitting Application...' : 'Submit Official Application'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* -----------------------------------------------------------------------
            TAB 7: HELP & INSTRUCTIONS
        ------------------------------------------------------------------------ */}
        {activeTab === 'help' && (
          <div className="space-y-3 animate-fade-in text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
            <div className="flex items-center space-x-2 border-b border-blue-500/20 pb-1.5">
              <span className="text-[11px] font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">
                ADMISSIONS DESK & CANDIDATE GUIDELINES
              </span>
              <div className="h-[2px] flex-1 bg-gradient-to-r from-blue-500/30 to-transparent" />
            </div>

            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-white/[0.03] border border-slate-200 dark:border-white/10 space-y-2.5">
              <h4 className="font-bold text-slate-900 dark:text-white text-xs sm:text-sm">
                How to Complete Your Application:
              </h4>
              <ol className="list-decimal pl-5 space-y-1.5 text-xs">
                <li>
                  <strong>Personal Information:</strong> Fill in your full legal name, date of birth, gender, and kebele address.
                </li>
                <li>
                  <strong>Department & Trade:</strong> Choose your desired technical department and vocational specialization.
                </li>
                <li>
                  <strong>School & Education:</strong> Enter your primary, secondary, and preparatory school names, study periods (start and end year), and location (woreda and kebele).
                </li>
                <li>
                  <strong>Family & Emergency:</strong> Provide a reliable mobile phone number and the contact information of a parent or guardian.
                </li>
                <li>
                  <strong>Document Uploads:</strong> Upload your Academic Transcript, Grade 10/12 Certificate, and National ID Card. Files must be under <strong>2 MB</strong>.
                </li>
                <li>
                  <strong>Agreement & Submit:</strong> Review your details, accept the student declaration, and click <strong>Submit Official Application</strong>.
                </li>
              </ol>

              <div className="pt-2.5 border-t border-slate-200 dark:border-white/10 mt-3 text-[11px]">
                <span className="font-bold text-slate-900 dark:text-white block mb-0.5">
                  Registrar Support & Inquiries:
                </span>
                <p className="text-slate-500 dark:text-slate-400">
                  Hawa Gelan TVET College Registrar Office, Machara Campus.<br />
                  Email: <a href="mailto:admissions@hawagalantvt.edu.et" className="text-blue-500 hover:underline">admissions@hawagalantvt.edu.et</a> | Phone: 0911000000
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* =========================================================================
          4. DOCUMENT VIEWER MODAL
      ========================================================================= */}
      {previewDoc && (
        <DocumentPreviewModal
          doc={previewDoc}
          title={previewDoc.file_name || 'Document Preview'}
          onClose={() => setPreviewDoc(null)}
        />
      )}
    </div>
  );
};

export default StudentApplicationPortal;
