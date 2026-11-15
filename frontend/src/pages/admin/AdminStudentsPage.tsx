import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { adminApi, referenceApi } from '../../services/api';
import StudentIDCardModal, { StudentIDData, resolvePhotoUrl } from '../../components/StudentIDCardModal';

const AdminStudentsPage: React.FC = () => {
  const [students, setStudents] = useState<StudentIDData[]>([]);
  const [departments, setDepartments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [selectedStudentForCard, setSelectedStudentForCard] = useState<StudentIDData | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      setLoading(true);
      setError('');
      const [studentsRes, deptsRes] = await Promise.all([
        adminApi.getStudents(),
        referenceApi.getDepartments(),
      ]);
      setStudents(studentsRes.students || []);
      setDepartments(deptsRes.departments || []);
    } catch (err: any) {
      console.error('Failed to load students:', err);
      setError(err.response?.data?.message || 'Failed to fetch student directory.');
    } finally {
      setLoading(false);
    }
  };

  const filteredStudents = students.filter((s) => {
    const matchesSearch =
      s.full_name?.toLowerCase().includes(search.toLowerCase()) ||
      s.student_id?.toLowerCase().includes(search.toLowerCase()) ||
      s.email?.toLowerCase().includes(search.toLowerCase());

    const matchesDept =
      departmentFilter === 'all' || s.department === departmentFilter;

    return matchesSearch && matchesDept;
  });

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h2 className="text-xl font-bold text-white">Admitted Students & ID Registry</h2>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
              {students.length} Matriculated
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Official records of all admitted students with generated institutional matriculation IDs
          </p>
        </div>

        <Link
          to="/admin/applications"
          className="inline-flex items-center space-x-2 px-4 py-2 text-xs font-bold text-white bg-[#0075ff] hover:bg-[#0060df] rounded-xl shadow-lg shadow-blue-500/30 transition transform hover:-translate-y-0.5"
        >
          <span>Review Applications to Generate IDs</span>
          <span>→</span>
        </Link>
      </div>

      {/* Explanatory Banner: How IDs are generated */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-[#0075ff]/15 via-emerald-500/10 to-transparent border border-white/10 flex items-start space-x-3.5">
        <div className="w-8 h-8 rounded-xl bg-[#0075ff]/20 text-[#0075ff] flex items-center justify-center font-bold text-sm shrink-0">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" />
          </svg>
        </div>
        <div className="space-y-1">
          <h4 className="text-xs font-bold text-white uppercase tracking-wider">
            How Student IDs are Generated in this System
          </h4>
          <p className="text-xs text-slate-300 leading-relaxed">
            Student IDs follow the official college format <strong>HTC-[YEAR]-[SEQUENCE]</strong> (e.g. <code>HTC-2026-0001</code>). To generate an ID for a candidate, go to <Link to="/admin/applications" className="text-[#00d8d6] hover:underline font-semibold">Applications</Link>, review the candidate's certificates, and click <strong>"Approve & Matriculate"</strong>. The system automatically creates the official student record and generates their unique ID.
          </p>
        </div>
      </div>

      {error && (
        <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 p-4 rounded-2xl text-xs">
          {error}
        </div>
      )}

      {/* Filters */}
      <div className="vision-card p-4 rounded-2xl flex flex-col md:flex-row items-center gap-4">
        <div className="flex-1 w-full">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by student name, ID number (e.g. HTC-2026-0001), or email..."
            className="w-full px-4 py-2.5 vision-input rounded-xl text-xs placeholder:text-slate-500"
          />
        </div>

        <div className="w-full md:w-64">
          <select
            value={departmentFilter}
            onChange={(e) => setDepartmentFilter(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl text-xs bg-[#0f1735] border border-white/10 text-white focus:outline-none"
          >
            <option value="all">All Departments</option>
            {departments.map((d) => (
              <option key={d.id} value={d.name}>
                {d.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Students Table */}
      <div className="vision-card rounded-2xl overflow-hidden">
        {loading ? (
          <div className="p-12 text-center text-slate-400 text-xs flex flex-col items-center space-y-3">
            <div className="w-8 h-8 border-2 border-[#0075ff] border-t-transparent rounded-full animate-spin" />
            <span>Loading admitted students directory...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <div className="p-12 text-center text-slate-400 text-xs space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-white/5 flex items-center justify-center mx-auto text-slate-400">
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M12 14l9-5-9-5-9 5 9 5zm0 0l6.16-3.422a12.083 12.083 0 01.665 6.479A11.952 11.952 0 0012 20.055a11.952 11.952 0 00-6.824-2.998 12.078 12.078 0 01.665-6.479L12 14zm-4 6v-7.5l4-2.222" />
              </svg>
            </div>
            <p className="font-semibold text-white">No students found matching your filter.</p>
            <p className="text-[11px] text-slate-500">
              When you approve candidate applications, their matriculation records and Student IDs will appear here.
            </p>
          </div>
        ) : (
          <table className="w-full text-left" style={{ tableLayout: 'fixed' }}>
            <colgroup>
              <col style={{ width: '17%' }} />
              <col style={{ width: '22%' }} />
              <col style={{ width: '25%' }} />
              <col style={{ width: '12%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '11%' }} />
            </colgroup>
            <thead>
              <tr className="border-b border-white/10 bg-white/[0.03]">
                <th className="py-2.5 px-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">Student ID</th>
                <th className="py-2.5 px-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">Full Name</th>
                <th className="py-2.5 px-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">Trade · Dept · Year</th>
                <th className="py-2.5 px-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">Level</th>
                <th className="py-2.5 px-3 text-[9px] font-bold uppercase tracking-wider text-slate-400">Status</th>
                <th className="py-2.5 px-3 text-[9px] font-bold uppercase tracking-wider text-slate-400 text-center">ID Card</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {filteredStudents.map((s) => (
                <tr key={s.id} className="hover:bg-white/[0.03] transition-colors group">

                  {/* Student ID */}
                  <td className="py-3 px-3 align-middle">
                    <span className="font-mono font-bold text-[10px] text-[#00d8d6] bg-[#00d8d6]/10 px-2 py-0.5 rounded-md border border-[#00d8d6]/25 block truncate">
                      {s.student_id}
                    </span>
                  </td>

                  {/* Full Name + Email */}
                  <td className="py-3 px-3 align-middle">
                    <div className="font-semibold text-white text-[11px] leading-snug truncate">{s.full_name}</div>
                    <div className="text-[9px] text-slate-500 truncate mt-0.5">{s.email}</div>
                  </td>

                  {/* Trade + Dept + Year — merged into one compact cell */}
                  <td className="py-3 px-3 align-middle">
                    <div className="text-white text-[11px] font-medium truncate">{s.occupation || '-'}</div>
                    <div className="text-[9px] text-slate-500 truncate">{s.department || '-'}</div>
                    <div className="text-[9px] text-slate-600 font-mono mt-0.5">{s.academic_year || '2026/2027'}</div>
                  </td>

                  {/* Qualification Level */}
                  <td className="py-3 px-3 align-middle">
                    <span className="inline-block text-[10px] font-bold text-amber-300 bg-amber-400/10 border border-amber-400/25 px-1.5 py-0.5 rounded whitespace-nowrap">
                      {s.qualification_level || 'Level I'}
                    </span>
                  </td>

                  {/* Status */}
                  <td className="py-3 px-3 align-middle">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 whitespace-nowrap">
                      <span className="w-1 h-1 rounded-full bg-emerald-400 animate-pulse shrink-0"></span>
                      {s.status?.toUpperCase() || 'ACTIVE'}
                    </span>
                  </td>

                  {/* Generate ID Card — icon button + text, fully visible */}
                  <td className="py-3 px-3 align-middle text-center">
                    <button
                      type="button"
                      title="Generate Student ID Card"
                      onClick={() => setSelectedStudentForCard(s)}
                      className="inline-flex flex-col items-center justify-center gap-0.5 w-full py-1.5 px-1 rounded-lg font-bold text-[9px] text-white bg-[#043324] hover:bg-emerald-700 border border-emerald-500 shadow-sm transition-all duration-150 cursor-pointer group-hover:border-emerald-400 active:scale-95"
                    >
                      <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8}>
                        <rect x="2" y="5" width="20" height="14" rx="2" strokeLinecap="round" strokeLinejoin="round" />
                        <circle cx="8.5" cy="12" r="2" strokeLinecap="round" strokeLinejoin="round" />
                        <path strokeLinecap="round" strokeLinejoin="round" d="M13.5 9h5M13.5 12h5M13.5 15h3" />
                      </svg>
                      <span className="leading-none">ID Card</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Official Student ID Card Modal & Printable Badge */}
      {selectedStudentForCard && (
        <StudentIDCardModal
          student={{
            ...selectedStudentForCard,
            photo_url: resolvePhotoUrl(selectedStudentForCard.photo_url),
          }}
          onClose={() => setSelectedStudentForCard(null)}
        />
      )}
    </div>
  );
};

export default AdminStudentsPage;
