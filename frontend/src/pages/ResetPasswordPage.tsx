import React, { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { authApi } from '../services/api';
import ThemeToggle from '../components/ThemeToggle';
import CollegeLogo from '../components/CollegeLogo';

const ResetPasswordPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const urlToken = searchParams.get('token') || '';
  const urlEmail = searchParams.get('email') || '';

  const [email, setEmail] = useState(urlEmail);
  const [code, setCode] = useState('');
  const [token] = useState(urlToken);
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');

    if (password.length < 8) {
      setError('New password must be at least 8 characters long.');
      return;
    }

    if (password !== passwordConfirmation) {
      setError('Password and confirmation do not match.');
      return;
    }

    if (!token && !code.trim()) {
      setError('Please enter the 6-digit verification code from your email.');
      return;
    }

    setLoading(true);

    try {
      const data = await authApi.resetPassword({
        email: email.trim(),
        token: token || undefined,
        code: code.trim() || undefined,
        password,
        password_confirmation: passwordConfirmation,
      });

      setSuccessMessage(data?.message || 'Password reset successful! Redirecting to Sign In...');
      setTimeout(() => {
        navigate('/login', { replace: true });
      }, 2000);
    } catch (err: any) {
      const msg =
        err.response?.data?.message ||
        (err.response?.data?.errors ? Object.values(err.response.data.errors).flat().join(' ') : null) ||
        'Failed to reset password. Please check your code or request a new one.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#060b26] text-slate-200 font-sans relative flex flex-col justify-between selection:bg-[#0075ff] selection:text-white overflow-x-hidden">
      <div className="absolute top-0 left-1/3 w-[500px] h-[500px] bg-[#0075ff]/15 rounded-full blur-[140px] pointer-events-none"></div>
      <div className="absolute bottom-10 right-10 w-[500px] h-[500px] bg-[#7551ff]/15 rounded-full blur-[140px] pointer-events-none"></div>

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
            Sign In
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 relative z-20">
        <div className="max-w-md w-full vision-card rounded-3xl p-7 sm:p-10 border border-white/10 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-[#0075ff] to-transparent"></div>

          <div className="text-center space-y-2 mb-7">
            <h1 className="text-2xl font-black text-white tracking-tight">Reset Password</h1>
            <p className="text-xs text-slate-400">
              {token
                ? 'Choose a strong new password for your account'
                : 'Enter your email, 6-digit reset code, and new password'}
            </p>
          </div>

          {error && (
            <div className="bg-rose-500/15 border border-rose-500/30 text-rose-300 p-3.5 rounded-2xl text-xs mb-5 flex items-start space-x-2.5">
              <span className="w-2 h-2 rounded-full bg-rose-400 shrink-0 mt-1"></span>
              <span className="flex-1 leading-relaxed">{error}</span>
            </div>
          )}

          {successMessage && (
            <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 p-4 rounded-2xl text-xs mb-5 space-y-2">
              <p className="leading-relaxed">{successMessage}</p>
              <Link to="/login" className="inline-block font-bold text-white underline">
                Go to Sign In now →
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

            {!token && (
              <div>
                <label htmlFor="code" className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                  6-Digit Reset Code
                </label>
                <input
                  id="code"
                  type="text"
                  maxLength={6}
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  className="w-full px-4 py-3 vision-input rounded-xl text-sm font-mono tracking-widest placeholder:text-slate-500"
                  placeholder="123456"
                />
              </div>
            )}

            <div>
              <label htmlFor="password" className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                New Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-4 pr-11 py-3 vision-input rounded-xl text-sm placeholder:text-slate-500 font-medium"
                  placeholder="At least 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-slate-400 hover:text-white text-xs font-semibold"
                  tabIndex={-1}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="passwordConfirmation" className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1.5">
                Confirm New Password
              </label>
              <input
                id="passwordConfirmation"
                type={showPassword ? 'text' : 'password'}
                required
                value={passwordConfirmation}
                onChange={(e) => setPasswordConfirmation(e.target.value)}
                className="w-full px-4 py-3 vision-input rounded-xl text-sm placeholder:text-slate-500 font-medium"
                placeholder="Confirm new password"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center py-3.5 px-4 bg-[#0075ff] hover:bg-[#0060df] text-white rounded-xl text-sm font-bold shadow-lg shadow-blue-500/30 transition disabled:opacity-50"
            >
              {loading ? 'Resetting Password...' : 'Reset Password'}
            </button>

            <div className="text-center pt-2 text-xs text-slate-400">
              <Link to="/forgot-password" className="font-semibold text-[#0075ff] hover:text-[#00d8d6] transition">
                Request a new reset code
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

export default ResetPasswordPage;
