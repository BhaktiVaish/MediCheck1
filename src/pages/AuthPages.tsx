import { useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ShieldAlert,
  Eye,
  EyeOff,
  FlaskConical,
  QrCode,
  ShieldCheck,
  Check,
  Lock,
} from 'lucide-react';
import { Logo } from '../components/Logo';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import type { UserRole } from '../lib/types';

const LAB_VISUAL = '/src/assets/images/hero_medicheck_lab_1798648664673.jpg';

interface AuthPageProps {
  mode: 'login' | 'register' | 'forgot';
  onNavigate: (path: string) => void;
}

export function AuthPage({ mode, onNavigate }: AuthPageProps) {
  const { authStatus, login, register, claimAdmin } = useAuth();

  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  // Login fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [remember, setRemember] = useState(false);

  // Register fields
  const [fullName, setFullName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState<UserRole>('Laboratory Staff');

  // First-run Admin Claim
  const [adminMode, setAdminMode] = useState(false);
  const [bootstrapPasscode, setBootstrapPasscode] = useState('');

  // Forgot / Reset Password
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(loginEmail, loginPassword, remember);
      onNavigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (regPassword.length < 8) {
      setError('Password must be at least 8 characters long.');
      return;
    }
    if (!adminMode && regPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      if (adminMode) {
        await claimAdmin({
          fullName,
          email: regEmail,
          password: regPassword,
          bootstrapPasscode: bootstrapPasscode || undefined,
        });
      } else {
        await register({
          fullName,
          email: regEmail,
          password: regPassword,
          confirmPassword,
          role,
        });
      }
      onNavigate('/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string; resetCode?: string; demoNote?: string }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ email: resetEmail }) }
      );
      setInfo(
        res.resetCode
          ? `${res.message} ${res.demoNote ? `(${res.demoNote})` : ''} Verification code: ${res.resetCode}`
          : res.message
      );
      if (res.resetCode) setResetCode(res.resetCode);
      setResetStep('confirm');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start password reset.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    setSubmitting(true);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ email: resetEmail, code: resetCode, newPassword }),
      });
      setInfo(res.message);
      setResetStep('request');
      setNewPassword('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const roleCards: Array<{
    value: UserRole;
    label: string;
    desc: string;
    icon: typeof FlaskConical;
  }> = [
    {
      value: 'Laboratory Staff',
      label: 'Laboratory Staff',
      desc: 'Register medicines, run screening checks, generate PDF reports.',
      icon: FlaskConical,
    },
    {
      value: 'Public Viewer',
      label: 'Public Viewer',
      desc: 'Browse dashboards, analytics, and verify QR batch records.',
      icon: QrCode,
    },
  ];

  if (authStatus && !authStatus.hasAdmin && !authStatus.passcodeRequired) {
    roleCards.push({
      value: 'Admin',
      label: 'Admin (First-Time Setup)',
      desc: 'Full control including deletions, recall closure, and audit logs.',
      icon: ShieldCheck,
    });
  }

  return (
    <div className="min-h-screen bg-[#F3F7F7] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Brand / Atmosphere Panel */}
      <div className="hidden lg:flex lg:col-span-5 bg-[#102432] bg-clinical-grid text-white flex-col justify-between p-11 relative overflow-hidden">
        <img
          src={LAB_VISUAL}
          alt="Pharmaceutical laboratory quality workspace"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-[0.18]"
          onError={(e) => { e.currentTarget.style.display = 'none'; }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-b from-[#102432]/75 via-[#102432]/65 to-[#0C1B26]/95"
        />

        <div className="relative z-10 flex items-center justify-between">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#58D2D4] rounded-lg"
          >
            <Logo light />
          </button>
          <span className="text-[11px] font-medium text-[#9BB4C2]">Step 2 of 3</span>
        </div>

        <div className="relative z-10 max-w-md space-y-6">
          <div className="space-y-3">
            <h2 className="text-3xl font-bold leading-[1.15] tracking-tight text-white">
              Clear evidence for every medicine batch.
            </h2>
            <p className="text-sm text-[#C3D5DF] leading-relaxed">
              Sign in to track batches, compare screening parameters against reference limits, review AI-assisted observations, and issue QR-verifiable reports.
            </p>
          </div>

          <div className="space-y-3 pt-4 border-t border-white/15">
            {[
              { icon: FlaskConical, text: 'Automated Min–Max reference range comparisons' },
              { icon: ShieldCheck, text: 'Role-protected workspace with full audit history' },
              { icon: QrCode, text: 'Privacy-safe public verification via QR codes' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div key={item.text} className="flex items-center gap-3 text-sm text-[#D6E4EB]">
                  <span className="w-8 h-8 rounded-lg bg-[#087F82]/25 border border-[#45C4C7]/30 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-[#58D2D4]" />
                  </span>
                  <span>{item.text}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-[#9BB4C2]">
          <Lock className="w-3.5 h-3.5 text-[#58D2D4]" />
          <span>Salted scrypt password hashing · Server-verified sessions</span>
        </div>
      </div>

      {/* Right Interactive Auth Column */}
      <div className="lg:col-span-7 flex flex-col justify-center px-4 sm:px-8 lg:px-14 py-10">
        <div className="w-full max-w-[460px] mx-auto mc-enter">
          <div className="flex items-center justify-between mb-7">
            <div className="lg:hidden">
              <Logo size="sm" />
            </div>
            <div className="flex items-center gap-4 text-xs font-medium text-[#506676] ml-auto">
              <button
                type="button"
                onClick={() => onNavigate('/verify')}
                className="hover:text-[#087F82] transition-colors"
              >
                Verify QR
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/home')}
                className="inline-flex items-center gap-1 hover:text-[#142B3B] transition-colors"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Overview
              </button>
            </div>
          </div>

          {/* First-run Admin Setup notice */}
          {authStatus && !authStatus.hasAdmin && mode !== 'forgot' && !adminMode && (
            <div className="mb-5 p-4 rounded-xl bg-[#E6F3F3] border border-[#AED8D9] text-sm text-[#142B3B]">
              <div className="flex items-start gap-3">
                <span className="w-8 h-8 rounded-lg bg-[#087F82] text-white flex items-center justify-center shrink-0 mt-0.5">
                  <ShieldAlert className="w-4 h-4" />
                </span>
                <div className="flex-1">
                  <p className="font-semibold text-[13px]">First-Time Administrator Setup</p>
                  <p className="text-xs text-[#3C5665] mt-0.5 leading-relaxed">
                    No Admin exists yet. Claim the primary Admin account to unlock audit logs, deletions, and recall management.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setAdminMode(true);
                      if (mode !== 'register') onNavigate('/register');
                    }}
                    className="mt-2 text-xs font-bold text-[#087F82] hover:underline"
                  >
                    Set up Administrator account →
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Main Elevated Card */}
          <div className="mc-card p-7 sm:p-8">
            {/* Effortless Sign In / Create Account Switcher */}
            {mode !== 'forgot' && !adminMode && (
              <div className="grid grid-cols-2 p-1 mb-6 bg-[#F3F7F7] border border-[#DCE6E8] rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    onNavigate('/login');
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                    mode === 'login'
                      ? 'bg-white text-[#142B3B] shadow-sm'
                      : 'text-[#506676] hover:text-[#142B3B]'
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    onNavigate('/register');
                  }}
                  className={`py-2 text-sm font-semibold rounded-lg transition-all ${
                    mode === 'register'
                      ? 'bg-white text-[#142B3B] shadow-sm'
                      : 'text-[#506676] hover:text-[#142B3B]'
                  }`}
                >
                  Create Account
                </button>
              </div>
            )}

            {mode === 'login' && (
              <>
                <h1 className="text-2xl font-bold text-[#142B3B] tracking-tight">Welcome back</h1>
                <p className="text-sm text-[#506676] mt-1 mb-6">
                  Enter your account details to open the MediCheck dashboard.
                </p>

                <form onSubmit={(e) => void handleLogin(e)} className="space-y-4">
                  <div>
                    <label htmlFor="login-email" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      autoComplete="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="you@laboratory.org"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30 focus:border-[#087F82] transition-colors"
                    />
                  </div>

                  <div>
                    <label htmlFor="login-password" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                      Password
                    </label>
                    <div className="relative">
                      <input
                        id="login-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={loginPassword}
                        onChange={(e) => setLoginPassword(e.target.value)}
                        placeholder="Enter your password"
                        className="w-full px-3.5 py-2.5 pr-11 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30 focus:border-[#087F82] transition-colors"
                      />
                      <button
                        type="button"
                        aria-label="Toggle password visibility"
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-[#506676] hover:text-[#142B3B] hover:bg-[#EDF3F3]"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between text-xs pt-1">
                    <label className="inline-flex items-center gap-2 text-[#506676] cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={remember}
                        onChange={(e) => setRemember(e.target.checked)}
                        className="rounded border-[#BFD0D4] text-[#087F82] focus:ring-[#087F82]"
                      />
                      Keep me signed in (7 days)
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        onNavigate('/forgot-password');
                      }}
                      className="font-semibold text-[#087F82] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>

                  {error && (
                    <div className="text-sm text-[#C94F4F] bg-[#FBECEC] border border-[#ECC1C1] rounded-xl px-3.5 py-2.5">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mc-btn-tactile w-full py-3 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-xl shadow-[0_8px_20px_-8px_rgba(8,127,130,0.6)]"
                  >
                    {submitting ? 'Signing you in...' : 'Sign In to Dashboard'}
                  </button>
                </form>
              </>
            )}

            {mode === 'register' && (
              <>
                <h1 className="text-2xl font-bold text-[#142B3B] tracking-tight">
                  {adminMode ? 'Initialize Admin Account' : 'Create your account'}
                </h1>
                <p className="text-sm text-[#506676] mt-1 mb-5">
                  {adminMode
                    ? 'One-time setup for the primary MediCheck administrator.'
                    : 'Choose your role and set up your workspace login.'}
                </p>

                <form onSubmit={(e) => void handleRegister(e)} className="space-y-4">
                  <div>
                    <label htmlFor="reg-name" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Sayali Misal"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30 focus:border-[#087F82]"
                    />
                  </div>

                  <div>
                    <label htmlFor="reg-email" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                      Email Address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      value={regEmail}
                      onChange={(e) => setRegEmail(e.target.value)}
                      placeholder="you@laboratory.org"
                      className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30 focus:border-[#087F82]"
                    />
                  </div>

                  {!adminMode && (
                    <div>
                      <span className="block text-xs font-semibold text-[#142B3B] mb-2">
                        Choose Your Role
                      </span>
                      <div className="space-y-2">
                        {roleCards.map((rc) => {
                          const Icon = rc.icon;
                          const selected = role === rc.value;
                          return (
                            <button
                              key={rc.value}
                              type="button"
                              onClick={() => setRole(rc.value)}
                              className={`w-full text-left p-3 rounded-xl border transition-all flex items-start gap-3 ${
                                selected
                                  ? 'bg-[#E6F3F3]/75 border-[#087F82] ring-1 ring-[#087F82]/30'
                                  : 'bg-[#F8FAFA] border-[#DCE6E8] hover:border-[#BFD0D4]'
                              }`}
                            >
                              <span className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                selected ? 'bg-[#087F82] text-white' : 'bg-white border border-[#DCE6E8] text-[#506676]'
                              }`}>
                                <Icon className="w-4 h-4" />
                              </span>
                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-bold text-[#142B3B] flex items-center justify-between">
                                  <span>{rc.label}</span>
                                  {selected && <Check className="w-3.5 h-3.5 text-[#087F82]" />}
                                </div>
                                <div className="text-[11px] text-[#506676] leading-snug mt-0.5">{rc.desc}</div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {adminMode && authStatus?.passcodeRequired && (
                    <div>
                      <label htmlFor="reg-passcode" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                        Administrator Setup Passcode
                      </label>
                      <input
                        id="reg-passcode"
                        type="password"
                        required
                        value={bootstrapPasscode}
                        onChange={(e) => setBootstrapPasscode(e.target.value)}
                        placeholder="Configured server passcode"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30"
                      />
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="reg-password" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                        Password
                      </label>
                      <input
                        id="reg-password"
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        value={regPassword}
                        onChange={(e) => setRegPassword(e.target.value)}
                        placeholder="Min 8 chars"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30"
                      />
                    </div>

                    {!adminMode && (
                      <div>
                        <label htmlFor="reg-confirm" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                          Confirm Password
                        </label>
                        <input
                          id="reg-confirm"
                          type={showPassword ? 'text' : 'password'}
                          required
                          minLength={8}
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Repeat password"
                          className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30"
                        />
                      </div>
                    )}
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs text-[#506676] cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      className="rounded border-[#BFD0D4] text-[#087F82]"
                    />
                    Show password characters
                  </label>

                  {error && (
                    <div className="text-sm text-[#C94F4F] bg-[#FBECEC] border border-[#ECC1C1] rounded-xl px-3.5 py-2.5">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="mc-btn-tactile w-full py-3 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] disabled:opacity-60 rounded-xl shadow-[0_8px_20px_-8px_rgba(20,43,59,0.5)]"
                  >
                    {submitting
                      ? 'Creating account...'
                      : adminMode
                        ? 'Claim Administrator Account'
                        : 'Create Account & Continue'}
                  </button>
                </form>

                {adminMode && (
                  <button
                    type="button"
                    onClick={() => setAdminMode(false)}
                    className="mt-4 text-xs font-semibold text-[#087F82] hover:underline"
                  >
                    ← Back to standard registration
                  </button>
                )}
              </>
            )}

            {mode === 'forgot' && (
              <>
                <h1 className="text-2xl font-bold text-[#142B3B] tracking-tight">Reset your password</h1>
                <p className="text-sm text-[#506676] mt-1 mb-6">
                  Request a single-use verification code to update your password.
                </p>

                {resetStep === 'request' ? (
                  <form onSubmit={(e) => void handleRequestReset(e)} className="space-y-4">
                    <div>
                      <label htmlFor="fp-email" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                        Registered Email
                      </label>
                      <input
                        id="fp-email"
                        type="email"
                        required
                        value={resetEmail}
                        onChange={(e) => setResetEmail(e.target.value)}
                        placeholder="you@laboratory.org"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30"
                      />
                    </div>
                    {error && (
                      <div className="text-sm text-[#C94F4F] bg-[#FBECEC] border border-[#ECC1C1] rounded-xl px-3.5 py-2.5">
                        {error}
                      </div>
                    )}
                    {info && (
                      <div className="text-sm text-[#16845B] bg-[#E6F4EE] border border-[#B6DFCD] rounded-xl px-3.5 py-2.5">
                        {info}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="mc-btn-tactile w-full py-3 text-sm font-semibold text-white bg-[#087F82] hover:bg-[#06696C] disabled:opacity-60 rounded-xl"
                    >
                      {submitting ? 'Generating code...' : 'Request Reset Code'}
                    </button>
                  </form>
                ) : (
                  <form onSubmit={(e) => void handleConfirmReset(e)} className="space-y-4">
                    {info && (
                      <div className="text-xs text-[#142B3B] bg-[#E6F3F3] border border-[#AED8D9] rounded-xl px-3.5 py-2.5 break-words">
                        {info}
                      </div>
                    )}
                    <div>
                      <label htmlFor="fp-code" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                        Verification Code
                      </label>
                      <input
                        id="fp-code"
                        required
                        value={resetCode}
                        onChange={(e) => setResetCode(e.target.value)}
                        className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30"
                      />
                    </div>
                    <div>
                      <label htmlFor="fp-new" className="block text-xs font-semibold text-[#142B3B] mb-1.5">
                        New Password
                      </label>
                      <input
                        id="fp-new"
                        type="password"
                        required
                        minLength={8}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="Minimum 8 characters"
                        className="w-full px-3.5 py-2.5 text-sm bg-[#F8FAFA] focus:bg-white border border-[#BFD0D4] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#087F82]/30"
                      />
                    </div>
                    {error && (
                      <div className="text-sm text-[#C94F4F] bg-[#FBECEC] border border-[#ECC1C1] rounded-xl px-3.5 py-2.5">
                        {error}
                      </div>
                    )}
                    <button
                      type="submit"
                      disabled={submitting}
                      className="mc-btn-tactile w-full py-3 text-sm font-semibold text-white bg-[#142B3B] hover:bg-[#1E3D52] disabled:opacity-60 rounded-xl"
                    >
                      {submitting ? 'Updating...' : 'Set New Password'}
                    </button>
                  </form>
                )}

                <p className="mt-6 text-center text-sm text-[#506676]">
                  <button
                    type="button"
                    onClick={() => onNavigate('/login')}
                    className="font-semibold text-[#087F82] hover:underline"
                  >
                    ← Back to Sign In
                  </button>
                </p>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
