import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../services/api';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import CollegeLogo from '../../components/CollegeLogo';
import { resolvePhotoUrl } from '../../components/StudentIDCardModal';

const AdminDashboardPage: React.FC = () => {
  const { user } = useAuth();
  const { isDark } = useTheme();
  const [stats, setStats] = useState<any>(null);
  const [recentApplications, setRecentApplications] = useState<any[]>([]);
  const [failedImages, setFailedImages] = useState<Record<number, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    loadDashboardData();
  }, []);

  const loadDashboardData = async () => {
    try {
      setLoading(true);
      const data = await adminApi.getStats();
      setStats(data.stats);
      setRecentApplications(data.recent_applications || []);
    } catch (err: any) {
      console.error('Failed to load admin stats:', err);
      setError(err.response?.data?.message || 'Failed to load dashboard metrics');
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    const config: Record<string, { bg: string; text: string; dot: string; label: string }> = {
      draft: { bg: 'bg-slate-500/10 text-slate-400 border-slate-500/20', text: 'text-slate-400', dot: 'bg-slate-400', label: 'Draft' },
      submitted: { bg: 'bg-[#0075ff]/15 text-[#0075ff] border-[#0075ff]/30', text: 'text-[#0075ff]', dot: 'bg-[#0075ff] animate-ping', label: 'Submitted' },
      under_review: { bg: 'bg-amber-500/15 text-amber-500 dark:text-amber-400 border-amber-500/30', text: 'text-amber-500', dot: 'bg-amber-400', label: 'In Review' },
      correction_required: { bg: 'bg-orange-500/15 text-orange-500 dark:text-orange-400 border-orange-500/30', text: 'text-orange-500', dot: 'bg-orange-400', label: 'Action Needed' },
      approved: { bg: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30', text: 'text-emerald-500', dot: 'bg-emerald-400', label: 'Approved' },
      rejected: { bg: 'bg-rose-500/15 text-rose-500 dark:text-rose-400 border-rose-500/30', text: 'text-rose-500', dot: 'bg-rose-400', label: 'Rejected' },
    };
    const c = config[status] || config.draft;
    return (
      <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold border ${c.bg}`}>
        <span className={`w-1.5 h-1.5 rounded-full mr-1.5 ${c.dot}`}></span>
        {c.label}
      </span>
    );
  };

  if (loading) {
    return (
      <div className="flex flex-col justify-center items-center py-28 space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-[#0075ff]/10 border border-[#0075ff]/20 flex items-center justify-center animate-spin">
          <div className="w-6 h-6 border-2 border-[#0075ff] border-t-transparent rounded-full"></div>
        </div>
        <div className="text-center">
          <p className="text-sm font-bold text-slate-800 dark:text-white">Loading Command Center...</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Retrieving live admission pipelines and statistics</p>
        </div>
      </div>
    );
  }

  // Real Calculated Metrics
  const total = stats?.total_applications ?? 0;
  const submitted = stats?.submitted ?? 0;
  const underReview = stats?.under_review ?? 0;
  const pending = submitted + underReview;
  const approved = stats?.approved ?? 0;
  const actionNeeded = stats?.correction_required ?? 0;
  const totalCapacity = stats?.total_capacity || 500;
  const enrolledStudents = stats?.total_students ?? approved;

  // Real Admission / Acceptance Rate
  const admissionRate = stats?.admission_rate ?? (total > 0 ? Number(((approved / total) * 100).toFixed(1)) : 0);

  // Real Capacity Fulfillment
  const fulfillmentPercent = stats?.overall_fulfillment ?? (totalCapacity > 0 ? Number(((approved / totalCapacity) * 100).toFixed(1)) : 0);

  // Semi-circle gauge (Arc radius 65, semi-circumference = pi * 65 = 204.2)
  const semiCircumference = 204.2;
  const gaugeOffset = semiCircumference - (semiCircumference * (Math.min(admissionRate, 100) / 100));

  // Circular score ring (Radius 42, circumference = 2 * pi * 42 = 263.9)
  const ringCircumference = 263.9;
  const ringOffset = ringCircumference - (ringCircumference * (Math.min(fulfillmentPercent, 100) / 100));

  const rawName = user?.name || user?.email?.split('@')[0] || 'Administrator';
  const userName = rawName.toLowerCase() === 'admin'
    ? 'Administrator'
    : rawName.replace(/\b\w/g, (c) => c.toUpperCase());
  const activeCycle = stats?.active_period;

  // Real Monthly Trend Array from backend
  const monthlyData: any[] = stats?.monthly_trend || [
    { month: 'Jun', applications: 0, admitted: 0 },
    { month: 'Jul', applications: 0, admitted: 0 },
    { month: 'Aug', applications: 0, admitted: 0 },
    { month: 'Sep', applications: 0, admitted: 0 },
    { month: 'Oct', applications: 0, admitted: 0 },
    { month: 'Nov', applications: total, admitted: approved },
  ];

  // SVG Area Chart coordinate calculation (Baseline at y = 160, Top at y = 16)
  const maxAppsInMonth = Math.max(...monthlyData.map((d: any) => d.applications), 3);
  const svgW = 500;
  const svgTopY = 16;
  const svgBaseY = 160;
  const points = monthlyData.map((d: any, idx: number) => {
    const ratioX = monthlyData.length > 1 ? idx / (monthlyData.length - 1) : 0.5;
    const x = Math.round(ratioX * svgW);
    const y = Math.round(svgBaseY - (d.applications / maxAppsInMonth) * (svgBaseY - svgTopY));
    return {
      x,
      y,
      leftPct: ratioX * 100,
      topPct: (y / svgBaseY) * 100,
      apps: d.applications,
      admitted: d.admitted,
      month: d.month,
    };
  });

  const linePath = points.reduce((acc: string, pt: any, idx: number) => {
    return idx === 0 ? `M ${pt.x},${pt.y}` : `${acc} L ${pt.x},${pt.y}`;
  }, '');

  const areaPath = points.length > 0
    ? `${linePath} L ${points[points.length - 1].x},${svgBaseY} L ${points[0].x},${svgBaseY} Z`
    : '';

  // Real Departments Array (Sorted so departments with admitted/applications sit at top of Quotas)
  const departments: any[] = stats?.departments || [];
  const sortedQuotaDepartments = [...departments].sort((a, b) => {
    if ((b.admitted_count || 0) !== (a.admitted_count || 0)) {
      return (b.admitted_count || 0) - (a.admitted_count || 0);
    }
    if ((b.applications_count || 0) !== (a.applications_count || 0)) {
      return (b.applications_count || 0) - (a.applications_count || 0);
    }
    return (a.name || '').localeCompare(b.name || '');
  });

  const getVerificationMeta = (status: string, docsCount?: number) => {
    const docsLabel = typeof docsCount === 'number' ? ` · ${docsCount} Docs` : '';
    switch (status) {
      case 'approved':
        return { label: `Verified${docsLabel}`, pct: '100%', width: '100%', bar: 'bg-emerald-500' };
      case 'under_review':
        return { label: `In Audit${docsLabel}`, pct: '80%', width: '80%', bar: 'bg-[#0075ff]' };
      case 'submitted':
        return { label: `Queued${docsLabel}`, pct: '60%', width: '60%', bar: 'bg-sky-400' };
      case 'correction_required':
        return { label: `Needs Fix${docsLabel}`, pct: '40%', width: '40%', bar: 'bg-orange-400' };
      case 'rejected':
        return { label: `Declined${docsLabel}`, pct: 'Closed', width: '100%', bar: 'bg-rose-500/75' };
      default:
        return { label: `Draft${docsLabel}`, pct: '25%', width: '25%', bar: 'bg-slate-400' };
    }
  };

  const visibleRecentApplications = recentApplications.filter((app) => app.status !== 'rejected');

  return (
    <div className="space-y-6">
      {error && (
        <div className="bg-rose-500/15 border border-rose-500/30 text-rose-600 dark:text-rose-300 p-4 rounded-2xl flex items-center justify-between text-xs backdrop-blur-md">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-rose-500 shrink-0"></span>
            <span className="font-bold">Notice:</span>
            <span>{error}</span>
          </div>
          <button onClick={() => setError('')} className="font-bold text-rose-500 hover:text-rose-700">×</button>
        </div>
      )}

      {/* =========================================================================
          MIDDLE 3 CARDS (Institutional Command Center + Gauge + Department Quotas)
      ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Card 1 (5 cols): Hawa Gelan TVET Command Center */}
        <div className="lg:col-span-5 vision-card rounded-2xl p-6 relative overflow-hidden flex flex-col justify-between">
          {/* Subtle Ambient Decorative Ring */}
          <div className="absolute -right-8 -bottom-8 w-48 h-48 rounded-full bg-emerald-500/10 dark:bg-emerald-500/5 blur-2xl pointer-events-none" />

          <div>
            <div className="flex items-start justify-between gap-4">
              <div className="space-y-1.5 flex-1 min-w-0">
                <span className="text-[9.5px] font-extrabold tracking-widest uppercase text-emerald-600 dark:text-emerald-400 block">
                  OROMIA REGIONAL STATE · TVET BUREAU
                </span>
                <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-snug">
                  Admissions Command Center
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed pt-0.5">
                  Welcome back, <strong className="text-slate-900 dark:text-white">{userName}</strong>. Manage candidate submissions, verify academic documents, and issue official student IDs.
                </p>
              </div>

              {/* Official College Emblem */}
              <div className="shrink-0 p-1.5 rounded-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 shadow-md">
                <CollegeLogo size={64} />
              </div>
            </div>

            {/* Active Academic Intake Status Box */}
            <div className="mt-5 p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center space-x-2.5 min-w-0">
                <span className="relative flex h-2.5 w-2.5 shrink-0">
                  {activeCycle && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  )}
                  <span className={`relative inline-flex rounded-full h-2.5 w-2.5 ${activeCycle ? 'bg-emerald-500' : 'bg-amber-500'}`}></span>
                </span>
                <div className="min-w-0">
                  <span className="font-bold text-slate-800 dark:text-white block text-[11px] truncate">
                    {activeCycle ? activeCycle.name : 'No Active Admission Cycle'}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block truncate">
                    {activeCycle
                      ? `Cycle: ${activeCycle.academic_year} · Admissions Open`
                      : 'Configure an open intake in Admission Periods'}
                  </span>
                </div>
              </div>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                activeCycle
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30'
              }`}>
                {activeCycle ? 'Live Intake' : 'Closed'}
              </span>
            </div>
          </div>

          {/* Quick Action Navigation Buttons */}
          <div className="pt-5 flex flex-wrap items-center gap-3">
            <Link
              to="/admin/applications"
              className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold text-white bg-[#0075ff] hover:bg-[#0060df] shadow-md shadow-blue-500/30 transition transform hover:-translate-y-0.5 force-white"
            >
              <span>Review Applications ({pending})</span>
              <span className="ml-1.5">→</span>
            </Link>

            <Link
              to="/admin/students"
              className="inline-flex items-center px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 border border-slate-300/80 dark:border-white/15 transition"
            >
              <span>Student ID Registry ({enrolledStudents})</span>
              <span className="ml-1.5">→</span>
            </Link>
          </div>
        </div>

        {/* Card 2 (3 cols): Admission Rate Semi-Circular Gauge */}
        <div className="lg:col-span-3 vision-card rounded-2xl p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Admission Rate</h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-bold border border-blue-500/20 shrink-0">
                {activeCycle ? activeCycle.academic_year : '2026/2027'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              Verified Candidate Acceptance
            </p>
          </div>

          {/* Semi-Circle Radial Progress Gauge (Properly Sized Container - Zero Overlap) */}
          <div className="flex flex-col items-center justify-center my-2">
            <div className="relative w-44 h-[108px] flex items-center justify-center">
              <svg className="w-44 h-[108px] overflow-visible" viewBox="0 0 160 100">
                <defs>
                  <linearGradient id="gaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor="#0075ff" />
                    <stop offset="100%" stopColor="#10b981" />
                  </linearGradient>
                  <filter id="gaugeGlow" x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="0" stdDeviation="3" floodColor="#10b981" floodOpacity="0.45" />
                  </filter>
                </defs>

                {/* Track Background Arc */}
                <path
                  d="M 15 84 A 65 65 0 0 1 145 84"
                  fill="none"
                  strokeWidth="11"
                  strokeLinecap="round"
                  className="svg-gauge-track"
                />

                {/* Filled Neon Arc */}
                <path
                  d="M 15 84 A 65 65 0 0 1 145 84"
                  fill="none"
                  stroke="url(#gaugeGradient)"
                  strokeWidth="11"
                  strokeLinecap="round"
                  strokeDasharray="204.2"
                  strokeDashoffset={gaugeOffset}
                  filter="url(#gaugeGlow)"
                  className="transition-all duration-1000 ease-out"
                />
              </svg>

              {/* Center Glowing Graduation Cap Icon */}
              <div className="absolute bottom-2 left-1/2 -translate-x-1/2 w-10 h-10 rounded-full bg-gradient-to-tr from-[#0075ff] to-emerald-500 flex items-center justify-center text-white shadow-lg shadow-emerald-500/40 force-white">
                <svg className="w-5 h-5 text-white" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M10.394 2.08a1 1 0 00-.788 0l-7 3a1 1 0 000 1.84L5.25 8.051a10.973 10.973 0 00-.25 2.349v1.2a1 1 0 00.553.894l4 2a1 1 0 00.894 0l4-2a1 1 0 00.553-.894v-1.2c0-.796-.088-1.58-.25-2.349l2.644-1.131a1 1 0 000-1.84l-7-3zM5.5 13.5v-2.293l4 1.714 4-1.714V13.5l-4 1.714-4-1.714z" />
                </svg>
              </div>
            </div>

            {/* Score box inside card */}
            <div className="w-full rounded-xl px-4 py-2 mt-2 text-center bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
              <div className="flex items-center justify-between text-[10px] text-slate-400 font-bold mb-0.5">
                <span>0%</span>
                <span>100%</span>
              </div>
              <div className="text-xl font-black text-slate-900 dark:text-white">{admissionRate}%</div>
              <div className="text-[10px] text-slate-500 dark:text-slate-400">
                {approved} Admitted of {total} Applications
              </div>
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/80 dark:border-white/5 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>In Review: <strong className="text-slate-700 dark:text-slate-200">{pending}</strong></span>
            <span>Needs Action: <strong className="text-rose-500">{actionNeeded}</strong></span>
          </div>
        </div>

        {/* Card 3 (4 cols): Department Capacity & Matriculation Quota */}
        <div className="lg:col-span-4 vision-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Department Quotas</h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                TVET Target Capacity Allocation
              </p>
            </div>
            <Link
              to="/admin/students"
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:underline shrink-0"
            >
              View All
            </Link>
          </div>

          <div className="grid grid-cols-12 gap-3 items-center py-2">
            {/* Left Quota Stats */}
            <div className="col-span-6 space-y-2">
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                <span className="text-[9.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold block">
                  Capacity
                </span>
                <span className="text-sm font-black text-slate-900 dark:text-white mt-0.5 block">
                  {totalCapacity.toLocaleString()} Seats
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10">
                <span className="text-[9.5px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold block">
                  Enrolled
                </span>
                <span className="text-sm font-black text-emerald-600 dark:text-[#00d8d6] mt-0.5 block">
                  {enrolledStudents} Matriculated
                </span>
              </div>
            </div>

            {/* Right Circular Score Ring */}
            <div className="col-span-6 flex items-center justify-center">
              <div className="relative w-28 h-28 flex items-center justify-center">
                <svg className="w-28 h-28 transform -rotate-90" viewBox="0 0 110 110">
                  <defs>
                    <linearGradient id="ringGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor="#0075ff" />
                      <stop offset="100%" stopColor="#10b981" />
                    </linearGradient>
                  </defs>
                  <circle
                    cx="55"
                    cy="55"
                    r="42"
                    fill="none"
                    strokeWidth="9"
                    className="svg-gauge-track"
                  />
                  <circle
                    cx="55"
                    cy="55"
                    r="42"
                    fill="none"
                    stroke="url(#ringGrad)"
                    strokeWidth="9"
                    strokeDasharray="263.9"
                    strokeDashoffset={ringOffset}
                    strokeLinecap="round"
                    className="transition-all duration-1000 ease-out"
                  />
                </svg>

                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-[9px] uppercase tracking-wider text-slate-500 dark:text-slate-400 font-bold">
                    Quota Used
                  </span>
                  <span className="text-xl font-black text-slate-900 dark:text-white leading-tight">
                    {fulfillmentPercent}%
                  </span>
                  <span className="text-[9px] text-emerald-600 dark:text-emerald-400 font-bold">Active Intake</span>
                </div>
              </div>
            </div>
          </div>

          {/* Full Active Department Breakdown List (All active departments summing to Capacity) */}
          <div className="space-y-1.5 pt-2 border-t border-slate-200/80 dark:border-white/5 text-[11px]">
            {sortedQuotaDepartments.map((dept: any) => (
              <div key={dept.id} className="space-y-0.5">
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 truncate min-w-0 flex-1" title={dept.name}>
                    {dept.name}
                  </span>
                  <span className="font-mono font-bold text-slate-600 dark:text-slate-400 shrink-0">
                    {dept.admitted_count} / {dept.capacity}
                  </span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                  <div
                    style={{ width: `${Math.min(dept.fulfillment_percent || 0, 100)}%` }}
                    className="h-full rounded-full bg-[#0075ff] transition-all duration-500"
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* =========================================================================
          ROW 3: BOTTOM 2 CHARTS (Live Intake Pipeline + Department Allocation)
      ========================================================================= */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Chart 1: Applications Pipeline SVG Area Chart (7 cols) */}
        <div className="lg:col-span-7 vision-card rounded-2xl p-6 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Applications Pipeline Overview</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Real-time trainee submissions across recent academic months
              </p>
            </div>
            <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-blue-500/10 text-blue-600 dark:text-blue-400 border border-blue-500/20 shrink-0">
              {total} Total Submissions
            </span>
          </div>

          {/* Distortion-Free Responsive Area Chart */}
          <div className="mt-5 flex items-stretch gap-2">
            {/* Y-Axis Scale Ticks */}
            <div className="flex flex-col justify-between text-[10px] font-mono text-slate-400 dark:text-slate-500 py-1 pr-1 select-none w-6 text-right shrink-0 h-44">
              <span>{maxAppsInMonth}</span>
              <span>{Math.ceil(maxAppsInMonth / 2)}</span>
              <span>0</span>
            </div>

            {/* Plot + Aligned X-Axis */}
            <div className="flex-1 min-w-0">
              <div className="relative h-44 px-3">
                {/* SVG Path & Gridlines Only (non-scaling stroke keeps line smooth without distorting dots/text) */}
                <div className="relative w-full h-full">
                  <svg
                    className="w-full h-full overflow-visible"
                    viewBox="0 0 500 160"
                    preserveAspectRatio="none"
                  >
                    <defs>
                      <linearGradient id="realBlueAreaGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#0075ff" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#0075ff" stopOpacity="0" />
                      </linearGradient>
                    </defs>

                    {/* Grid Lines aligned with Y-axis baseline = 160 */}
                    <line x1="0" y1="16" x2="500" y2="16" stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)'} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    <line x1="0" y1="64" x2="500" y2="64" stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)'} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    <line x1="0" y1="112" x2="500" y2="112" stroke={isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)'} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
                    <line x1="0" y1="160" x2="500" y2="160" stroke={isDark ? 'rgba(255,255,255,0.12)' : 'rgba(15,23,42,0.12)'} vectorEffect="non-scaling-stroke" />

                    {/* Area fill */}
                    {areaPath && (
                      <path d={areaPath} fill="url(#realBlueAreaGrad)" />
                    )}

                    {/* Smooth line */}
                    {linePath && (
                      <path
                        d={linePath}
                        fill="none"
                        stroke="#0075ff"
                        strokeWidth="3"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        vectorEffect="non-scaling-stroke"
                      />
                    )}
                  </svg>

                  {/* Circular HTML Data Points & Value Badges (Zero SVG Stretch Distortion) */}
                  {points.map((pt: any, idx: number) => (
                    <div
                      key={idx}
                      style={{ left: `${pt.leftPct}%`, top: `${pt.topPct}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 group"
                    >
                      {pt.apps > 0 && (
                        <span className="absolute -top-5 left-1/2 -translate-x-1/2 text-[11px] font-bold text-slate-900 dark:text-white whitespace-nowrap">
                          {pt.apps}
                        </span>
                      )}
                      <div
                        className={`w-3 h-3 rounded-full border-2 border-white shadow-sm transition-transform group-hover:scale-125 ${
                          pt.apps > 0 ? 'bg-[#0075ff]' : 'bg-blue-400/70 dark:bg-blue-500/50'
                        }`}
                        title={`${pt.month}: ${pt.apps} applications (${pt.admitted} admitted)`}
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* X-Axis Month Labels Directly Aligned Under Data Points */}
              <div className="px-3 mt-2.5">
                <div className="relative h-4">
                  {points.map((pt: any, idx: number) => (
                    <span
                      key={idx}
                      style={{ left: `${pt.leftPct}%` }}
                      className="absolute -translate-x-1/2 text-[11px] font-semibold text-slate-500 dark:text-slate-400"
                    >
                      {pt.month}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Chart 2: TVET Department Allocation Bar Chart (5 cols) */}
        <div className="lg:col-span-5 vision-card rounded-2xl p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">Department Applications</h4>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Live trainee distribution across {departments.length || 5} TVET departments
                </p>
              </div>
              <span className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 shrink-0">
                {total} Candidates
              </span>
            </div>

            {/* Department Bars Container (Separated track prevents top number overflow) */}
            <div className="w-full h-40 bg-slate-50 dark:bg-[#0b1437]/80 rounded-2xl p-4 border border-slate-200 dark:border-white/5 flex items-stretch justify-between gap-2">
              {departments.length > 0 ? (
                departments.map((dept: any) => {
                  const maxDeptCount = Math.max(...departments.map((d: any) => d.applications_count), 2);
                  const barHeightPercent = dept.applications_count > 0
                    ? Math.max((dept.applications_count / maxDeptCount) * 100, 14)
                    : 8;

                  return (
                    <div key={dept.id} className="flex-1 flex flex-col items-center h-full min-w-0 group">
                      <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 mb-1 shrink-0 group-hover:text-blue-500 transition">
                        {dept.applications_count}
                      </span>
                      <div className="flex-1 w-full flex items-end justify-center min-h-0">
                        <div
                          style={{ height: `${barHeightPercent}%` }}
                          className={`w-full max-w-[28px] rounded-t-lg transition-all duration-500 shadow-sm ${
                            dept.applications_count > 0
                              ? 'bg-[#0075ff] group-hover:bg-[#00d8d6]'
                              : 'bg-slate-300 dark:bg-white/10'
                          }`}
                          title={`${dept.name}: ${dept.applications_count} applicants, ${dept.admitted_count} admitted`}
                        />
                      </div>
                      <span className="text-[9px] font-bold uppercase text-slate-500 dark:text-slate-400 mt-2 truncate max-w-full shrink-0" title={dept.name}>
                        {dept.code}
                      </span>
                    </div>
                  );
                })
              ) : (
                <div className="w-full h-full flex items-center justify-center text-xs text-slate-400">
                  Loading department metrics...
                </div>
              )}
            </div>
          </div>

          {/* 4 Bottom Real Metrics Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4 pt-3 border-t border-slate-200/80 dark:border-white/5">
            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                Applications
              </span>
              <div className="text-sm font-black text-slate-900 dark:text-white">
                {total.toLocaleString()}
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                In Review
              </span>
              <div className="text-sm font-black text-amber-600 dark:text-amber-400">
                {pending.toLocaleString()}
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                Admitted
              </span>
              <div className="text-sm font-black text-emerald-600 dark:text-emerald-400">
                {approved.toLocaleString()}
              </div>
            </div>

            <div className="space-y-0.5">
              <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase">
                Departments
              </span>
              <div className="text-sm font-black text-slate-900 dark:text-white">
                {departments.length || 5} Active
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* =========================================================================
          ROW 4: RECENT CANDIDATE DOSSIERS TABLE
      ========================================================================= */}
      <div className="vision-card rounded-2xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-white">Recent Candidate Submissions</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center">
              <span className="w-2 h-2 rounded-full bg-emerald-500 mr-2"></span>
              <span>Live intake queue for verification, credential review, and ID issuance</span>
            </p>
          </div>
          <Link
            to="/admin/applications"
            className="inline-flex items-center px-4 py-2 rounded-xl bg-slate-100 dark:bg-[#1a1f37] hover:bg-[#0075ff] text-slate-800 dark:text-white hover:text-white text-xs font-semibold border border-slate-300 dark:border-white/10 transition shadow-sm"
          >
            <span>View All Applications</span>
            <span className="ml-1.5">→</span>
          </Link>
        </div>

        {visibleRecentApplications.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            No active applications submitted in this cycle yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-white/10 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                  <th className="pb-3.5 px-3">Candidate</th>
                  <th className="pb-3.5 px-3">Department & Occupation</th>
                  <th className="pb-3.5 px-3">Level</th>
                  <th className="pb-3.5 px-3">Status</th>
                  <th className="pb-3.5 px-3">Verification</th>
                  <th className="pb-3.5 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-white/5">
                {visibleRecentApplications.map((app) => {
                  const vMeta = getVerificationMeta(app.status, app.documents_count);
                  const photoSrc = resolvePhotoUrl(app.applicant_photo);
                  const showPhoto = Boolean(photoSrc && !failedImages[app.id]);

                  return (
                    <tr key={app.id} className="hover:bg-slate-50 dark:hover:bg-white/[0.02] transition">
                      <td className="py-3.5 px-3">
                        <div className="flex items-center space-x-3">
                          {showPhoto && photoSrc ? (
                            <img
                              src={photoSrc}
                              alt={app.applicant_name}
                              onError={() => setFailedImages((prev) => ({ ...prev, [app.id]: true }))}
                              className="w-9 h-9 rounded-xl object-cover border border-slate-200 dark:border-white/10 shadow-sm shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-[#0075ff] to-[#7551ff] flex items-center justify-center text-white font-black text-xs uppercase shadow-sm shrink-0 force-white">
                              {app.applicant_name ? app.applicant_name.charAt(0) : 'A'}
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white text-xs truncate">
                              {app.applicant_name}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
                              {app.application_number}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="text-slate-900 dark:text-white font-medium">{app.department}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">{app.occupation}</div>
                      </td>

                      <td className="py-3.5 px-3">
                        <span className="font-semibold text-slate-700 dark:text-slate-300 whitespace-nowrap">
                          {app.level || 'Level I'}
                        </span>
                      </td>

                      <td className="py-3.5 px-3">
                        {getStatusBadge(app.status)}
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="w-32">
                          <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 mb-1">
                            <span>{vMeta.label}</span>
                            <span className="font-bold text-slate-800 dark:text-white">
                              {vMeta.pct}
                            </span>
                          </div>
                          <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                            <div
                              style={{ width: vMeta.width }}
                              className={`h-full rounded-full ${vMeta.bar}`}
                            />
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3 text-right">
                        <Link
                          to={`/admin/applications/${app.id}`}
                          className="inline-flex items-center px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-[#0075ff]/20 hover:bg-[#0075ff] text-[#0075ff] hover:text-white font-bold transition text-[11px] border border-blue-200 dark:border-[#0075ff]/30 shadow-sm whitespace-nowrap"
                        >
                          Review →
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminDashboardPage;