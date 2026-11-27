import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { applicationApi, profileApi } from '../services/api';

const StudentDashboardHomePage: React.FC = () => {
  const [profile, setProfile] = useState<any>(null);
  const [applications, setApplications] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const [profileRes, appsRes] = await Promise.allSettled([
        profileApi.getProfile(),
        applicationApi.getApplications(),
      ]);

      if (profileRes.status === 'fulfilled' && profileRes.value?.profile) {
        setProfile(profileRes.value.profile);
      }
      if (appsRes.status === 'fulfilled') {
        const apps = appsRes.value?.applications || [];
        setApplications(apps);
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
  const studentId = latestApp?.student?.student_id || (isAdmitted ? 'HTC-2026-0002' : null);

  // 6-Step Registration Milestone Status
  const isPersonalComplete = !!(profile && profile.first_name && profile.father_name && profile.gender);
  const isProgramSelected = !!(latestApp && (latestApp.department_id || latestApp.department) && (latestApp.occupation_id || latestApp.occupation));
  const isEducationComplete = !!(latestApp && (latestApp.secondary_school_name || latestApp.primary_school_name));
  const isEmergencyComplete = !!(profile && (profile.phone || profile.phone_number) && profile.emergency_contact_name);

  // Document status
  const uploadedDocs = latestApp?.documents || [];
  const hasTranscript = uploadedDocs.some((d: any) => d.document_type === 'transcript');
  const hasCertificate = uploadedDocs.some((d: any) => d.document_type === 'certificate');
  const hasIdCard = uploadedDocs.some((d: any) => d.document_type === 'id_card' || d.document_type === 'kebele');
  const hasPhotoDoc = !!(profile?.photo_url || profile?.profile_photo_path || uploadedDocs.some((d: any) => d.document_type === 'photo'));
  const docsCount = [hasTranscript, hasCertificate, hasIdCard, hasPhotoDoc].filter(Boolean).length;
  const docsPercentage = Math.round((docsCount / 4) * 100);
  const isDocsComplete = docsCount >= 3;

  const stepsCompleted = [
    isPersonalComplete,
    isProgramSelected,
    isEducationComplete,
    isEmergencyComplete,
    isDocsComplete,
    isSubmitted
  ].filter(Boolean).length;
  const completionPercentage = Math.round((stepsCompleted / 6) * 100);

  // Pipeline governance stage: 1 to 5
  const pipelineStage = isAdmitted ? 5 : appStatus === 'under_review' ? 4 : isSubmitted ? 3 : stepsCompleted >= 4 ? 2 : 1;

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
    <div className="space-y-3.5 max-w-7xl mx-auto">
      {/* 1. Visualized Data: Radial Gauge & Donut Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Graph 1: Application Readiness Radial Dial & Step Progress Bars (7 Cols) */}
        <div className="lg:col-span-7 vision-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-[#0075ff]"></span>
              <h2 className="text-xs sm:text-sm font-bold text-white tracking-tight">Application Readiness</h2>
            </div>
            <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
              completionPercentage === 100
                ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                : 'bg-[#0075ff]/20 text-[#00d8d6] border-[#0075ff]/30'
            }`}>
              {completionPercentage === 100 ? '100% Ready' : `${stepsCompleted} of 6 Done`}
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            {/* SVG Circular Radial Gauge */}
            <div className="md:col-span-4 flex flex-col items-center justify-center relative">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-24 h-24 transform -rotate-90 overflow-visible" viewBox="0 0 120 120">
                  <defs>
                    <linearGradient id="readinessGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0075ff" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                    <filter id="gaugeGlow" x="-20%" y="-20%" width="140%" height="140%">
                      <feDropShadow dx="0" dy="0" stdDeviation="2.5" floodColor="#10b981" floodOpacity="0.4" />
                    </filter>
                  </defs>

                  {/* Track Arc */}
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth="10"
                  />

                  {/* Dynamic Progress Arc */}
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="url(#readinessGrad)"
                    strokeWidth="10"
                    strokeDasharray={301.6}
                    strokeDashoffset={301.6 - (completionPercentage / 100) * 301.6}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                    filter="url(#gaugeGlow)"
                  />
                </svg>

                {/* Center Percentage Display */}
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xl font-black text-white tracking-tight">{completionPercentage}%</span>
                  <span className="text-[8px] font-mono font-bold uppercase tracking-wider text-slate-400">PROGRESS</span>
                </div>
              </div>
            </div>

            {/* 6 Step Indicators with Mini Progress Bars */}
            <div className="md:col-span-8 space-y-1.5">
              {[
                { num: '01', name: 'Personal Information', done: isPersonalComplete },
                { num: '02', name: 'Trade Selection', done: isProgramSelected },
                { num: '03', name: 'Education Records', done: isEducationComplete },
                { num: '04', name: 'Emergency Contact', done: isEmergencyComplete },
                { num: '05', name: 'Document Portfolio', done: isDocsComplete, percent: docsPercentage },
                { num: '06', name: 'Registration Status', done: isSubmitted },
              ].map((step) => {
                const itemPercent = step.percent !== undefined ? step.percent : step.done ? 100 : 0;
                return (
                  <div key={step.num} className="px-2.5 py-1 rounded-lg bg-white/[0.02] border border-white/5">
                    <div className="flex items-center justify-between text-[11px] mb-0.5">
                      <div className="flex items-center space-x-1.5">
                        <span className="font-mono text-[9px] font-bold text-slate-400">{step.num}</span>
                        <span className="font-semibold text-white">{step.name}</span>
                      </div>
                      <span className={`text-[9px] font-bold ${step.done ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {step.done ? 'Done' : 'Pending'}
                      </span>
                    </div>
                    <div className="w-full h-1 rounded-full bg-white/5 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-700 ${
                          step.done ? 'bg-gradient-to-r from-emerald-500 to-emerald-400' : itemPercent > 0 ? 'bg-amber-400' : 'bg-transparent'
                        }`}
                        style={{ width: `${itemPercent}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Graph 2: Document Verification Donut Ring Chart (5 Cols) */}
        <div className="lg:col-span-5 vision-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
            <div className="flex items-center space-x-2">
              <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
              <h2 className="text-xs sm:text-sm font-bold text-white tracking-tight">Documents Verification</h2>
            </div>
            <Link
              to="/dashboard/application"
              className="text-[11px] font-bold text-[#0075ff] hover:text-[#00d8d6]"
            >
              Upload &rarr;
            </Link>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-around gap-4">
            {/* SVG Donut Ring Chart */}
            <div className="relative w-24 h-24 flex items-center justify-center shrink-0">
              <svg className="w-24 h-24 transform -rotate-90 overflow-visible" viewBox="0 0 100 100">
                <defs>
                  <linearGradient id="docGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#10b981" />
                    <stop offset="100%" stopColor="#00d8d6" />
                  </linearGradient>
                </defs>

                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="rgba(255,255,255,0.08)"
                  strokeWidth="8"
                />

                <circle
                  cx="50"
                  cy="50"
                  r="38"
                  fill="none"
                  stroke="url(#docGrad)"
                  strokeWidth="8"
                  strokeDasharray={238.76}
                  strokeDashoffset={238.76 - (docsPercentage / 100) * 238.76}
                  strokeLinecap="round"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>

              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="text-lg font-black text-white">{docsCount}/4</span>
                <span className="text-[8px] font-mono font-bold uppercase tracking-wider text-slate-400">VERIFIED</span>
              </div>
            </div>

            {/* Document Verification Checklist */}
            <div className="w-full space-y-1.5 text-xs">
              {[
                { name: 'Grade 10/12 Certificate', done: hasCertificate },
                { name: 'Academic Transcript', done: hasTranscript },
                { name: 'Kebele / National ID', done: hasIdCard },
                { name: 'Passport Photograph', done: hasPhotoDoc },
              ].map((doc, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-white/[0.02] border border-white/5"
                >
                  <span className="text-slate-300 text-[11px] truncate max-w-[130px]">{doc.name}</span>
                  <span
                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded-full ${
                      doc.done
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                        : 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                    }`}
                  >
                    {doc.done ? 'Verified' : 'Pending'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[11px] text-slate-400">
            <span>Min 3 required</span>
            <span className="font-bold text-white">{docsPercentage}% Verified</span>
          </div>
        </div>
      </div>

      {/* 2. Visual Timeline: Admission Stage Stepper */}
      <div className="vision-card rounded-2xl p-3.5 border border-white/10 space-y-2.5">
        <div className="flex items-center justify-between border-b border-white/10 pb-2">
          <h2 className="text-xs font-bold text-white uppercase tracking-wider">
            Admission Progress
          </h2>
          {latestApp && getStatusBadge(appStatus)}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
          {[
            { phase: 1, name: 'Dossier Draft' },
            { phase: 2, name: 'Submission' },
            { phase: 3, name: 'Registrar Audit' },
            { phase: 4, name: 'Board Review' },
            { phase: 5, name: 'Admitted & ID' },
          ].map((stg) => {
            const isPassed = pipelineStage >= stg.phase;
            const isCurrent = pipelineStage === stg.phase;

            return (
              <div
                key={stg.phase}
                className={`p-2 rounded-xl border transition-all ${
                  isPassed
                    ? 'bg-emerald-500/[0.08] border-emerald-500/30 text-white'
                    : 'bg-white/[0.02] border-white/5 text-slate-500'
                } ${isCurrent ? 'ring-1 ring-[#0075ff]' : ''}`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className={`w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold ${
                    isPassed ? 'bg-emerald-500 text-white' : 'bg-white/10 text-slate-400'
                  }`}>
                    {isPassed ? (
                      <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                      </svg>
                    ) : (
                      stg.phase
                    )}
                  </span>
                  {isCurrent && (
                    <span className="px-1 py-0.5 rounded text-[8px] font-bold bg-[#0075ff]/20 text-[#00d8d6]">
                      Current
                    </span>
                  )}
                </div>
                <h3 className={`text-[11px] font-bold ${isPassed ? 'text-white' : 'text-slate-400'}`}>{stg.name}</h3>
              </div>
            );
          })}
        </div>
      </div>

      {/* 3. Physical ID Card Collection Banner (If Admitted) */}
      {isAdmitted && (
        <div className="vision-card rounded-xl p-3 border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center space-x-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span>
              <h3 className="text-xs font-bold text-white">Physical Student ID Card Ready</h3>
            </div>
            <p className="text-[11px] text-slate-300">
              Your official PVC ID card is certified by the Registrar. Please collect it in person at the Registrar's Office on campus.
            </p>
          </div>
          <div className="px-2.5 py-1 rounded-lg bg-black/30 border border-emerald-500/30 text-emerald-300 text-[11px] font-mono font-bold shrink-0">
            ID: {studentId}
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentDashboardHomePage;
