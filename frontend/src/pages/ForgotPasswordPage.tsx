import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { authApi } from '../services/api';
import ThemeToggle from '../components/ThemeToggle';
import CollegeLogo from '../components/CollegeLogo';

const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [devPreview, setDevPreview] = useState<{ code: string; token: string; reset_url: string } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setDevPreview(null);
    setLoading(true);

    try {
      const data = await authApi.forgotPassword(email.trim());
      setSuccessMessage(
        data?.message || 'If an account matches that email address, password reset instructions have been sent.'
      );
      if (data?.dev_reset_preview) {
        setDevPreview(data.dev_reset_preview);
      }
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (err.response?.data?.errors ? Object.values(err.response.data.errors).flat().join(' ') : null) ||
        'Unable to process password reset request. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b26] text-slate-200 font-sans relative flex flex-col justify-between selection:bg-[#0075ff] selection:text-white overflow-x-hidden">
      <div className="absolute top-0 left-1/3 w-[500px] h-[500px] bg-[#0075ff]/15 rounded-full blur-[140px] pointer-events-none"></div>
      <div className="absolute bottom-10 right-10 w-[500px] h-[500px] bg-[#7551ff]/15 rounded-full blur-[140px] pointer-events-none"></div>

      {/* Top Navigation */}
      <header className="w-full max-w-7xl mx-auto p-4 sm:p-6 flex items-center justify-between relative z-20">
        <Link to="/login" className="flex items-center space-x-3 group">
          <CollegeLogo size={42} />
          <div>
            <span className="font-extrabold text-sm tracking-wider text-white uppercase block leading-tight">
              Hawa Gelan TVET
            </span>
            <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase block">
              College Admissions Portal
            </span>
          </div>
        </Link>

        <div className="flex items-center space-x-3">
          <ThemeToggle />
          <Link
            to="/login"
            className="px-4 py-1.5 rounded-xl text-xs font-bold text-white bg-white/10 hover:bg-white/20 border border-white/10 transition"
          >
            Back to Sign In
          </Link>
        </div>
      </header>

      {/* Main Card */}
      <main className="flex-1 flex items-center justify-center px-4 py-8 relative z-20">
        <div className="max-w-md w-full vision-card rounded-3xl p-7 sm:p-10 border border-white/10 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#0075ff] to-transparent"></div>

          <div className="text-center space-y-2 mb-7">
            <div className="w-12 h-12 rounded-2xl bg-[#0075ff]/10 border border-[#0075ff]/20 flex items-center justify-center mx-auto text-[#0075ff] shadow-inner mb-3">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
              </svg>
            </div>
            <h1 className="text-2xl font-black text-white tracking-tight">Forgot Password</h1>
            <p className="text-xs text-slate-400">
              Enter your registered email address to receive a 6-digit reset code and link
            </p>
          </div>

          {error && (
            <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 p-3.5 rounded-2xl text-xs mb-5 flex items-start space-x-2.5">
              <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0 mt-1"></span>
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 p-4 rounded-2xl text-xs mb-5 space-y-3">
              <p className="leading-relaxed">{successMessage}</p>
              {devPreview && (
                <div className="p-3 rounded-xl bg-black/25 border border-emerald-500/20 space-y-1.5 text-[11px]">
                  <span className="font-bold uppercase tracking-wider text-emerald-400 block">
                    Local Mailer Preview (Dev Mode)
                  </span>
                  <div>
                    6-Digit Reset Code: <strong className="font-mono text-white text-xs">{devPreview.code}</strong>
                  </div>
                </div>
              )}
              <Link
                to={
                  devPreview
                    ? `/reset-password?email=${encodeURIComponent(email)}&token=${encodeURIComponent(devPreview.token)}`
                    : `/reset-password?email=${encodeURIComponent(email)}`
                }
                className="inline-flex items-center justify-center w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition force-white"
              >
                Continue to Reset Password →
              </Link>
            </div>
          )}

          <form className="space-y-4" onSubmit={handleSubmit}>
            <div>
              <label htmlFor="email" className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-4 py-3 vision-input rounded-xl text-sm placeholder:text-slate-500 font-medium"
                placeholder="name@example.com"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-3.5 px-4 bg-[#0075ff] hover:bg-[#0060df] text-white rounded-xl text-sm font-bold shadow-lg shadow-blue-500/30 transition disabled:opacity-50"
            >
              {loading ? 'Sending Reset Instructions...' : 'Send Reset Code'}
            </button>

            <div className="flex items-center justify-between pt-3 text-xs text-slate-400">
              <Link to="/login" className="font-semibold hover:text-white transition">
                ← Back to Sign In
              </Link>
              <Link to="/reset-password" className="font-semibold text-[#0075ff] hover:text-[#00d8d6] transition">
                Already have a code?
              </Link>
            </div>
          </form>
        </div>
      </main>

      <footer className="w-full py-4 px-4 text-center text-xs text-slate-500 relative z-20">
        <span>© {new Date().getFullYear()} Hawa Gelan TVET College • Admissions & Student Management</span>
      </footer>
    </div>
  );
};

export default ForgotPasswordPage;
