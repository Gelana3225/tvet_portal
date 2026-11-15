import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { adminApi } from '../../services/api';
import DocumentPreviewModal from '../../components/DocumentPreviewModal';
import StudentIDCardModal, { resolvePhotoUrl } from '../../components/StudentIDCardModal';

const statusConfig: Record<string, { label: string; color: string; bg: string; border: string }> = {
  draft:               { label: 'Draft',              color: 'text-slate-300',   bg: 'bg-slate-500/20',   border: 'border-slate-500/30' },
  submitted:           { label: 'Submitted',          color: 'text-blue-300',    bg: 'bg-blue-500/20',    border: 'border-blue-500/30' },
  under_review:        { label: 'Under Review',       color: 'text-yellow-300',  bg: 'bg-yellow-500/20',  border: 'border-yellow-500/30' },
  correction_required: { label: 'Correction Needed',  color: 'text-orange-300',  bg: 'bg-orange-500/20',  border: 'border-orange-500/30' },
  approved:            { label: 'Approved & Admitted', color: 'text-emerald-300', bg: 'bg-emerald-500/20', border: 'border-emerald-500/30' },
  rejected:            { label: 'Rejected',           color: 'text-rose-300',    bg: 'bg-rose-500/20',    border: 'border-rose-500/30' },
};

type SectionKey = 'all' | 'personal' | 'program' | 'education' | 'emergency' | 'documents' | 'declaration';

const AdminApplicationDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [application, setApplication] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [activeSection, setActiveSection] = useState<SectionKey>('all');
  const [modalType, setModalType] = useState<'approve' | 'reject' | 'correction' | null>(null);
  const [modalNotes, setModalNotes] = useState('');
  const [previewDoc, setPreviewDoc] = useState<any>(null);
  const [showIDModal, setShowIDModal] = useState(false);

  const backendRoot = (import.meta.env.VITE_API_URL || 'http://localhost:8000/api').replace(/\/api\/?$/, '');
  const getDocumentUrl = (fileUrl: string | undefined) => {
    if (!fileUrl) return '';
    if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) return fileUrl;
    return `${backendRoot}${fileUrl.startsWith('/') ? '' : '/'}${fileUrl}`;
  };

  useEffect(() => {
    if (id) loadApplicationDetail();
  }, [id]);

  const loadApplicationDetail = async () => {
    try {
      setLoading(true);
      setError('');
      const data = await adminApi.getApplication(parseInt(id!));
      setApplication(data.application);
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to load application details.');
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (
    status: 'under_review' | 'approved' | 'rejected' | 'correction_required',
    notesText?: string
  ) => {
    try {
      setActionLoading(true);
      setError('');
      setSuccess('');
      const payload: any = { status };
      if (status === 'approved') payload.notes = notesText || 'Application approved by staff';
      else if (status === 'rejected') { payload.rejection_reason = notesText; payload.notes = notesText; }
      else if (status === 'correction_required') { payload.correction_notes = notesText; payload.notes = notesText; }
      else if (status === 'under_review') payload.notes = 'Application taken under review by staff';
      const res = await adminApi.updateApplicationStatus(parseInt(id!), payload);
      setSuccess(res.message || 'Status updated successfully.');
      setModalType(null);
      setModalNotes('');
      await loadApplicationDetail();
    } catch (err: any) {
      setError(err.response?.data?.message || 'Failed to update application status.');
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center min-h-[300px]">
        <div className="flex flex-col items-center space-y-3">
          <div className="w-10 h-10 border-2 border-[#0075ff] border-t-transparent rounded-full animate-spin" />
          <span className="text-slate-400 text-sm">Loading complete application dossier...</span>
        </div>
      </div>
    );
  }

  if (!application) {
    return (
      <div className="p-6 text-center space-y-4">
        <p className="text-slate-400">Application #{id} not found.</p>
        <Link to="/admin/applications" className="inline-block px-4 py-2 bg-[#0075ff] text-white rounded-xl text-sm font-bold">
          ← Back to Applications
        </Link>
      </div>
    );
  }

  const profile = application.applicant?.profile;
  const program = application.program;
  const qualifications = application.qualifications;
  const st = statusConfig[application.status] || statusConfig.draft;

  // Resolve photo
  const photoDoc = application.documents?.find((d: any) => d.document_type === 'photo');
  const photoUrl = resolvePhotoUrl(profile?.photo_url || (photoDoc ? (photoDoc.file_url || photoDoc.file_path) : null));

  const InfoPair = ({ label, value, highlight }: { label: string; value?: string | number | null; highlight?: boolean }) => (
    <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 space-y-0.5">
      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">{label}</span>
      <span className={`text-sm font-semibold block truncate ${highlight ? 'text-[#00d8d6]' : 'text-white'}`}>
        {value || value === 0 ? value : '—'}
      </span>
    </div>
  );

  return (
    <div className="p-4 sm:p-6 space-y-6 max-w-7xl mx-auto">
      {/* Breadcrumb + Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-1.5 text-xs text-slate-400 mb-1">
            <Link to="/admin/applications" className="hover:text-white transition">Applications</Link>
            <span>/</span>
            <span className="font-mono text-[#00d8d6] font-bold">{application.application_number}</span>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-black text-white tracking-tight">
              {profile?.full_name || 'Trainee Dossier'}
            </h1>
            <span className={`inline-flex items-center px-3 py-1 rounded-xl text-xs font-bold border ${st.bg} ${st.color} ${st.border}`}>
              <span className="w-1.5 h-1.5 rounded-full mr-2 bg-current"></span>
              {st.label}
            </span>
            {application.student && (
              <button
                type="button"
                onClick={() => setShowIDModal(true)}
                className="inline-flex items-center space-x-1.5 px-3 py-1 rounded-xl text-xs font-bold border bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 hover:text-white border-emerald-500/30 transition cursor-pointer"
              >
                <span>ID: {application.student.student_id}</span>
                <span className="text-[10px] text-amber-300 font-semibold">(View ID Card &rarr;)</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Link
            to="/admin/applications"
            className="inline-flex items-center space-x-2 px-4 py-2 text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition"
          >
            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 19l-7-7 7-7" /></svg>
            <span>Back to Queue</span>
          </Link>
        </div>
      </div>

      {/* Global Alerts */}
      {error && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-4 py-3 rounded-2xl text-xs flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0"></span>
          <span>{error}</span>
        </div>
      )}
      {success && (
        <div className="bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 px-4 py-3 rounded-2xl text-xs flex items-center space-x-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0"></span>
          <span>{success}</span>
        </div>
      )}

      {/* Action Bar */}
      <div className="vision-card-glow rounded-3xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 border border-[#0075ff]/30">
        <div>
          <span className="text-sm font-bold text-white block">Admissions Registrar Actions</span>
          <p className="text-xs text-slate-400 mt-0.5">
            Audit candidate certificates and record formal admission determination
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {application.status === 'submitted' && (
            <button
              onClick={() => handleStatusChange('under_review')}
              disabled={actionLoading}
              className="px-4 py-2 bg-yellow-500/20 hover:bg-yellow-500/30 text-yellow-300 text-xs font-bold rounded-xl border border-yellow-500/30 transition disabled:opacity-50 cursor-pointer"
            >
              Start Active Review
            </button>
          )}
          <button
            onClick={() => setModalType('approve')}
            disabled={actionLoading || application.status === 'approved'}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-500/20 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Approve &amp; Matriculate
          </button>
          <button
            onClick={() => setModalType('correction')}
            disabled={actionLoading || application.status === 'correction_required'}
            className="px-4 py-2 bg-orange-500 hover:bg-orange-400 text-white text-xs font-bold rounded-xl shadow-md shadow-orange-500/20 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Request Correction
          </button>
          <button
            onClick={() => setModalType('reject')}
            disabled={actionLoading || application.status === 'rejected'}
            className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl shadow-md shadow-rose-500/20 transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Reject Dossier
          </button>
          {application.student && (
            <button
              onClick={() => setShowIDModal(true)}
              className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white text-xs font-bold rounded-xl shadow-lg shadow-emerald-500/20 transition flex items-center space-x-1.5 cursor-pointer"
            >
              <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H5a2 2 0 00-2 2v9a2 2 0 002 2h14a2 2 0 002-2V8a2 2 0 00-2-2h-5m-4 0V5a2 2 0 114 0v1m-4 0a2 2 0 104 0m-5 8a2 2 0 100-4 2 2 0 000 4zm0 0c1.306 0 2.417.835 2.83 2M9 14a3.001 3.001 0 00-2.83 2M15 11h3m-3 4h2" />
              </svg>
              <span>View Student ID Badge</span>
            </button>
          )}
        </div>
      </div>

      {/* Dossier Section Navigator Tabs */}
      <div className="flex items-center space-x-2 overflow-x-auto pb-1 scrollbar-none">
        {[
          { key: 'all', label: 'All Dossier Sections' },
          { key: 'personal', label: '1. Personal & Residence' },
          { key: 'program', label: '2. Department & Trade' },
          { key: 'education', label: '3. Educational Background' },
          { key: 'emergency', label: '4. Emergency Contact' },
          { key: 'documents', label: `5. Academic Documents (${application.documents?.length || 0})` },
          { key: 'declaration', label: '6. Declaration & Review' },
        ].map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveSection(tab.key as SectionKey)}
            className={`px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer border ${
              activeSection === tab.key
                ? 'bg-[#0075ff] text-white border-[#0075ff] shadow-md shadow-blue-500/20'
                : 'bg-white/[0.03] text-slate-300 hover:text-white border-white/5 hover:border-white/15'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Full Dossier Layout */}
      <div className="space-y-6">
        {/* =========================================================================
            SECTION 1: PERSONAL BIODATA & KEBELE RESIDENCE (TAB 1)
        ========================================================================= */}
        {(activeSection === 'all' || activeSection === 'personal') && (
          <div className="vision-card rounded-3xl p-6 sm:p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center space-x-3">
                <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-[#0075ff]/20 text-[#00d8d6] border border-[#0075ff]/30">
                  Section 01
                </span>
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">Applicant Biodata & Residence Identity</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Legal Ethiopian 3-name profile and Kebele registration</p>
                </div>
              </div>

              {profile?.national_id_number && (
                <div className="inline-flex items-center space-x-2 px-3 py-1.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs">
                  <span className="text-slate-400 text-[10px] font-bold uppercase">FAN / National ID:</span>
                  <span className="font-mono font-bold text-[#00d8d6]">{profile.national_id_number}</span>
                </div>
              )}
            </div>

            {/* Profile Header Card */}
            <div className="flex flex-col sm:flex-row items-center sm:items-start gap-5 p-4 rounded-2xl bg-white/[0.02] border border-white/5">
              {/* Photo Display with Preview Trigger */}
              <div className="shrink-0 relative">
                {photoUrl ? (
                  <div className="relative group cursor-pointer" onClick={() => setPreviewDoc({ file_url: photoUrl, file_name: 'Passport Photo', title: 'PASSPORT PROFILE PHOTOGRAPH' })}>
                    <img
                      src={photoUrl}
                      alt={profile?.full_name || 'Passport Photo'}
                      className="w-24 h-24 rounded-2xl object-cover border-2 border-[#0075ff]/40 shadow-xl shadow-blue-500/20 group-hover:border-[#00d8d6] transition"
                    />
                    <div className="absolute inset-0 bg-black/40 rounded-2xl opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-[10px] font-bold text-white">
                      Inspect Photo
                    </div>
                  </div>
                ) : (
                  <div className="w-24 h-24 rounded-2xl bg-gradient-to-tr from-[#0075ff] via-[#102a71] to-[#7551ff] flex items-center justify-center text-white text-3xl font-black shadow-xl shadow-blue-500/20">
                    {profile?.first_name?.charAt(0) || '?'}
                  </div>
                )}
                <span className="absolute -bottom-1 -right-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold bg-emerald-500 text-white shadow">
                  Passport
                </span>
              </div>

              {/* Bio summary */}
              <div className="space-y-1.5 text-center sm:text-left flex-1 min-w-0">
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                  <h3 className="text-lg font-black text-white">{profile?.full_name || 'Name not provided'}</h3>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/10 text-slate-300 capitalize">
                    {profile?.gender || 'Unspecified'}
                  </span>
                </div>
                <p className="text-xs text-slate-400">
                  {profile?.nationality || 'Ethiopian'} · Born on {profile?.date_of_birth || '—'} ({profile?.marital_status || 'Single'})
                </p>
                <p className="text-xs text-slate-300">
                  Origin: {[profile?.woreda, profile?.zone, profile?.region].filter(Boolean).join(', ') || 'Kelem Wollega, Oromia'}
                </p>
              </div>
            </div>

            {/* Complete Biodata Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <InfoPair label="First Name" value={profile?.first_name} />
              <InfoPair label="Father's Name" value={profile?.father_name} />
              <InfoPair label="Grandfather's Name" value={profile?.grandfather_name} />
              <InfoPair label="National ID / FAN Number" value={profile?.national_id_number} highlight />
              <InfoPair label="Date of Birth" value={profile?.date_of_birth} />
              <InfoPair label="Gender" value={profile?.gender} />
              <InfoPair label="Mother Tongue" value={profile?.mother_tongue} />
              <InfoPair label="Place of Birth" value={profile?.place_of_birth} />
              <InfoPair label="Marital Status" value={profile?.marital_status} />
              <InfoPair label="Nationality" value={profile?.nationality} />
              <InfoPair label="Candidate Telephone" value={profile?.phone} highlight />
              <InfoPair label="Registered Email" value={application.applicant?.email} />
            </div>

            {/* Location & Kebele Residence */}
            <div className="space-y-2 pt-2 border-t border-white/5">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                Permanent Residence & Kebele Location
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <InfoPair label="Region" value={profile?.region || 'Oromia'} />
                <InfoPair label="Zone" value={profile?.zone || 'Kelem Wollega'} />
                <InfoPair label="Woreda" value={profile?.woreda || 'Hawa Gelan'} />
                <InfoPair label="Kebele" value={profile?.kebele || '01'} />
                <InfoPair label="House Number" value={profile?.house_number} />
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION 2: TVET DEPARTMENT & TRADE SELECTION (TAB 2)
        ========================================================================= */}
        {(activeSection === 'all' || activeSection === 'program') && (
          <div className="vision-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center space-x-3 border-b border-white/10 pb-4">
              <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                Section 02
              </span>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Academic TVET Program & Trade Specialization</h2>
                <p className="text-xs text-slate-400 mt-0.5">Faculty department, occupational trade, and qualification tier</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <InfoPair
                label="Department"
                value={program?.department ? `${program.department.name} (${program.department.code || 'TVET'})` : '—'}
                highlight
              />
              <InfoPair
                label="Occupation / Trade"
                value={program?.occupation ? `${program.occupation.name} (${program.occupation.code || 'TRADE'})` : '—'}
                highlight
              />
              <InfoPair
                label="TVET Qualification Level"
                value={program?.qualification_level?.name || 'Level I'}
                highlight
              />
              <InfoPair
                label="Admission Period & Intake"
                value={program?.admission_period ? `${program.admission_period.name} (${program.admission_period.academic_year})` : 'Fall 2026 Admissions'}
              />
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION 3: SCHOOL & EDUCATIONAL BACKGROUND (TAB 3)
        ========================================================================= */}
        {(activeSection === 'all' || activeSection === 'education') && (
          <div className="vision-card rounded-3xl p-6 sm:p-7 space-y-6">
            <div className="flex items-center space-x-3 border-b border-white/10 pb-4">
              <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30">
                Section 03
              </span>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Comprehensive Educational Background</h2>
                <p className="text-xs text-slate-400 mt-0.5">Prior schooling history, examination scores, and special needs</p>
              </div>
            </div>

            <div className="space-y-4">
              {/* Primary School */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <span className="text-xs font-bold uppercase tracking-wider text-blue-400 block">
                  Primary School (Grades 1 – 8)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <InfoPair label="School Name" value={qualifications?.primary_school_name} />
                  <InfoPair
                    label="Period (Start – End Year)"
                    value={
                      qualifications?.primary_school_start_year && qualifications?.primary_school_end_year
                        ? `${qualifications.primary_school_start_year} – ${qualifications.primary_school_end_year}`
                        : qualifications?.primary_school_start_year || qualifications?.primary_school_end_year
                    }
                  />
                  <InfoPair
                    label="Location (Woreda, Kebele)"
                    value={[qualifications?.primary_school_woreda, qualifications?.primary_school_kebele].filter(Boolean).join(', ')}
                  />
                </div>
              </div>

              {/* Secondary School */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Secondary School (Grades 9 – 10)
                  </span>
                  {qualifications?.grade_10_result && (
                    <span className="text-[11px] font-mono font-bold text-[#00d8d6] bg-[#00d8d6]/10 px-2 py-0.5 rounded-lg border border-[#00d8d6]/20">
                      Grade 10 Exam: {qualifications.grade_10_result}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <InfoPair
                    label="School Name"
                    value={qualifications?.secondary_school_name || qualifications?.previous_school_name}
                  />
                  <InfoPair
                    label="Period (Start – End Year)"
                    value={
                      qualifications?.secondary_school_start_year && qualifications?.secondary_school_end_year
                        ? `${qualifications.secondary_school_start_year} – ${qualifications.secondary_school_end_year}`
                        : qualifications?.secondary_school_start_year || qualifications?.secondary_school_end_year
                    }
                  />
                  <InfoPair
                    label="Location (Woreda, Kebele)"
                    value={[qualifications?.secondary_school_woreda, qualifications?.secondary_school_kebele].filter(Boolean).join(', ') || qualifications?.previous_school_address}
                  />
                </div>
              </div>

              {/* Preparatory School */}
              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-blue-400">
                    Preparatory School (Grades 11 – 12)
                  </span>
                  {qualifications?.grade_12_result && (
                    <span className="text-[11px] font-mono font-bold text-[#00d8d6] bg-[#00d8d6]/10 px-2 py-0.5 rounded-lg border border-[#00d8d6]/20">
                      Grade 12 Exam: {qualifications.grade_12_result}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <InfoPair label="School Name" value={qualifications?.preparatory_school_name || 'Not attended'} />
                  <InfoPair
                    label="Period (Start – End Year)"
                    value={
                      qualifications?.preparatory_school_start_year && qualifications?.preparatory_school_end_year
                        ? `${qualifications.preparatory_school_start_year} – ${qualifications.preparatory_school_end_year}`
                        : qualifications?.preparatory_school_start_year || qualifications?.preparatory_school_end_year
                    }
                  />
                  <InfoPair
                    label="Location (Woreda, Kebele)"
                    value={[qualifications?.preparatory_school_woreda, qualifications?.preparatory_school_kebele].filter(Boolean).join(', ')}
                  />
                </div>
              </div>

              {/* Technical / College Prior Education & Special Needs */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Prior Technical / College Education
                  </span>
                  <div className="space-y-2 text-xs">
                    <p className="text-white font-semibold">{qualifications?.previous_school_name || 'No prior vocational college reported'}</p>
                    {qualifications?.highest_education_level && (
                      <p className="text-slate-400">Attained Level: {qualifications.highest_education_level}</p>
                    )}
                    {qualifications?.certificate_info && (
                      <p className="text-[#00d8d6]">Certificate: {qualifications.certificate_info}</p>
                    )}
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Special Needs & Accommodations
                  </span>
                  <div className="space-y-1 text-xs">
                    <div className="flex items-center space-x-2">
                      <span className={`w-2 h-2 rounded-full ${qualifications?.has_disability ? 'bg-amber-400' : 'bg-emerald-400'}`}></span>
                      <span className="text-white font-semibold">
                        {qualifications?.has_disability ? 'Requires Special Accommodation' : 'Standard Campus Accommodations'}
                      </span>
                    </div>
                    {qualifications?.disability_description && (
                      <p className="text-slate-300 mt-1">{qualifications.disability_description}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION 4: FAMILY & EMERGENCY CONTACT (TAB 4)
        ========================================================================= */}
        {(activeSection === 'all' || activeSection === 'emergency') && (
          <div className="vision-card rounded-3xl p-6 sm:p-7 space-y-5">
            <div className="flex items-center space-x-3 border-b border-white/10 pb-4">
              <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/30">
                Section 04
              </span>
              <div>
                <h2 className="text-base font-bold text-white tracking-tight">Family & Emergency Guardian Contact</h2>
                <p className="text-xs text-slate-400 mt-0.5">Primary contact telephone and legal guardian notification</p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
              <InfoPair label="Applicant Primary Phone" value={profile?.phone} highlight />
              <InfoPair label="Emergency Guardian Name" value={profile?.emergency_contact_name} highlight />
              <InfoPair label="Relationship to Applicant" value={profile?.emergency_contact_relationship} />
              <InfoPair label="Emergency Contact Phone" value={profile?.emergency_contact_phone} highlight />
            </div>
          </div>
        )}

        {/* =========================================================================
            SECTION 5: OFFICIAL ACADEMIC DOCUMENTS & PHOTO (TAB 5)
        ========================================================================= */}
        {(activeSection === 'all' || activeSection === 'documents') && (
          <div className="vision-card rounded-3xl p-6 sm:p-7 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/10 pb-4">
              <div className="flex items-center space-x-3">
                <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-rose-500/20 text-rose-300 border border-rose-500/30">
                  Section 05
                </span>
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">Official Academic Documents & Biometric Photo</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Verified certificates, transcripts, National ID, and portrait</p>
                </div>
              </div>

              <span className="text-xs font-bold text-emerald-400 bg-emerald-500/10 px-3 py-1 rounded-xl border border-emerald-500/20">
                {application.documents?.length || 0} Files Attached
              </span>
            </div>

            {!application.documents?.length ? (
              <p className="text-sm text-slate-400 italic py-6 text-center">No documents attached to this application dossier.</p>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {application.documents.map((doc: any) => {
                  const isPhoto = doc.document_type === 'photo';
                  return (
                    <div
                      key={doc.id}
                      className="p-4 rounded-2xl bg-white/[0.02] hover:bg-white/[0.04] border border-white/5 transition flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isPhoto ? 'bg-purple-500/20 text-purple-300' : 'bg-emerald-500/20 text-emerald-400'
                        }`}>
                          <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.75" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                          </svg>
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-white capitalize truncate">
                            {doc.document_type === 'photo' ? 'Passport Profile Photograph' : doc.document_type.replace('_', ' ')}
                          </p>
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            {doc.file_name} · {(doc.file_size / 1024).toFixed(1)} KB
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center space-x-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => setPreviewDoc({ ...doc, title: doc.document_type?.replace('_', ' ').toUpperCase() })}
                          className="px-3 py-1.5 rounded-xl bg-[#0075ff]/20 hover:bg-[#0075ff] text-[#0075ff] hover:text-white text-xs font-bold border border-[#0075ff]/30 transition cursor-pointer"
                        >
                          View
                        </button>
                        <a
                          href={getDocumentUrl(doc.file_url)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white text-xs border border-white/10 transition inline-flex items-center"
                          title="Open in new browser tab"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                          </svg>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            SECTION 6: DECLARATION & REVIEW AUDIT (TAB 6)
        ========================================================================= */}
        {(activeSection === 'all' || activeSection === 'declaration') && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Applicant Declaration */}
            <div className="vision-card rounded-3xl p-6 space-y-4">
              <div className="flex items-center space-x-3 border-b border-white/10 pb-4">
                <span className="px-2.5 py-1 rounded-lg font-mono text-[11px] font-bold bg-blue-500/20 text-[#00d8d6] border border-blue-500/30">
                  Section 06
                </span>
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">Applicant Declaration & Agreement</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Signed code of conduct and verification agreement</p>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/5 space-y-3 text-xs leading-relaxed text-slate-300">
                <p className="font-serif italic text-slate-200">
                  "I hereby certify that all information, personal biodata, and academic credentials provided in this application are genuine and accurate. I agree to abide by the institutional regulations, academic standards, and disciplinary rules of Hawa Gelan TVET College and the Oromia TVET Bureau."
                </p>
                <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Declaration Status:</span>
                  <span className="font-bold text-emerald-400">
                    Certified & Agreed by Candidate
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Submission Timestamp:</span>
                  <span className="font-mono text-white">
                    {application.submitted_at ? new Date(application.submitted_at).toLocaleString() : 'In Draft'}
                  </span>
                </div>
              </div>
            </div>

            {/* Status Audit Trail */}
            <div className="vision-card rounded-3xl p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-4">
                <div>
                  <h2 className="text-base font-bold text-white tracking-tight">Registrar Review Audit Trail</h2>
                  <p className="text-xs text-slate-400 mt-0.5">Chronological record of status changes and staff notes</p>
                </div>
                <span className="text-xs font-mono text-slate-400">
                  {application.status_history?.length || 0} Events
                </span>
              </div>

              {!application.status_history?.length ? (
                <p className="text-xs text-slate-500 italic py-4">No formal status changes recorded yet.</p>
              ) : (
                <div className="space-y-3 max-h-[220px] overflow-y-auto pr-1">
                  {application.status_history.map((hist: any) => {
                    const hst = statusConfig[hist.new_status] || statusConfig.draft;
                    return (
                      <div key={hist.id} className="p-3 rounded-xl bg-white/[0.02] border border-white/5 space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className={`font-bold uppercase text-[10px] ${hst.color}`}>{hist.new_status.replace('_', ' ')}</span>
                          <span className="text-[10px] text-slate-500">{new Date(hist.created_at).toLocaleString()}</span>
                        </div>
                        {hist.notes && <p className="text-xs text-slate-200">{hist.notes}</p>}
                        <p className="text-[10px] text-slate-400">Officer: {hist.changed_by || 'System'}</p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Decision Modal */}
      {modalType && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4 z-50">
          <div className="vision-card rounded-3xl max-w-md w-full p-6 space-y-5 border border-white/10 shadow-2xl relative overflow-hidden">
            {/* Colored top accent bar based on action */}
            <div className={`absolute top-0 inset-x-0 h-[3px] ${
              modalType === 'approve' ? 'bg-emerald-500' :
              modalType === 'reject' ? 'bg-rose-500' :
              'bg-orange-500'
            }`} />

            <div className="flex items-start gap-3 pt-1">
              {/* Icon */}
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                modalType === 'approve' ? 'bg-emerald-500/20 text-emerald-400' :
                modalType === 'reject' ? 'bg-rose-500/20 text-rose-400' :
                'bg-orange-500/20 text-orange-400'
              }`}>
                {modalType === 'approve' && (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                {modalType === 'reject' && (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                {modalType === 'correction' && (
                  <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                  </svg>
                )}
              </div>
              <div>
                <h3 className="text-base font-black text-white">
                  {modalType === 'approve' && 'Confirm Official Admission & Matriculation'}
                  {modalType === 'reject' && 'Reject Admission Application'}
                  {modalType === 'correction' && 'Request Document / Info Correction'}
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  {modalType === 'approve' && 'Approving will issue an official College Student ID number and generate their matriculation identity card.'}
                  {modalType === 'reject' && 'State the official reason for rejection. The applicant will be notified.'}
                  {modalType === 'correction' && 'Specify what information or documents the applicant must revise.'}
                </p>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                {modalType === 'approve' ? 'Optional Registrar Remarks:' : 'Reason / Instructions (Required):'}
              </label>
              <textarea
                rows={4}
                value={modalNotes}
                onChange={(e) => setModalNotes(e.target.value)}
                placeholder={
                  modalType === 'reject'
                    ? 'e.g. Incomplete academic certificates, failed eligibility criteria...'
                    : modalType === 'correction'
                    ? 'e.g. Grade 10 certificate is missing, photo is unclear...'
                    : 'Optional notes for the registrar record...'
                }
                className={`w-full px-4 py-3 vision-input rounded-xl text-sm placeholder:text-slate-500 resize-none border ${
                  modalType === 'reject' ? 'border-rose-500/40 focus:border-rose-500' :
                  modalType === 'correction' ? 'border-orange-500/40 focus:border-orange-500' :
                  'border-white/10'
                }`}
              />
              {modalType !== 'approve' && !modalNotes.trim() && (
                <p className="text-[10px] text-rose-400 mt-1">A reason is required to proceed.</p>
              )}
            </div>

            <div className="flex justify-end gap-2">
              <button
                onClick={() => { setModalType(null); setModalNotes(''); }}
                className="px-4 py-2 text-xs font-bold text-slate-300 hover:text-white bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (modalType === 'approve') handleStatusChange('approved', modalNotes);
                  if (modalType === 'reject') handleStatusChange('rejected', modalNotes);
                  if (modalType === 'correction') handleStatusChange('correction_required', modalNotes);
                }}
                disabled={actionLoading || (modalType !== 'approve' && !modalNotes.trim())}
                className={`px-5 py-2 text-white text-xs font-bold rounded-xl transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shadow-md ${
                  modalType === 'approve' ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-900/40' :
                  modalType === 'reject' ? 'bg-rose-600 hover:bg-rose-500 shadow-rose-900/40' :
                  'bg-orange-600 hover:bg-orange-500 shadow-orange-900/40'
                }`}
              >
                {actionLoading ? 'Processing...' : (
                  modalType === 'approve' ? 'Approve & Matriculate' :
                  modalType === 'reject' ? 'Confirm Rejection' :
                  'Send Correction Request'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* In-Portal Document Preview Modal */}
      <DocumentPreviewModal
        doc={previewDoc}
        title={previewDoc?.title}
        onClose={() => setPreviewDoc(null)}
      />

      {/* Official Student ID Badge Modal */}
      {showIDModal && application?.student && (
        <StudentIDCardModal
          student={{
            id: application.student.id,
            student_id: application.student.student_id,
            full_name: profile?.full_name || application.applicant?.email || 'N/A',
            first_name: profile?.first_name || '',
            father_name: profile?.father_name || '',
            grandfather_name: profile?.grandfather_name || '',
            email: application.applicant?.email || '',
            phone: profile?.phone || '',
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
            department: program?.department?.name || '-',
            department_code: program?.department?.code || '',
            occupation: program?.occupation?.name || '-',
            occupation_code: program?.occupation?.code || '',
            qualification_level: program?.qualification_level?.name || '-',
            academic_year: program?.admission_period?.academic_year || '2026/2027',
            enrollment_date: application.reviewed_at ? new Date(application.reviewed_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
            issue_date: application.reviewed_at ? new Date(application.reviewed_at).toLocaleDateString('en-GB') : new Date().toLocaleDateString('en-GB'),
            expiry_date: `30/06/${new Date().getFullYear() + 3}`,
            photo_url: photoUrl,
            status: application.student.status || 'active',
          }}
          onClose={() => setShowIDModal(false)}
        />
      )}
    </div>
  );
};

export default AdminApplicationDetailPage;
