import React, { useEffect, useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { authApi } from '../services/api';

interface AccountSecurityPanelProps {
  profilePhone?: string;
}

const AccountSecurityPanel: React.FC<AccountSecurityPanelProps> = ({ profilePhone }) => {
  const { user, updateAuthUser } = useAuth();

  // Email verification state
  const [emailCode, setEmailCode] = useState('');
  const [emailLoading, setEmailLoading] = useState(false);
  const [emailMsg, setEmailMsg] = useState('');
  const [emailErr, setEmailErr] = useState('');
  const [emailDevCode, setEmailDevCode] = useState('');

  // Phone verification (optional) state
  const [phoneInput, setPhoneInput] = useState(user?.phone || profilePhone || '');
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneLoading, setPhoneLoading] = useState(false);
  const [phoneMsg, setPhoneMsg] = useState('');
  const [phoneErr, setPhoneErr] = useState('');
  const [phoneDevCode, setPhoneDevCode] = useState('');

  // Change password state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOthersOnPassword, setRevokeOthersOnPassword] = useState(true);
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMsg, setPwMsg] = useState('');
  const [pwErr, setPwErr] = useState('');

  // Sessions & login history state
  const [sessions, setSessions] = useState<any[]>([]);
  const [loginHistory, setLoginHistory] = useState<any[]>([]);
  const [securityLoading, setSecurityLoading] = useState(true);
  const [sessionMsg, setSessionMsg] = useState('');
  const [sessionErr, setSessionErr] = useState('');

  useEffect(() => {
    if (!phoneInput && (user?.phone || profilePhone)) {
      setPhoneInput(user?.phone || profilePhone || '');
    }
  }, [user?.phone, profilePhone]);

  useEffect(() => {
    loadSecurityData();
  }, []);

  const loadSecurityData = async () => {
    try {
      setSecurityLoading(true);
      const [sessionsRes, historyRes] = await Promise.allSettled([
        authApi.getSessions(),
        authApi.getLoginHistory(),
      ]);
      if (sessionsRes.status === 'fulfilled') {
        setSessions(sessionsRes.value?.sessions || []);
      }
      if (historyRes.status === 'fulfilled') {
        setLoginHistory(historyRes.value?.login_history || []);
      }
    } catch (err) {
      console.error('Failed to load security metadata:', err);
    } finally {
      setSecurityLoading(false);
    }
  };

  // --- Email Verification ---
  const handleSendEmailCode = async () => {
    setEmailErr('');
    setEmailMsg('');
    setEmailDevCode('');
    setEmailLoading(true);
    try {
      const res = await authApi.sendEmailVerification();
      setEmailMsg(res?.message || 'Verification code sent.');
      if (res?.dev_code) setEmailDevCode(res.dev_code);
      if (res?.user) updateAuthUser(res.user);
    } catch (err: any) {
      setEmailErr(err.response?.data?.message || 'Failed to send verification code.');
    } finally {
      setEmailLoading(false);
    }
  };

  const handleVerifyEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailCode.trim().length !== 6) {
      setEmailErr('Please enter the 6-digit verification code.');
      return;
    }
    setEmailErr('');
    setEmailMsg('');
    setEmailLoading(true);
    try {
      const res = await authApi.verifyEmail(emailCode.trim());
      setEmailMsg(res?.message || 'Email verified successfully!');
      setEmailCode('');
      setEmailDevCode('');
      if (res?.user) updateAuthUser(res.user);
    } catch (err: any) {
      setEmailErr(err.response?.data?.message || 'Invalid verification code.');
    } finally {
      setEmailLoading(false);
    }
  };

  // --- Optional Phone Verification ---
  const handleSendPhoneOtp = async () => {
    setPhoneErr('');
    setPhoneMsg('');
    setPhoneDevCode('');
    setPhoneLoading(true);
    try {
      const res = await authApi.sendPhoneVerification(phoneInput.trim());
      setPhoneMsg(res?.message || 'SMS OTP sent.');
      if (res?.dev_code) setPhoneDevCode(res.dev_code);
      if (res?.user) updateAuthUser(res.user);
    } catch (err: any) {
      const msg =
        err.response?.data?.errors
          ? Object.values(err.response.data.errors).flat().join(' ')
          : err.response?.data?.message;
      setPhoneErr(msg || 'Failed to send phone OTP.');
    } finally {
      setPhoneLoading(false);
    }
  };

  const handleVerifyPhone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phoneCode.trim().length !== 6) {
      setPhoneErr('Please enter the 6-digit OTP code.');
      return;
    }
    setPhoneErr('');
    setPhoneMsg('');
    setPhoneLoading(true);
    try {
      const res = await authApi.verifyPhone(phoneCode.trim());
      setPhoneMsg(res?.message || 'Phone number verified successfully!');
      setPhoneCode('');
      setPhoneDevCode('');
      if (res?.user) updateAuthUser(res.user);
    } catch (err: any) {
      setPhoneErr(err.response?.data?.message || 'Invalid OTP code.');
    } finally {
      setPhoneLoading(false);
    }
  };

  // --- Change Password ---
  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwErr('');
    setPwMsg('');

    if (newPassword.length < 8) {
      setPwErr('New password must be at least 8 characters long.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwErr('New password and confirmation do not match.');
      return;
    }

    setPwLoading(true);
    try {
      const res = await authApi.changePassword({
        current_password: currentPassword,
        password: newPassword,
        password_confirmation: confirmPassword,
        revoke_other_sessions: revokeOthersOnPassword,
      });
      setPwMsg(res?.message || 'Password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      loadSecurityData();
    } catch (err: any) {
      const msg =
        err.response?.data?.errors
          ? Object.values(err.response.data.errors).flat().join(' ')
          : err.response?.data?.message;
      setPwErr(msg || 'Failed to change password.');
    } finally {
      setPwLoading(false);
    }
  };

  // --- Session Management ---
  const handleRevokeSession = async (tokenId: number) => {
    setSessionErr('');
    setSessionMsg('');
    try {
      const res = await authApi.revokeSession(tokenId);
      setSessionMsg(res?.message || 'Session signed out.');
      loadSecurityData();
    } catch (err: any) {
      setSessionErr(err.response?.data?.message || 'Failed to revoke session.');
    }
  };

  const handleRevokeOthers = async () => {
    setSessionErr('');
    setSessionMsg('');
    try {
      const res = await authApi.revokeOtherSessions();
      setSessionMsg(res?.message || 'Signed out all other sessions.');
      loadSecurityData();
    } catch (err: any) {
      setSessionErr(err.response?.data?.message || 'Failed to sign out other sessions.');
    }
  };

  const formatDate = (iso?: string | null) => {
    if (!iso) return '—';
    return new Date(iso).toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const otherSessionsCount = sessions.filter((s) => !s.is_current).length;

  return (
    <div className="space-y-6">
      {/* Row 1: Email Verification & Optional Phone Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Email Verification */}
        <div className="vision-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Email Verification</h3>
              <p className="text-xs text-slate-400 mt-0.5 truncate max-w-[240px]">{user?.email}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                user?.email_verified
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-amber-500/20 text-amber-400 border-amber-500/30'
              }`}
            >
              {user?.email_verified ? 'Verified' : 'Unverified'}
            </span>
          </div>

          {emailErr && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{emailErr}</div>
          )}
          {emailMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">
              {emailMsg}
              {emailDevCode && (
                <div className="mt-1 font-mono text-[11px] text-white">
                  Dev Preview Code: <strong>{emailDevCode}</strong>
                </div>
              )}
            </div>
          )}

          {user?.email_verified ? (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-slate-300">
              Verified on <strong className="text-white">{formatDate(user.email_verified_at)}</strong>. Your account email can be used for password recovery and official notifications.
            </div>
          ) : (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleSendEmailCode}
                disabled={emailLoading}
                className="px-4 py-2 rounded-xl bg-[#0075ff] hover:bg-[#0060df] text-white text-xs font-bold transition disabled:opacity-50 force-white"
              >
                {emailLoading ? 'Sending...' : 'Send Verification Code'}
              </button>

              <form onSubmit={handleVerifyEmail} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={emailCode}
                  onChange={(e) => setEmailCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit code"
                  className="flex-1 px-3.5 py-2 vision-input rounded-xl text-xs font-mono tracking-widest"
                />
                <button
                  type="submit"
                  disabled={emailLoading || emailCode.length !== 6}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50 force-white"
                >
                  Verify
                </button>
              </form>
            </div>
          )}
        </div>

        {/* Optional Phone Verification */}
        <div className="vision-card rounded-3xl p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-bold text-white uppercase tracking-wider">Phone Verification</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-slate-300 font-semibold">
                  Optional
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">{user?.phone || phoneInput || 'No phone number added yet'}</p>
            </div>
            <span
              className={`px-2.5 py-1 rounded-full text-[10px] font-bold border ${
                user?.phone_verified
                  ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30'
                  : 'bg-slate-500/20 text-slate-300 border-slate-500/30'
              }`}
            >
              {user?.phone_verified ? 'Verified' : 'Not Verified'}
            </span>
          </div>

          {phoneErr && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{phoneErr}</div>
          )}
          {phoneMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">
              {phoneMsg}
              {phoneDevCode && (
                <div className="mt-1 font-mono text-[11px] text-white">
                  Dev SMS OTP Preview: <strong>{phoneDevCode}</strong>
                </div>
              )}
            </div>
          )}

          {user?.phone_verified ? (
            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 text-xs text-slate-300">
              Phone <strong className="text-white">{user.phone}</strong> verified on{' '}
              <strong className="text-white">{formatDate(user.phone_verified_at)}</strong>.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="0912345678 or +251912345678"
                  className="flex-1 px-3.5 py-2 vision-input rounded-xl text-xs font-medium"
                />
                <button
                  type="button"
                  onClick={handleSendPhoneOtp}
                  disabled={phoneLoading || !phoneInput.trim()}
                  className="px-4 py-2 rounded-xl bg-[#0075ff] hover:bg-[#0060df] text-white text-xs font-bold transition disabled:opacity-50 shrink-0 force-white"
                >
                  {phoneLoading ? 'Sending...' : 'Send OTP'}
                </button>
              </div>

              <form onSubmit={handleVerifyPhone} className="flex gap-2">
                <input
                  type="text"
                  maxLength={6}
                  value={phoneCode}
                  onChange={(e) => setPhoneCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Enter 6-digit SMS OTP"
                  className="flex-1 px-3.5 py-2 vision-input rounded-xl text-xs font-mono tracking-widest"
                />
                <button
                  type="submit"
                  disabled={phoneLoading || phoneCode.length !== 6}
                  className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition disabled:opacity-50 force-white"
                >
                  Verify Phone
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Change Password & Active Sessions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Change Password (5 cols) */}
        <div className="lg:col-span-5 vision-card rounded-3xl p-6 space-y-4">
          <div className="border-b border-white/10 pb-3">
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Change Password</h3>
            <p className="text-xs text-slate-400 mt-0.5">Update your account password regularly for security</p>
          </div>

          {pwErr && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{pwErr}</div>
          )}
          {pwMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">{pwMsg}</div>
          )}

          <form onSubmit={handleChangePassword} className="space-y-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 vision-input rounded-xl text-xs"
                placeholder="Enter current password"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                New Password
              </label>
              <input
                type="password"
                required
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 vision-input rounded-xl text-xs"
                placeholder="At least 8 characters"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 vision-input rounded-xl text-xs"
                placeholder="Re-enter new password"
              />
            </div>

            <label className="flex items-center space-x-2 text-xs text-slate-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={revokeOthersOnPassword}
                onChange={(e) => setRevokeOthersOnPassword(e.target.checked)}
                className="rounded border-white/20 bg-[#121212] text-[#0075ff]"
              />
              <span>Sign out all other active devices</span>
            </label>

            <button
              type="submit"
              disabled={pwLoading}
              className="w-full py-2.5 px-4 rounded-xl bg-[#0075ff] hover:bg-[#0060df] text-white text-xs font-bold shadow-md shadow-blue-500/20 transition disabled:opacity-50 force-white"
            >
              {pwLoading ? 'Updating Password...' : 'Update Password'}
            </button>
          </form>
        </div>

        {/* Active Sessions & Device Management (7 cols) */}
        <div className="lg:col-span-7 vision-card rounded-3xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/10 pb-3">
            <div>
              <h3 className="text-sm font-bold text-white uppercase tracking-wider">Active Sessions</h3>
              <p className="text-xs text-slate-400 mt-0.5">Manage devices currently signed into your portal</p>
            </div>
            {otherSessionsCount > 0 && (
              <button
                type="button"
                onClick={handleRevokeOthers}
                className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 text-xs font-bold transition shrink-0"
              >
                Sign Out All Other Devices ({otherSessionsCount})
              </button>
            )}
          </div>

          {sessionErr && (
            <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs">{sessionErr}</div>
          )}
          {sessionMsg && (
            <div className="p-2.5 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs">{sessionMsg}</div>
          )}

          {securityLoading ? (
            <div className="py-10 text-center text-xs text-slate-400">Loading active sessions...</div>
          ) : sessions.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">No active sessions found.</div>
          ) : (
            <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
              {sessions.map((sess) => (
                <div
                  key={sess.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/5"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-bold text-white truncate">{sess.device_name}</span>
                      {sess.is_current && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                          Current Session
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono">
                      IP: {sess.ip_address} • Last active: {formatDate(sess.last_used_at)}
                    </div>
                    {sess.expires_at && (
                      <div className="text-[10px] text-slate-500">
                        Expires: {formatDate(sess.expires_at)}
                      </div>
                    )}
                  </div>

                  {!sess.is_current && (
                    <button
                      type="button"
                      onClick={() => handleRevokeSession(sess.id)}
                      className="px-3 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500 text-rose-400 hover:text-white border border-rose-500/30 text-[11px] font-bold transition shrink-0"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Row 3: Login History Table */}
      <div className="vision-card rounded-3xl p-6 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div>
            <h3 className="text-sm font-bold text-white uppercase tracking-wider">Login History</h3>
            <p className="text-xs text-slate-400 mt-0.5">Recent sign-in activity, IP addresses, and status logs</p>
          </div>
          <button
            type="button"
            onClick={loadSecurityData}
            className="text-xs font-bold text-[#0075ff] hover:text-[#00d8d6] transition"
          >
            ↻ Refresh
          </button>
        </div>

        {securityLoading ? (
          <div className="py-8 text-center text-xs text-slate-400">Loading login history...</div>
        ) : loginHistory.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-400">No login events recorded yet.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                  <th className="pb-2.5 px-2">Date & Time</th>
                  <th className="pb-2.5 px-2">Device / Browser</th>
                  <th className="pb-2.5 px-2">IP Address</th>
                  <th className="pb-2.5 px-2">Status</th>
                  <th className="pb-2.5 px-2 text-right">Session State</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {loginHistory.map((item) => (
                  <tr key={item.id} className="hover:bg-white/[0.02] transition">
                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-300 whitespace-nowrap">
                      {formatDate(item.logged_in_at)}
                    </td>
                    <td className="py-2.5 px-2 text-white font-medium">
                      {item.device_name}
                    </td>
                    <td className="py-2.5 px-2 font-mono text-[11px] text-slate-400">
                      {item.ip_address || '—'}
                    </td>
                    <td className="py-2.5 px-2">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          item.status === 'success'
                            ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                            : 'bg-rose-500/15 text-rose-400 border-rose-500/30'
                        }`}
                      >
                        {item.status === 'success' ? 'Success' : item.failure_reason || 'Failed'}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right text-[11px] text-slate-400">
                      {item.status !== 'success'
                        ? 'Blocked'
                        : item.is_current
                        ? <span className="text-emerald-400 font-bold">Active Now</span>
                        : item.logged_out_at
                        ? `Signed out ${formatDate(item.logged_out_at)}`
                        : 'Session Active'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AccountSecurityPanel;
