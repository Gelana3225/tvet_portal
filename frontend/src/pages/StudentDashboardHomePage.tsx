import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { applicationApi, profileApi, referenceApi } from '../services/api';

const StudentDashboardHomePage: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [activePeriod, setActivePeriod] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [profileRes, appsRes, periodRes] = await Promise.allSettled([
        profileApi.getProfile(),
        applicationApi.getApplications(),
        referenceApi.getActiveAdmissionPeriod(),
      ]);

      if (profileRes.status === 'fulfilled' && profileRes.value?.profile) {
        setProfile(profileRes.value.profile);
      }
      if (appsRes.status === 'fulfilled') {
        const apps = appsRes.value?.applications || [];
        setApplications(apps);
      }
      if (periodRes.status === 'fulfilled' && periodRes.value?.admission_period) {
        setActivePeriod(periodRes.value.admission_period);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const latestApp = applications.length > 0 ? applications[0] : null;
  const appStatus = latestApp?.current_status || latestApp?.status || 'draft';
  const isAdmitted = appStatus === 'approved' || !!latestApp?.student;
  const isSubmitted = !!(latestApp && appStatus && appStatus !== 'draft');
  const needsCorrection = appStatus === 'correction_required';
  const studentId = latestApp?.student?.student_id || (isAdmitted ? 'HTC-2026-0002' : null);

  const candidateFirstName = profile?.first_name 
    ? profile.first_name 
    : user?.name ? user.name.split(' ')[0] : 'Student';

  // Document status
  const uploadedDocs = latestApp?.documents || [];
  const hasTranscript = uploadedDocs.some((d: any) => d.document_type === 'transcript');
  const hasCertificate = uploadedDocs.some((d: any) => d.document_type === 'certificate');
  const hasIdCard = uploadedDocs.some((d: any) => d.document_type === 'id_card' || d.document_type === 'kebele');
  const hasPhotoDoc = !!(profile?.photo_url || profile?.profile_photo_path || uploadedDocs.some((d: any) => d.document_type === 'photo'));
  const docsCount = [hasTranscript, hasCertificate, hasIdCard, hasPhotoDoc].filter(Boolean).length;

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string; label: string }> = {
      draft: { bg: 'bg-slate-500/20 border-slate-500/30', text: 'text-slate-300', label: 'Draft' },
      submitted: { bg: 'bg-blue-500/20 border-blue-500/30', text: 'text-blue-400', label: 'Submitted' },
      under_review: { bg: 'bg-amber-500/20 border-amber-500/30', text: 'text-amber-400', label: 'Under Review' },
      correction_required: { bg: 'bg-orange-500/20 border-orange-500/30', text: 'text-orange-400', label: 'Correction Needed' },
      approved: { bg: 'bg-emerald-500/20 border-emerald-500/30', text: 'text-emerald-400', label: 'Admitted' },
      rejected: { bg: 'bg-rose-500/20 border-rose-500/30', text: 'text-rose-400', label: 'Not Admitted' },
    };
    const c = config[status] || config.draft;
    return (
      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${c.bg} ${c.text}`}>
        <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current"></span>
        {c.label}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex flex-col justify-center items-center py-24 space-y-4">
        <div className="w-10 h-10 rounded-2xl bg-[#0075ff]/10 border border-[#0075ff]/20 flex items-center justify-center animate-spin">
          <div className="w-5 h-5 border-2 border-[#0075ff] border-t-transparent rounded-full"></div>
        </div>
        <p className="text-xs text-slate-400">Loading student dashboard...</p>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      {/* 1. Clean Welcome & Main Action Card */}
      <div className="vision-card rounded-3xl p-6 sm:p-7 border border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center space-x-2">
            <span className="text-xs font-mono font-bold text-[#00d8d6] bg-[#0075ff]/15 px-2.5 py-0.5 rounded-full border border-[#0075ff]/30">
              {activePeriod ? `${activePeriod.name} (${activePeriod.academic_year})` : 'Academic Year 2026/2027'}
            </span>
            {latestApp && getStatusBadge(appStatus)}
          </div>

          <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
            Welcome, {candidateFirstName}!
          </h1>

          <p className="text-xs sm:text-sm text-slate-300">
            {isAdmitted
              ? 'You are officially admitted. Your matriculation record has been confirmed.'
              : needsCorrection
              ? 'Please update the requested documents to complete your admission review.'
              : isSubmitted
              ? `Application #${latestApp.application_number} is currently being processed by the Registrar.`
              : 'Complete your registration form and submit your credentials.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {!latestApp ? (
            <Link
              to="/dashboard/application"
              className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-emerald-600 hover:bg-emerald-500 shadow-lg shadow-emerald-600/30 transition"
            >
              Start Application
            </Link>
          ) : needsCorrection ? (
            <Link
              to="/dashboard/application"
              className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-orange-600 hover:bg-orange-500 shadow-lg shadow-orange-600/30 transition"
            >
              Update Documents
            </Link>
          ) : (
            <Link
              to="/dashboard/application"
              className="px-5 py-2.5 rounded-xl font-bold text-xs text-white bg-[#0075ff] hover:bg-[#0060df] shadow-md shadow-blue-500/30 transition"
            >
              View Application
            </Link>
          )}

          <Link
            to="/dashboard/profile"
            className="px-4 py-2.5 rounded-xl font-bold text-xs text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 transition"
          >
            My Profile
          </Link>
        </div>
      </div>

      {/* 2. Key Metrics Overview (4 Simple Cards) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Student ID No */}
        <div className="vision-card rounded-2xl p-4 border border-white/10 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Student ID No
          </span>
          <span className="text-base font-mono font-black text-[#00d8d6] block truncate">
            {studentId || 'Pending'}
          </span>
          <span className="text-[11px] text-slate-400 block">
            {isAdmitted ? 'Official Trainee ID' : 'Assigned upon approval'}
          </span>
        </div>

        {/* Program & Trade */}
        <div className="vision-card rounded-2xl p-4 border border-white/10 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Program & Trade
          </span>
          <span className="text-sm font-bold text-white block truncate">
            {latestApp?.occupation?.name || 'Not Selected'}
          </span>
          <span className="text-[11px] text-amber-300 block truncate">
            {latestApp?.qualification_level?.name || 'Level I'}
          </span>
        </div>

        {/* Application Status */}
        <div className="vision-card rounded-2xl p-4 border border-white/10 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Application Status
          </span>
          <div className="pt-0.5">
            {latestApp ? getStatusBadge(appStatus) : <span className="text-xs text-slate-400">Not Started</span>}
          </div>
          <span className="text-[11px] font-mono text-slate-400 block truncate">
            {latestApp ? `#${latestApp.application_number}` : '—'}
          </span>
        </div>

        {/* Documents */}
        <div className="vision-card rounded-2xl p-4 border border-white/10 space-y-1">
          <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider block">
            Documents
          </span>
          <span className="text-base font-bold text-emerald-400 block">
            {docsCount} / 4 Files
          </span>
          <span className="text-[11px] text-slate-400 block">
            {docsCount >= 3 ? 'Requirements met' : 'Upload remaining files'}
          </span>
        </div>
      </div>

      {/* 3. Official Notice (If Admitted) */}
      {isAdmitted && (
        <div className="vision-card rounded-2xl p-5 border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <h3 className="text-sm font-bold text-white">Physical Student ID Card Ready</h3>
            </div>
            <p className="text-xs text-slate-300">
              Your official PVC card is printed and certified by the Registrar. Please collect it in person at the Registrar's Office on campus.
            </p>
          </div>
          <div className="px-3.5 py-1.5 rounded-xl bg-black/30 border border-emerald-500/30 text-emerald-300 text-xs font-mono font-bold shrink-0">
            ID: {studentId}
          </div>
        </div>
      )}

      {/* 4. Two Main Content Cards: Application Details & Required Documents */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Application Details (7 Cols) */}
        <div className="lg:col-span-7 vision-card rounded-3xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Application Details
            </h2>
            {latestApp && (
              <span className="text-xs text-slate-400 font-mono">
                {latestApp.application_number}
              </span>
            )}
          </div>

          {latestApp ? (
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="text-slate-400 block text-[11px]">Department:</span>
                <span className="font-semibold text-white mt-0.5 block truncate">
                  {latestApp.department?.name || '—'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Occupation / Trade:</span>
                <span className="font-semibold text-amber-300 mt-0.5 block truncate">
                  {latestApp.occupation?.name || '—'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">TVET Level:</span>
                <span className="font-semibold text-[#00d8d6] mt-0.5 block">
                  {latestApp.qualification_level?.name || 'Level I'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Academic Intake:</span>
                <span className="font-semibold text-white mt-0.5 block">
                  {latestApp.admission_period?.academic_year || '2026/2027'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Submitted Date:</span>
                <span className="font-semibold text-slate-300 mt-0.5 block">
                  {latestApp.submitted_at 
                    ? new Date(latestApp.submitted_at).toLocaleDateString('en-GB')
                    : 'Draft'}
                </span>
              </div>

              <div>
                <span className="text-slate-400 block text-[11px]">Campus:</span>
                <span className="font-semibold text-slate-300 mt-0.5 block">
                  Hawa Gelan Main Campus
                </span>
              </div>
            </div>
          ) : (
            <div className="py-6 text-center text-xs text-slate-400">
              No active application. Start your registration form to apply.
            </div>
          )}

          <div className="pt-2 border-t border-white/5 flex items-center justify-between">
            <Link
              to="/dashboard/applications"
              className="text-xs text-[#0075ff] hover:text-[#00d8d6] font-bold transition"
            >
              View Application History &rarr;
            </Link>
          </div>
        </div>

        {/* Right: Document Checklist (5 Cols) */}
        <div className="lg:col-span-5 vision-card rounded-3xl p-6 border border-white/10 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <h2 className="text-sm font-bold text-white uppercase tracking-wider">
              Document Checklist
            </h2>
            <Link
              to="/dashboard/application"
              className="text-xs font-bold text-[#0075ff] hover:text-[#00d8d6]"
            >
              Upload
            </Link>
          </div>

          <div className="space-y-2.5 text-xs">
            {[
              { name: 'Grade 10/12 Certificate', done: hasCertificate },
              { name: 'Academic Transcript', done: hasTranscript },
              { name: 'Kebele / National ID', done: hasIdCard },
              { name: 'Passport Photograph', done: hasPhotoDoc },
            ].map((doc, idx) => (
              <div
                key={idx}
                className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] border border-white/5"
              >
                <span className="font-medium text-slate-300">{doc.name}</span>
                <span
                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    doc.done
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}
                >
                  {doc.done ? 'Attached' : 'Pending'}
                </span>
              </div>
            ))}
          </div>

          <div className="pt-1 text-[11px] text-slate-400">
            <span>Minimum 3 verified documents required for admission.</span>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboardHomePage;
