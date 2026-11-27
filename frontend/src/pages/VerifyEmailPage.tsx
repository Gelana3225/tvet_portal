import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { authApi } from '../services/api';
import { useAuth } from '../contexts/AuthContext';
import CollegeLogo from '../components/CollegeLogo';

const VerifyEmailPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { checkAuth } = useAuth();
  const [status, setStatus] = useState<'verifying' | 'success' | 'error'>('verifying');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    const email = searchParams.get('email') || '';
    const token = searchParams.get('token') || '';

    if (!email || !token) {
      setStatus('error');
      setMessage('Invalid or incomplete email verification link.');
      return;
    }

    authApi
      .verifyEmailByToken(email, token)
      .then((res) => {
        setStatus('success');
        setMessage(res?.message || 'Email address verified successfully!');
        checkAuth().catch(() => {});
      })
      .catch((err) => {
        setStatus('error');
        setMessage(err.response?.data?.message || 'This verification link is invalid or has expired.');
      });
  }, [searchParams]);

  return (
    <div className="min-h-screen bg-[#060b26] text-slate-200 flex items-center justify-center p-4">
      <div className="max-w-md w-full vision-card rounded-3xl p-8 border border-white/10 text-center space-y-5">
        <div className="flex justify-center">
          <CollegeLogo size={48} />
        </div>
        <h1 className="text-xl font-black text-white">Email Verification</h1>
        <p
          className={`text-sm leading-relaxed ${
            status === 'success'
              ? 'text-emerald-400'
              : status === 'error'
              ? 'text-rose-400'
              : 'text-slate-300'
          }`}
        >
          {message}
        </p>
        <div className="pt-2">
          <Link
            to="/dashboard/security"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-[#0075ff] hover:bg-[#0060df] text-white text-xs font-bold transition force-white"
          >
            Go to Account & Security →
          </Link>
        </div>
      </div>
    </div>
  );
};

export default VerifyEmailPage;
