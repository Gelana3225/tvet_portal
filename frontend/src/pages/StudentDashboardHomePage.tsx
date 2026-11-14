import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { applicationApi, profileApi, referenceApi } from '../services/api';
import StudentIDCardModal, { resolvePhotoUrl } from '../components/StudentIDCardModal';

const StudentDashboardHomePage: React.FC = () => {
  const { user } = useAuth();
  const [profile, setProfile] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [activePeriod, setActivePeriod] = useState<any>(null);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showIDModal, setShowIDModal] = useState(false);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [profileRes, appsRes, periodRes, deptsRes] = await Promise.allSettled([
        profileApi.getProfile(),
        applicationApi.getApplications(),
        referenceApi.getActiveAdmissionPeriod(),
        referenceApi.getDepartments(),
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
      if (deptsRes.status === 'fulfilled' && deptsRes.value?.departments) {
        setDepartments(deptsRes.value.departments);
      }
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; dot: string; label: string; text: string }> = {
      draft: { bg: 'bg-slate-500/15 border-slate-500/30', dot: 'bg-slate-400', label: 'Draft (Incomplete)', text: 'text-slate-300' },
      submitted: { bg: 'bg-[#0075ff]/15 border-[#0075ff]/30', dot: 'bg-[#0075ff] animate-ping', label: 'Submitted (Pending Review)', text: 'text-[#0075ff]' },
      under_review: { bg: 'bg-amber-500/15 border-amber-500/30', dot: 'bg-amber-400', label: 'Under Review', text: 'text-amber-400' },
      correction_required: { bg: 'bg-orange-500/15 border-orange-500/30', dot: 'bg-orange-400', label: 'Action Required (Correction Needed)', text: 'text-orange-400' },
      approved: { bg: 'bg-emerald-500/15 border-emerald-500/30', dot: 'bg-emerald-400', label: 'Admitted & Approved', text: 'text-emerald-400' },
      rejected: { bg: 'bg-rose-500/15 border-rose-500/30', dot: 'bg-rose-400', label: 'Not Admitted', text: 'text-rose-400' },
    };
    const c = config[status] || config.draft;
    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold border ${c.bg} ${c.text}`}>
        <span className={`w-1.5 h-1.5 rounded-full mr-2 ${c.dot}`}></span>
        {c.label}
      </span>
    );
  };

  const latestApp = applications.length > 0 ? applications[0] : null;

  if (loading) {
    return (
      <div className="flex flex-col justify-center items-center py-24 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#0075ff]/10 border border-[#0075ff]/20 flex items-center justify-center animate-spin">
          <div className="w-6 h-6 border-2 border-[#0075ff] border-t-transparent rounded-full"></div>
        </div>
        <div className="text-center">
          <p className="text-sm font-bold text-white">Loading Your Admission Portal...</p>
          <p className="text-xs text-slate-400 mt-1">Please wait a moment</p>
        </div>
      </div>
    );
  }

  const candidateFirstName = profile?.first_name 
    ? profile.first_name 
    : user?.name ? user.name.split(' ')[0] : 'Student';

  // 6-Step Registration Flags
  const isPersonalComplete = !!(profile && profile.first_name && profile.father_name && profile.gender && profile.date_of_birth);
  const isProgramSelected = !!(latestApp && (latestApp.department_id || latestApp.department) && (latestApp.occupation_id || latestApp.occupation) && (latestApp.qualification_level_id || latestApp.qualification_level));
  const isEducationComplete = !!(latestApp && (
    latestApp.primary_school_name || 
    latestApp.secondary_school_name || 
    latestApp.preparatory_school_name || 
    latestApp.previous_school_name
  ));
  const isEmergencyComplete = !!(
    profile && 
    (profile.phone || profile.phone_number) && 
    (profile.emergency_contact_name || profile.emergency_contact?.name)
  );
  const uploadedDocs = latestApp?.documents || [];
  const hasTranscript = !!uploadedDocs.some((d: any) => d.document_type === 'transcript');
  const hasCertificate = !!uploadedDocs.some((d: any) => d.document_type === 'certificate');
  const hasIdCard = !!uploadedDocs.some((d: any) => d.document_type === 'id_card' || d.document_type === 'kebele');
  const hasPhotoDoc = !!(profile?.photo_url || profile?.profile_photo_path || uploadedDocs.some((d: any) => d.document_type === 'photo'));
  const docsVerifiedCount = [hasTranscript, hasCertificate, hasIdCard, hasPhotoDoc].filter(Boolean).length;
  const docsPercentage = Math.round((docsVerifiedCount / 4) * 100);
  const isDocsComplete = docsVerifiedCount >= 3;

  const hasApplication = !!latestApp;
  const appStatus = latestApp?.current_status || latestApp?.status || '';
  const isSubmitted = !!(latestApp && appStatus && appStatus !== 'draft');
  const isAdmitted = !!(latestApp && appStatus === 'approved');
  const needsCorrection = !!(latestApp && appStatus === 'correction_required');

  // Overall completion tracking (6 steps)
  const stepsCompleted = [
    isPersonalComplete,
    isProgramSelected,
    isEducationComplete,
    isEmergencyComplete,
    isDocsComplete,
    isSubmitted
  ].filter(Boolean).length;
  const completionPercentage = Math.round((stepsCompleted / 6) * 100);

  // Fallback departments in case API response is pending or empty
  const defaultDepartments = [
    { id: 1, code: 'AGRI', name: 'Agricultural Technology', occupations_count: 4, applications_count: 14 },
    { id: 2, code: 'MFG', name: 'Manufacturing & Industrial Technology', occupations_count: 5, applications_count: 9 },
    { id: 3, code: 'ICT', name: 'Information & Communication Technology', occupations_count: 4, applications_count: 22 },
    { id: 4, code: 'CONST', name: 'Construction & Building Technology', occupations_count: 3, applications_count: 11 },
    { id: 5, code: 'TEXTILE', name: 'Textile & Garment Technology', occupations_count: 3, applications_count: 7 },
  ];
  const displayDepartments = departments.length > 0 ? departments : defaultDepartments;
  const maxDeptApps = Math.max(...displayDepartments.map((d: any) => d.applications_count || 10), 20);

  // Selected Department matching
  const selectedDeptId = latestApp?.department_id || latestApp?.department?.id;
  const selectedDeptCode = latestApp?.department?.code;

  // Governance Stage (1 to 5)
  const governanceStage = isAdmitted ? 5 : appStatus === 'under_review' ? 4 : isSubmitted ? 3 : stepsCompleted >= 4 ? 2 : 1;

  return (
    <div className="space-y-6 max-w-7xl mx-auto">
      {/* =========================================================================
          HERO BANNER: ACTION-DRIVEN REGISTRATION HERO
      ========================================================================= */}
      <div className="vision-card-glow rounded-3xl p-6 sm:p-8 relative overflow-hidden border border-[#0075ff]/30">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center space-x-2 px-3 py-1 rounded-full bg-[#0075ff]/20 text-[#00d8d6] text-xs font-bold border border-[#0075ff]/30">
              <span className="w-2 h-2 rounded-full bg-[#00d8d6] animate-pulse"></span>
              <span>{activePeriod ? `${activePeriod.name} (${activePeriod.academic_year})` : 'Fall 2026 Admissions Open'}</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
              Welcome, {candidateFirstName}!
            </h1>

            <p className="text-sm text-slate-300 leading-relaxed">
              {!hasApplication
                ? 'Welcome to Hawa Gelan TVET College. Complete your 6-step registration below to apply for upcoming vocational programs.'
                : needsCorrection
                ? 'The Admissions Office has reviewed your file and requested adjustments on your documents.'
                : isAdmitted
                ? `Congratulations! You have been officially admitted to Hawa Gelan TVET College. Your Student ID has been generated.`
                : isSubmitted
                ? `Your application #${latestApp.application_number} is currently with the Registrar Admissions Committee.`
                : 'You have an application in progress. Complete your document uploads to submit it for review.'}
            </p>
          </div>

          {/* Primary Action Button */}
          <div className="shrink-0 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            {!hasApplication ? (
              <Link
                to="/dashboard/application"
                className="inline-flex items-center justify-center px-6 py-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-sm font-bold rounded-2xl shadow-xl shadow-emerald-500/30 transition transform hover:-translate-y-0.5"
              >
                <span>Open Application Portal</span>
              </Link>
            ) : needsCorrection ? (
              <Link
                to="/dashboard/application"
                className="inline-flex items-center justify-center px-6 py-3.5 bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold rounded-2xl shadow-xl shadow-orange-500/30 transition"
              >
                <span>Fix & Resubmit Documents</span>
              </Link>
            ) : !isSubmitted ? (
              <Link
                to="/dashboard/application"
                className="inline-flex items-center justify-center px-6 py-3.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-sm font-bold rounded-2xl shadow-xl shadow-emerald-500/30 transition transform hover:-translate-y-0.5"
              >
                <span>Continue Application</span>
              </Link>
            ) : isAdmitted ? (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowIDModal(true)}
                  className="inline-flex items-center justify-center px-5 py-3 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-xs font-bold rounded-2xl shadow-lg shadow-emerald-500/30 transition transform hover:-translate-y-0.5 cursor-pointer"
                >
                  <span>View Student ID Badge</span>
                </button>
                <Link
                  to="/dashboard/application"
                  className="inline-flex items-center justify-center px-4 py-3 bg-white/10 hover:bg-white/20 text-white text-xs font-bold rounded-2xl border border-white/20 transition"
                >
                  <span>Application Dossier</span>
                </Link>
              </div>
            ) : (
              <Link
                to="/dashboard/application"
                className="inline-flex items-center justify-center px-6 py-3.5 bg-white/10 hover:bg-white/20 text-white text-sm font-bold rounded-2xl border border-white/20 transition"
              >
                <span>View Submitted Dossier</span>
              </Link>
            )}
          </div>
        </div>
      </div>

      {/* =========================================================================
          GRAPHICAL COMMAND CENTER: READINESS DIAL & DOCUMENT PORTFOLIO CHARTS
      ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Tool 1: Application Readiness Radial Gauge & Component Breakdown (7 cols) */}
        <div className="lg:col-span-7 vision-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-[#0075ff]"></span>
                <h2 className="text-base font-bold text-white tracking-tight">Dossier Readiness Gauge</h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">Calculated verification index across 6 mandatory components</p>
            </div>
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-bold border ${
              completionPercentage === 100
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                : completionPercentage >= 50
                ? 'bg-[#0075ff]/20 text-[#00d8d6] border-[#0075ff]/30'
                : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
            }`}>
              <span className="w-1.5 h-1.5 rounded-full mr-2 bg-current animate-pulse"></span>
              {completionPercentage === 100 ? 'Verified & Complete' : `${stepsCompleted}/6 Milestones Done`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            {/* SVG Circular Radial Gauge */}
            <div className="md:col-span-5 flex flex-col items-center justify-center relative">
              <div className="relative w-36 h-36 flex items-center justify-center">
                <svg className="w-36 h-36 transform -rotate-90 overflow-visible" viewBox="0 0 120 120">
                  <defs>
                    <linearGradient id="readinessDialGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0075ff" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                    <filter id="readinessGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#10b981" floodOpacity="0.4" />
                    </filter>
                  </defs>

                  {/* Background Track Arc */}
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="10"
                  />

                  {/* Filled Dynamic Neon Arc */}
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="url(#readinessDialGrad)"
                    strokeWidth="10"
                    strokeDasharray={301.6}
                    strokeDashoffset={301.6 - (completionPercentage / 100) * 301.6}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                    filter="url(#readinessGlow)"
                  />
                </svg>

                {/* Center Score Readout */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-3xl font-black text-white tracking-tight">{completionPercentage}%</span>
                  <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400 mt-0.5">READINESS</span>
                </div>
              </div>

              <div className="mt-3 text-center">
                <span className="text-[11px] font-semibold text-slate-300">
                  {completionPercentage === 100 
                    ? 'All requirements satisfied' 
                    : `${6 - stepsCompleted} pending section${6 - stepsCompleted > 1 ? 's' : ''} to finalize`}
                </span>
              </div>
            </div>

            {/* 6-Part Component Breakdown Bars */}
            <div className="md:col-span-7 space-y-2.5">
              {[
                { num: '01', key: 'personal', name: 'Personal & Residence', done: isPersonalComplete, preview: profile?.first_name ? `${profile.first_name} ${profile.father_name}` : 'Not filled' },
                { num: '02', key: 'program', name: 'TVET Trade Selection', done: isProgramSelected, preview: latestApp?.occupation?.name || 'Not selected' },
                { num: '03', key: 'education', name: 'Education Credentials', done: isEducationComplete, preview: latestApp?.secondary_school_name || 'Not recorded' },
                { num: '04', key: 'emergency', name: 'Emergency Contact', done: isEmergencyComplete, preview: profile?.phone_number || profile?.phone || 'Not added' },
                { num: '05', key: 'documents', name: 'Document Portfolio', done: isDocsComplete, preview: `${docsVerifiedCount}/4 verified`, percent: docsPercentage },
                { num: '06', key: 'agreement', name: 'Declaration & Status', done: isSubmitted, preview: isAdmitted ? 'Admitted' : isSubmitted ? 'In Review' : 'Draft' },
              ].map((step) => {
                const itemPercent = step.percent !== undefined ? step.percent : step.done ? 100 : 0;
                return (
                  <Link
                    key={step.key}
                    to={`/dashboard/application?tab=${step.key}`}
                    className="group block p-2 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 hover:border-[#0075ff]/40 transition"
                  >
                    <div className="flex items-center justify-between text-xs mb-1">
                      <div className="flex items-center space-x-2">
                        <span className="font-mono text-[10px] font-bold text-slate-400 group-hover:text-[#00d8d6]">{step.num}</span>
                        <span className="font-semibold text-white truncate max-w-[140px] sm:max-w-[180px]">{step.name}</span>
                      </div>
                      <div className="flex items-center space-x-2">
                        <span className="text-[10px] text-slate-400 truncate max-w-[100px] text-right">{step.preview}</span>
                        <span className={`w-2 h-2 rounded-full ${step.done ? 'bg-emerald-400' : 'bg-slate-600'}`}></span>
                      </div>
                    </div>
                    {/* Horizontal Bar */}
                    <div className="w-full h-1.5 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          step.done ? 'bg-gradient-to-r from-emerald-500 to-emerald-400' : itemPercent > 0 ? 'bg-amber-400' : 'bg-transparent'
                        }`}
                        style={{ width: `${itemPercent}%` }}
                      />
                    </div>
                  </Link>
                );
              })}
            </div>
          </div>
        </div>

        {/* Tool 2: Document Verification Portfolio Donut Chart (5 cols) */}
        <div className="lg:col-span-5 vision-card rounded-3xl p-6 sm:p-7 flex flex-col justify-between space-y-6">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <h2 className="text-base font-bold text-white tracking-tight">Document Verification</h2>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">Required academic and identity credentials</p>
            </div>
            <Link
              to="/dashboard/application?tab=documents"
              className="text-[11px] font-bold text-[#00d8d6] hover:underline"
            >
              Upload &rarr;
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-around gap-6">
            {/* SVG Donut Ring Chart */}
            <div className="relative w-32 h-32 flex items-center justify-center shrink-0">
              <svg className="w-32 h-32 transform -rotate-90 overflow-visible" viewBox="0 0 100 100">
                <defs>
                  <linearGradient id="docDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#00d8d6" />
                  </linearGradient>
                </defs>

                {/* Track */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="8"
                />

                {/* Filled Segment */}
                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="url(#docDonutGrad)"
                  strokeWidth="8"
                  strokeDasharray={238.76}
                  strokeDashoffset={238.76 - (docsPercentage / 100) * 238.76}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>

              {/* Center Readout */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-2xl font-black text-white">{docsVerifiedCount}/4</span>
                <span className="text-[9px] font-mono font-bold uppercase tracking-wider text-slate-400">VERIFIED</span>
              </div>
            </div>

            {/* 4 File Status Pill Grid */}
            <div className="w-full space-y-2 text-xs">
              {[
                { name: 'Grade 10/12 Certificate', done: hasCertificate },
                { name: 'Academic Transcript', done: hasTranscript },
                { name: 'Kebele / National ID Card', done: hasIdCard },
                { name: 'Passport Profile Photograph', done: hasPhotoDoc },
              ].map((doc, idx) => (
                <Link
                  key={idx}
                  to="/dashboard/application?tab=documents"
                  className="flex items-center justify-between p-2 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/5 transition"
                >
                  <div className="flex items-center space-x-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${doc.done ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
                    <span className="text-slate-200 text-xs truncate max-w-[140px]">{doc.name}</span>
                  </div>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                    doc.done
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                  }`}>
                    {doc.done ? 'Verified' : 'Pending'}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
            <span>Minimum 3 files required for submission</span>
            <span className="font-bold text-white">{docsPercentage}% Verified</span>
          </div>
        </div>
      </div>

      {/* =========================================================================
          TVET DEPARTMENT & TRADE ALLOCATION DISTRIBUTION BAR GRAPH
      ========================================================================= */}
      <div className="vision-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#00d8d6]"></span>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">TVET Department & Trade Allocation</h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Active vocational faculties with program capacity distribution and your enrolled placement
            </p>
          </div>

          {latestApp?.department && (
            <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
              <span>Your Placement: <strong className="text-white">{latestApp.department?.name}</strong> • {latestApp.occupation?.name}</span>
            </div>
          )}
        </div>

        {/* Horizontal Department Bars */}
        <div className="space-y-3 pt-1">
          {displayDepartments.map((dept: any) => {
            const isSelected = selectedDeptId === dept.id || (selectedDeptCode && selectedDeptCode === dept.code);
            const count = dept.applications_count || 10;
            const barWidthPercent = Math.min(Math.max(Math.round((count / maxDeptApps) * 100), 22), 100);

            return (
              <Link
                key={dept.id || dept.code}
                to="/dashboard/application?tab=program"
                className={`group block p-3.5 rounded-2xl border transition-all duration-300 ${
                  isSelected
                    ? 'bg-gradient-to-r from-emerald-500/[0.12] to-transparent border-emerald-500/40 shadow-lg shadow-emerald-500/10'
                    : 'bg-white/[0.02] hover:bg-white/[0.05] border-white/5 hover:border-white/15'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs mb-2">
                  <div className="flex items-center space-x-2.5">
                    <span className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                      isSelected
                        ? 'bg-emerald-500 text-white'
                        : 'bg-white/10 text-slate-300 group-hover:text-white'
                    }`}>
                      {dept.code}
                    </span>
                    <span className="font-bold text-white text-sm">{dept.name}</span>
                    {isSelected && (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                        Selected Program
                      </span>
                    )}
                  </div>

                  <div className="flex items-center space-x-3 text-slate-400 text-xs">
                    <span>{dept.occupations_count || 3} Occupations / Trades</span>
                    <span className="font-mono text-slate-300">{count} Applications</span>
                  </div>
                </div>

                {/* Horizontal Progress Bar */}
                <div className="w-full h-2.5 rounded-full bg-white/5 overflow-hidden p-0.5 border border-white/5">
                  <div
                    className={`h-full rounded-full transition-all duration-700 ${
                      isSelected
                        ? 'bg-gradient-to-r from-emerald-500 via-[#00d8d6] to-[#0075ff] shadow-sm shadow-emerald-500/50'
                        : 'bg-gradient-to-r from-[#0075ff]/40 to-[#0075ff]/80 group-hover:from-[#0075ff] group-hover:to-[#00d8d6]'
                    }`}
                    style={{ width: `${barWidthPercent}%` }}
                  />
                </div>
              </Link>
            );
          })}
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-white/5 text-xs">
          <span className="text-slate-400">Click any faculty to view or adjust your vocational trade preferences</span>
          <Link
            to="/dashboard/application?tab=program"
            className="font-bold text-[#0075ff] hover:text-[#00d8d6] transition flex items-center space-x-1"
          >
            <span>Change / View TVET Trade</span>
            <span>&rarr;</span>
          </Link>
        </div>
      </div>

      {/* =========================================================================
          6-STATION MILESTONE WORKFLOW PIPELINE (GRAPHICAL PROCESS FLOW)
      ========================================================================= */}
      <div className="vision-card rounded-3xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#0075ff]"></span>
              <h2 className="text-base sm:text-lg font-bold text-white tracking-tight">Milestone Workflow Pipeline</h2>
            </div>
            <p className="text-xs text-slate-400 mt-1">
              Interactive process flow tracking each mandatory checkpoint in your college registration
            </p>
          </div>

          <div className="flex items-center space-x-2">
            <span className="text-xs font-mono text-slate-400">Phase Completion:</span>
            <span className="text-xs font-bold text-emerald-400">{stepsCompleted} / 6 Stations Cleared</span>
          </div>
        </div>

        {/* 6 Connected Milestone Stations */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-3.5">
          {[
            {
              num: '01',
              key: 'personal',
              title: 'Biodata & Origin',
              metric: profile?.first_name ? `${profile.first_name} ${profile.father_name}` : 'Pending Name',
              subMetric: profile?.woreda ? `Woreda: ${profile.woreda}` : 'Kebele pending',
              done: isPersonalComplete,
              icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z" />
                </svg>
              ),
            },
            {
              num: '02',
              key: 'program',
              title: 'TVET Trade',
              metric: latestApp?.occupation?.name || 'Pending Trade',
              subMetric: latestApp?.qualification_level?.name || 'Level I',
              done: isProgramSelected,
              icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4" />
                </svg>
              ),
            },
            {
              num: '03',
              key: 'education',
              title: 'School Record',
              metric: latestApp?.secondary_school_name || latestApp?.primary_school_name || 'Pending School',
              subMetric: latestApp?.secondary_completion_year ? `Year: ${latestApp.secondary_completion_year}` : 'Grades pending',
              done: isEducationComplete,
              icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 14l9-5-9-5-9 5 9 5z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 14l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M12 14v7" />
                </svg>
              ),
            },
            {
              num: '04',
              key: 'emergency',
              title: 'Emergency Contact',
              metric: profile?.phone_number || profile?.phone || 'Phone pending',
              subMetric: profile?.emergency_contact_name || profile?.emergency_contact?.name || 'Guardian pending',
              done: isEmergencyComplete,
              icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
                </svg>
              ),
            },
            {
              num: '05',
              key: 'documents',
              title: 'Document Portfolio',
              metric: `${docsVerifiedCount} of 4 Attached`,
              subMetric: hasPhotoDoc ? 'Photo attached' : 'Photo pending',
              done: isDocsComplete,
              icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              ),
            },
            {
              num: '06',
              key: 'agreement',
              title: 'Official ID & Status',
              metric: isAdmitted ? (latestApp?.student?.student_id || 'HTC-2026') : isSubmitted ? 'In Review' : 'Draft Dossier',
              subMetric: isAdmitted ? 'Matriculated' : isSubmitted ? `#${latestApp?.application_number}` : 'Declaration ready',
              done: isSubmitted,
              icon: (
                <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                </svg>
              ),
            },
          ].map((station) => (
            <Link
              key={station.key}
              to={`/dashboard/application?tab=${station.key}`}
              className={`group p-3.5 rounded-2xl border transition-all duration-200 flex flex-col justify-between space-y-3 ${
                station.done
                  ? 'bg-emerald-500/[0.06] border-emerald-500/30 hover:border-emerald-500/60'
                  : 'bg-white/[0.02] border-white/10 hover:border-[#0075ff]/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-bold text-slate-400 group-hover:text-white">
                  {station.num}
                </span>
                <span className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  station.done
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/20 text-amber-300'
                }`}>
                  <span className={`w-1 h-1 rounded-full ${station.done ? 'bg-emerald-400' : 'bg-amber-400'}`}></span>
                  <span>{station.done ? 'Clear' : 'Pending'}</span>
                </span>
              </div>

              <div className="flex items-center space-x-2.5">
                <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                  station.done
                    ? 'bg-emerald-500/20 text-emerald-400'
                    : 'bg-white/5 text-slate-400 group-hover:text-[#0075ff]'
                }`}>
                  {station.icon}
                </div>
                <div className="min-w-0">
                  <h3 className="text-xs font-bold text-white truncate">{station.title}</h3>
                  <p className="text-[11px] font-semibold text-slate-300 truncate">{station.metric}</p>
                </div>
              </div>

              <div className="pt-1 border-t border-white/5 flex items-center justify-between text-[10px] text-slate-400 group-hover:text-white">
                <span className="truncate">{station.subMetric}</span>
                <span className="font-bold text-xs leading-none">&rarr;</span>
              </div>
            </Link>
          ))}
        </div>
      </div>

      {/* =========================================================================
          ADMISSION COMMITTEE GOVERNANCE REVIEW LIFECYCLE METER
      ========================================================================= */}
      <div className="vision-card rounded-3xl p-6 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#0075ff]"></span>
              <h2 className="text-base font-bold text-white tracking-tight">Institutional Governance & Review Lifecycle</h2>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">Formal stages through the Hawa Gelan Registrar Admissions Committee</p>
          </div>
          {latestApp && getStatusBadge(appStatus)}
        </div>

        {/* 5-Phase Process Stepper */}
        <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 pt-2">
          {[
            { phase: 1, name: 'Dossier Draft', desc: 'Initial candidate profile' },
            { phase: 2, name: 'Submission', desc: 'Locked by applicant' },
            { phase: 3, name: 'Registrar Audit', desc: 'Credentials verified' },
            { phase: 4, name: 'Board Decision', desc: 'Academic scoring' },
            { phase: 5, name: 'Student ID Issued', desc: 'Matriculated & enrolled' },
          ].map((stg) => {
            const isPassed = governanceStage >= stg.phase;
            const isCurrent = governanceStage === stg.phase;

            return (
              <div
                key={stg.phase}
                className={`p-3.5 rounded-2xl border transition-all ${
                  isPassed
                    ? 'bg-emerald-500/[0.08] border-emerald-500/30 text-white'
                    : 'bg-white/[0.02] border-white/5 text-slate-500'
                } ${isCurrent ? 'ring-1 ring-[#0075ff] shadow-md shadow-blue-500/20' : ''}`}
              >
                <div className="flex items-center justify-between mb-2">
                  <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${
                    isPassed ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-400'
                  }`}>
                    {isPassed ? (
                      <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      stg.phase
                    )}
                  </span>
                  {isCurrent && (
                    <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold bg-[#0075ff]/20 text-[#00d8d6]">
                      Current
                    </span>
                  )}
                </div>
                <h4 className={`text-xs font-bold ${isPassed ? 'text-white' : 'text-slate-400'}`}>{stg.name}</h4>
                <p className="text-[10px] text-slate-400 mt-0.5 leading-tight">{stg.desc}</p>
              </div>
            );
          })}
        </div>

        {/* Action strip if admitted or submitted */}
        {isAdmitted && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/20 to-[#0075ff]/20 border border-emerald-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-xs font-bold text-emerald-400 uppercase tracking-wider block">Official Admission Cleared</span>
              <p className="text-sm font-bold text-white mt-0.5">
                Matriculation Student ID: <span className="font-mono text-amber-300">{latestApp?.student?.student_id || 'HTC-2026-0001'}</span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowIDModal(true)}
              className="px-5 py-2.5 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-500/30 transition cursor-pointer shrink-0"
            >
              <span>View Official Student ID Badge</span>
            </button>
          </div>
        )}
      </div>

      {/* =========================================================================
          ROW 3: APPLICATION STATUS DETAILS & CONTACT SUPPORT
      ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left: Current Application Summary */}
        <div className="lg:col-span-2 vision-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h3 className="text-base font-bold text-white">My Active Application</h3>
              <p className="text-xs text-slate-400 mt-0.5">Summary of your current application dossier</p>
            </div>
            {latestApp && getStatusBadge(appStatus)}
          </div>

          {latestApp ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div>
                  <span className="text-slate-500 uppercase text-[10px] font-bold block">Application Number</span>
                  <span className="font-mono text-sm font-bold text-[#0075ff] mt-0.5 block">{latestApp.application_number}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase text-[10px] font-bold block">Department</span>
                  <span className="text-sm font-semibold text-white mt-0.5 block">{latestApp.department?.name || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase text-[10px] font-bold block">Occupation / Trade</span>
                  <span className="text-sm font-semibold text-white mt-0.5 block">{latestApp.occupation?.name || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase text-[10px] font-bold block">Qualification Level</span>
                  <span className="text-sm font-semibold text-[#00d8d6] mt-0.5 block">{latestApp.qualification_level?.name || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase text-[10px] font-bold block">Admission Period</span>
                  <span className="text-sm font-semibold text-white mt-0.5 block">{latestApp.admission_period?.name || 'Current Intake'}</span>
                </div>
                <div>
                  <span className="text-slate-500 uppercase text-[10px] font-bold block">Documents Attached</span>
                  <span className="text-sm font-semibold text-white mt-0.5 block">{latestApp.documents?.length || 0} Files</span>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between border-t border-white/5">
                <span className="text-xs text-slate-400">
                  {latestApp.submitted_at 
                    ? `Submitted on: ${new Date(latestApp.submitted_at).toLocaleDateString('en-GB')}` 
                    : 'Application is currently in draft mode'}
                </span>
                <Link
                  to={`/dashboard/applications/${latestApp.id}`}
                  className="inline-flex items-center space-x-1.5 px-4 py-2 rounded-xl bg-[#0075ff]/20 hover:bg-[#0075ff] text-[#0075ff] hover:text-white text-xs font-bold transition border border-[#0075ff]/30"
                >
                  <span>Open Full Application &rarr;</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="py-8 text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-[#0075ff]/10 flex items-center justify-center mx-auto text-[#0075ff]">
                <svg className="w-6 h-6 text-[#0075ff]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                </svg>
              </div>
              <p className="text-xs text-slate-400 max-w-sm mx-auto">
                You have not started an application yet. Click the button below to choose your desired vocational trade.
              </p>
              <Link
                to="/dashboard/application"
                className="inline-flex items-center space-x-2 px-5 py-2.5 bg-[#0075ff] hover:bg-[#0060df] text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-500/30 transition"
              >
                <span>Start New Application</span>
              </Link>
            </div>
          )}
        </div>

        {/* Right: Help & Registrar Contact */}
        <div className="vision-card rounded-3xl p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-3">
            <div className="flex items-center space-x-2">
              <div className="w-8 h-8 rounded-xl bg-[#0075ff]/20 text-[#0075ff] flex items-center justify-center font-bold">
                <svg className="w-4 h-4 text-[#0075ff]" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                </svg>
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Need Help Registering?</h3>
                <p className="text-[11px] text-slate-400">Registrar Admissions Help Desk</p>
              </div>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              If you have questions about required documents, TVET qualification levels, or deadlines, contact our admissions office:
            </p>

            <div className="space-y-2 text-xs text-slate-300 pt-1">
              <div className="flex items-center space-x-2">
                <span className="text-slate-500 font-medium">Phone:</span>
                <span className="font-semibold text-white">+251 91 100 0000 / 025 111 2233</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-slate-500 font-medium">Email:</span>
                <span className="font-semibold text-[#00d8d6]">admissions@hawagalantvt.edu.et</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-slate-500 font-medium">Campus:</span>
                <span className="text-white">Hawa Gelan Main Campus, Registrar Office</span>
              </div>
              <div className="flex items-center space-x-2">
                <span className="text-slate-500 font-medium">Hours:</span>
                <span className="text-slate-300">Mon - Fri: 8:30 AM - 5:00 PM</span>
              </div>
            </div>
          </div>

          <div className="pt-3 border-t border-white/5">
            <a
              href="https://hawagalantvt.edu.et"
              target="_blank"
              rel="noopener noreferrer"
              className="w-full inline-flex items-center justify-center py-2 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs font-semibold border border-white/10 transition"
            >
              ← Visit College Website
            </a>
          </div>
        </div>
      </div>

      {/* Official Student ID Badge Modal for Admitted Student */}
      {showIDModal && latestApp && (
        <StudentIDCardModal
          student={{
            id: latestApp.student?.id || 1,
            student_id: latestApp.student?.student_id || 'HTC-2026-0001',
            full_name: profile?.full_name || user?.name || 'Trainee',
            first_name: profile?.first_name || '',
            father_name: profile?.father_name || '',
            grandfather_name: profile?.grandfather_name || '',
            email: user?.email || '',
            phone: profile?.phone_number || profile?.phone || '',
            gender: profile?.gender || 'Male',
            date_of_birth: profile?.date_of_birth || '01/01/2000',
            nationality: profile?.nationality || 'Ethiopian',
            region: profile?.region || 'Oromia',
            zone: profile?.zone || 'Kelem Wollega',
            woreda: profile?.woreda || 'Hawa Gelan',
            kebele: profile?.kebele || '01',
            house_number: profile?.house_number || '',
            emergency_contact_name: profile?.emergency_contact_name || '',
            emergency_contact_phone: profile?.emergency_contact_phone || '',
            emergency_contact_relationship: profile?.emergency_contact_relationship || '',
            department: latestApp.department?.name || 'Agricultural Technology',
            department_code: latestApp.department?.code || '',
            occupation: latestApp.occupation?.name || 'Animal Production',
            occupation_code: latestApp.occupation?.code || '',
            qualification_level: latestApp.qualification_level?.name || 'Level I',
            academic_year: latestApp.admission_period?.academic_year || '2026/2027',
            enrollment_date: latestApp.reviewed_at ? new Date(latestApp.reviewed_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
            issue_date: latestApp.reviewed_at ? new Date(latestApp.reviewed_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
            expiry_date: `30/06/${new Date().getFullYear() + 3}`,
            photo_url: resolvePhotoUrl(profile?.photo_url || profile?.profile_photo_path || latestApp.documents?.find((d: any) => d.document_type === 'photo')?.file_url),
            status: latestApp.student?.status || 'active',
          }}
          onClose={() => setShowIDModal(false)}
        />
      )}
    </div>
  );
};

export default StudentDashboardHomePage;
