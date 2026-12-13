import React, {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Database,
  Eye,
  EyeOff,
  Home,
  Loader2,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { authAPI } from '../api/services';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { cn } from '../lib/utils';
import toast from 'react-hot-toast';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REMEMBERED_EMAIL_KEY = 'admin-login-email';
const MIN_OWNER_PASSWORD = 10;

interface FieldErrors {
  name?: string;
  email?: string;
  password?: string;
  confirm?: string;
}

const SECURITY_FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Owner-only access',
    text: 'Roles are verified in the database, never trusted from the browser.',
  },
  {
    icon: Lock,
    title: 'Supabase Auth session',
    text: 'Server-validated tokens protect every admin request.',
  },
  {
    icon: Database,
    title: 'Single source of truth',
    text: 'Projects, skills, services, messages and settings live in Supabase.',
  },
  {
    icon: Activity,
    title: 'RLS on every table',
    text: 'Row-level policies re-check admin membership on every write.',
  },
];

const inputClass = (hasError?: boolean): string =>
  cn(
    'w-full rounded-xl border bg-gray-800/80 py-2.5 pl-10 pr-4 text-base text-white outline-none transition-all placeholder:text-gray-500 focus:ring-2 sm:text-sm',
    hasError
      ? 'border-rose-500/60 focus:ring-rose-500/40'
      : 'border-gray-700 focus:border-blue-500/60 focus:ring-blue-500/40',
  );

const FieldError = ({ id, message }: { id: string; message: string }) => (
  <p
    id={id}
    role="alert"
    className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-rose-400"
  >
    <AlertTriangle className="h-3 w-3 shrink-0" />
    {message}
  </p>
);

/** Animated password strength meter used only in the one-time setup flow. */
const PasswordMeter = ({ password }: { password: string }) => {
  const checks = useMemo(
    () => [
      { id: 'length', label: `${MIN_OWNER_PASSWORD}+ characters`, met: password.length >= MIN_OWNER_PASSWORD },
      { id: 'case', label: 'Upper & lowercase', met: /[a-z]/.test(password) && /[A-Z]/.test(password) },
      { id: 'number', label: 'A number', met: /\d/.test(password) },
      { id: 'symbol', label: 'A symbol', met: /[^A-Za-z0-9]/.test(password) },
    ],
    [password],
  );

  const score = checks.filter((check) => check.met).length;
  const labels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  const bars = ['bg-rose-500', 'bg-orange-500', 'bg-amber-500', 'bg-lime-500', 'bg-emerald-500'];

  return (
    <div className="mt-2 space-y-1.5">
      <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider">
        <span className="text-gray-500">Password strength</span>
        <span className={score >= 3 ? 'text-emerald-400' : 'text-amber-400'}>{labels[score]}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-gray-800">
        <motion.div
          className={`h-full rounded-full ${bars[score]}`}
          animate={{ width: `${(score / 4) * 100}%` }}
          transition={{ duration: 0.25 }}
        />
      </div>
      <div className="grid grid-cols-2 gap-1 text-[9px] font-semibold">
        {checks.map((check) => (
          <span key={check.id} className={check.met ? 'text-emerald-400' : 'text-gray-500'}>
            {check.met ? '✓' : '○'} {check.label}
          </span>
        ))}
      </div>
    </div>
  );
};

const AdminLogin: React.FC = () => {
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? '';
    } catch {
      return '';
    }
  });
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [rememberEmail, setRememberEmail] = useState(true);
  const [capsLock, setCapsLock] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [isCheckingBackend, setIsCheckingBackend] = useState(true);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [hasAttempted, setHasAttempted] = useState(false);

  const { login, isAuthenticated, isLoading: authLoading } = useAuth();
  const { playClick, playSuccess } = useSound();
  const { reducedMotion, tier } = useDeviceCapabilities();
  const ambientMotion = !reducedMotion && tier !== 'low';
  const navigate = useNavigate();

  useEffect(() => {
    if (isAuthenticated) navigate('/admin', { replace: true });
  }, [isAuthenticated, navigate]);

  /** Re-runnable backend probe: also powers the retry button. */
  const checkBackend = useCallback(async () => {
    setIsCheckingBackend(true);
    setConnectionError(null);
    try {
      const status = await authAPI.checkSetupStatus();
      setNeedsSetup(status.needsSetup);
      setConnectionError(
        status.reachable ? null : status.error || 'Unable to reach the Supabase backend.',
      );
    } catch (error) {
      setNeedsSetup(false);
      setConnectionError(
        error instanceof Error ? error.message : 'Unable to reach the Supabase backend.',
      );
    } finally {
      setIsCheckingBackend(false);
    }
  }, []);

  useEffect(() => {
    void checkBackend();
  }, [checkBackend]);

  const errors = useMemo<FieldErrors>(() => {
    const next: FieldErrors = {};

    if (needsSetup) {
      if (name.trim().length < 2) next.name = 'Enter your name (at least 2 characters).';
      if (password.length < MIN_OWNER_PASSWORD) {
        next.password = `Use at least ${MIN_OWNER_PASSWORD} characters.`;
      }
      if (confirmPassword !== password) next.confirm = 'Passwords do not match.';
    } else if (!password) {
      next.password = 'Enter your password.';
    }

    if (!email.trim()) next.email = 'Enter your email address.';
    else if (!EMAIL_PATTERN.test(email.trim())) next.email = 'Enter a valid email address.';

    return next;
  }, [needsSetup, name, email, password, confirmPassword]);

  const isValid = Object.keys(errors).length === 0;
  const fieldError = (field: keyof FieldErrors): string | undefined =>
    touched[field] || hasAttempted ? errors[field] : undefined;

  const friendlyError = (error: unknown): string => {
    const raw = error instanceof Error ? error.message : String(error);
    const lower = raw.toLowerCase();
    if (lower.includes('invalid login credentials')) return 'Incorrect email or password. Please try again.';
    if (lower.includes('email not confirmed')) return 'Your email address has not been confirmed yet.';
    if (lower.includes('rate limit')) return 'Too many attempts - please wait a moment and try again.';
    if (lower.includes('does not have owner access')) return 'This account is not authorised to access the admin panel.';
    return raw;
  };

  const handlePasswordKey = (event: KeyboardEvent<HTMLInputElement>) => {
    setCapsLock(event.getModifierState?.('CapsLock') ?? false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setHasAttempted(true);
    setFormError(null);

    if (!isValid) {
      const firstInvalid = (['name', 'email', 'password', 'confirm'] as const).find(
        (field) => errors[field],
      );
      if (firstInvalid) document.getElementById(`admin-${firstInvalid}`)?.focus();
      toast.error('Please fix the highlighted fields.');
      return;
    }

    if (isLoading) return;

    try {
      setIsLoading(true);
      playClick();

      if (needsSetup) {
        await authAPI.createOwner(name.trim(), email.trim().toLowerCase(), password);
        setNeedsSetup(false);

        // The bootstrap function inserts the owner role, but the next login
        // checks that row immediately. Give the database a moment to commit.
        await new Promise((resolve) => setTimeout(resolve, 600));
      }

      // One retry covers the brief window where the new role row is not yet
      // visible to the login check.
      let attempts = 0;
      while (attempts < 2) {
        try {
          await login(email.trim().toLowerCase(), password);
          break;
        } catch (loginError) {
          attempts += 1;
          if (attempts >= 2) throw loginError;
          await new Promise((resolve) => setTimeout(resolve, 800));
        }
      }

      try {
        if (rememberEmail) localStorage.setItem(REMEMBERED_EMAIL_KEY, email.trim().toLowerCase());
        else localStorage.removeItem(REMEMBERED_EMAIL_KEY);
      } catch {
        // Remembering the email is optional.
      }

      playSuccess();
      toast.success('Welcome back!');
      navigate('/admin');
    } catch (error) {
      const message = friendlyError(error);
      setFormError(message);
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  // Avoid flashing the login form while an existing owner session is checked.
  if (authLoading) {
    return (
      <div className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-slate-950 text-white">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.5) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-purple-600 shadow-lg shadow-blue-500/25">
            <ShieldCheck className="h-6 w-6" />
          </div>
          <Loader2 className="h-5 w-5 animate-spin text-blue-400" />
          <p className="text-xs text-gray-400">Restoring secure session…</p>
        </div>
      </div>
    );
  }

  const emailError = fieldError('email');
  const passwordError = fieldError('password');
  const nameError = fieldError('name');
  const confirmError = fieldError('confirm');

  return (
    <div className="relative min-h-dvh overflow-hidden bg-slate-950 text-white">
      {/* Ambient background */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(59,130,246,0.14),transparent_55%)]" />
        <div
          className="absolute inset-0 opacity-[0.06]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(148,163,184,0.5) 1px, transparent 1px), linear-gradient(90deg, rgba(148,163,184,0.5) 1px, transparent 1px)',
            backgroundSize: '42px 42px',
          }}
        />
        <motion.div
          className="absolute -left-24 top-1/4 h-72 w-72 rounded-full bg-blue-600/20 blur-3xl"
          animate={ambientMotion ? { y: [0, -18, 0], opacity: [0.5, 0.8, 0.5] } : undefined}
          transition={{ duration: 8, repeat: Infinity, ease: 'easeInOut' }}
        />
        <motion.div
          className="absolute -right-24 bottom-1/4 h-80 w-80 rounded-full bg-purple-600/20 blur-3xl"
          animate={ambientMotion ? { y: [0, 16, 0], opacity: [0.45, 0.75, 0.45] } : undefined}
          transition={{ duration: 9, repeat: Infinity, ease: 'easeInOut', delay: 1 }}
        />
        <motion.div
          className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-cyan-400/70 to-transparent"
          animate={ambientMotion ? { opacity: [0.35, 1, 0.35] } : undefined}
          transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
        />
      </div>

      <div className="relative z-10 mx-auto flex min-h-dvh w-full max-w-6xl flex-col items-center justify-center px-4 py-10 sm:px-6 lg:grid lg:grid-cols-2 lg:gap-12">
        {/* Left: brand + security briefing (desktop) */}
        <motion.div
          initial={{ opacity: 0, x: ambientMotion ? -18 : 0 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: ambientMotion ? 0.55 : 0.2 }}
          className="hidden w-full max-w-lg space-y-7 lg:block"
        >
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-500/25 bg-blue-500/10 px-3 py-1.5 text-[10px] font-black uppercase tracking-[0.18em] text-blue-300">
            <ShieldCheck className="h-3.5 w-3.5" /> Owner access
          </div>

          <div className="space-y-3">
            <h1 className="text-3xl font-black leading-tight tracking-tight sm:text-4xl">
              Portfolio{' '}
              <span className="bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 bg-clip-text text-transparent">
                Command Center
              </span>
            </h1>
            <p className="max-w-md text-sm leading-6 text-gray-400">
              A private, owner-only CMS for projects, services, credentials, messages and the
              entire portfolio dataset - backed by Supabase Auth and row-level security.
            </p>
          </div>

          <div className="space-y-2.5">
            {SECURITY_FEATURES.map(({ icon: Icon, title, text }) => (
              <div
                key={title}
                className="flex items-start gap-3 rounded-2xl border border-white/5 bg-white/[0.03] p-3.5"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-blue-400">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-gray-100">{title}</div>
                  <div className="mt-0.5 text-[11px] leading-4 text-gray-500">{text}</div>
                </div>
              </div>
            ))}
          </div>
        </motion.div>

        {/* Right: auth card */}
        <motion.div
          initial={{ opacity: 0, y: ambientMotion ? 20 : 0, scale: ambientMotion ? 0.97 : 1 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: ambientMotion ? 0.45 : 0.2 }}
          className="w-full max-w-md"
        >
          <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gray-900/75 p-6 shadow-2xl shadow-black/40 backdrop-blur-2xl sm:p-8">
            <div
              aria-hidden
              className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500"
            />

            {/* Card header */}
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/25 bg-blue-500/10 px-2.5 py-1 text-[9px] font-black uppercase tracking-wider text-blue-300">
                  <ShieldCheck className="h-3 w-3" />
                  {needsSetup ? 'First-time setup' : 'Owner sign in'}
                </span>
                <h2 className="mt-2 text-xl font-black tracking-tight text-white sm:text-2xl">
                  {needsSetup ? 'Create owner account' : 'Welcome back'}
                </h2>
                <p className="mt-1 text-xs text-gray-400">
                  {needsSetup
                    ? 'This one-time account unlocks the CMS.'
                    : 'Sign in to manage your portfolio.'}
                </p>
              </div>

              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600 to-purple-600 shadow-lg shadow-blue-500/25">
                <ShieldCheck className="h-5 w-5" />
              </div>
            </div>

            {/* Backend connection state */}
            <div className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-[10px] font-bold">
              <span className="flex min-w-0 items-center gap-1.5">
                <span
                  className={cn(
                    'h-1.5 w-1.5 shrink-0 rounded-full',
                    connectionError
                      ? 'bg-amber-400'
                      : needsSetup === null
                        ? 'animate-pulse bg-blue-400'
                        : 'bg-emerald-400',
                  )}
                />
                <span className="truncate text-gray-300">
                  {connectionError
                    ? 'Backend unreachable'
                    : needsSetup === null
                      ? 'Checking Supabase…'
                      : needsSetup
                        ? 'Supabase connected · setup required'
                        : 'Supabase connected · owner exists'}
                </span>
              </span>
              <button
                type="button"
                onClick={() => void checkBackend()}
                disabled={isCheckingBackend}
                aria-label="Recheck backend connection"
                className="shrink-0 rounded-lg p-1 text-gray-400 transition-colors hover:text-white disabled:opacity-50"
              >
                <RefreshCw className={cn('h-3 w-3', isCheckingBackend && 'animate-spin')} />
              </button>
            </div>

            <AnimatePresence initial={false}>
              {connectionError && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 flex items-start gap-2.5 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <div className="min-w-0 space-y-1">
                      <div className="font-semibold text-amber-300">
                        Supabase backend not ready
                      </div>
                      <p className="break-words leading-relaxed text-amber-200/80">
                        {connectionError}
                      </p>
                      <p className="text-[10px] leading-relaxed text-amber-200/60">
                        Apply migrations (`npx supabase db push`) and deploy functions
                        (`npx supabase functions deploy`) to the active project.
                      </p>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <AnimatePresence initial={false}>
              {formError && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden"
                >
                  <div
                    role="alert"
                    className="mt-3 flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-200"
                  >
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                    <span className="break-words">{formError}</span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {needsSetup && !connectionError && (
              <div className="mt-3 rounded-xl border border-blue-500/25 bg-blue-500/10 p-3 text-[11px] leading-relaxed text-blue-200">
                First-time setup: creates the single owner account. After signing in you can
                import the starter portfolio data.
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
              {needsSetup && (
                <div>
                  <label
                    htmlFor="admin-name"
                    className="mb-1.5 block text-xs font-semibold text-gray-300"
                  >
                    Your Name
                  </label>
                  <div className="relative">
                    <User className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                    <input
                      id="admin-name"
                      type="text"
                      maxLength={80}
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      onBlur={() => setTouched((previous) => ({ ...previous, name: true }))}
                      aria-invalid={Boolean(nameError)}
                      aria-describedby={nameError ? 'admin-name-error' : undefined}
                      placeholder="Muhammad Ahmad"
                      className={inputClass(Boolean(nameError))}
                    />
                  </div>
                  {nameError && <FieldError id="admin-name-error" message={nameError} />}
                </div>
              )}

              <div>
                <label
                  htmlFor="admin-email"
                  className="mb-1.5 block text-xs font-semibold text-gray-300"
                >
                  Admin Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    maxLength={255}
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    onBlur={() => setTouched((previous) => ({ ...previous, email: true }))}
                    aria-invalid={Boolean(emailError)}
                    aria-describedby={emailError ? 'admin-email-error' : undefined}
                    placeholder="admin@muhammadahmad.com"
                    className={inputClass(Boolean(emailError))}
                  />
                </div>
                {emailError && <FieldError id="admin-email-error" message={emailError} />}
              </div>

              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <label
                    htmlFor="admin-password"
                    className="block text-xs font-semibold text-gray-300"
                  >
                    Password
                  </label>
                  {capsLock && (
                    <span className="flex items-center gap-1 text-[9px] font-bold text-amber-400">
                      <AlertTriangle className="h-3 w-3" /> Caps Lock
                    </span>
                  )}
                </div>
                <div className="relative">
                  <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={needsSetup ? 'new-password' : 'current-password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    onKeyDown={handlePasswordKey}
                    onKeyUp={handlePasswordKey}
                    onBlur={() => setTouched((previous) => ({ ...previous, password: true }))}
                    aria-invalid={Boolean(passwordError)}
                    aria-describedby={passwordError ? 'admin-password-error' : undefined}
                    placeholder="••••••••••••"
                    className={cn(inputClass(Boolean(passwordError)), 'pr-10')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((value) => !value)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    aria-pressed={showPassword}
                    className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 transition-colors hover:text-gray-300"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
                {passwordError && (
                  <FieldError id="admin-password-error" message={passwordError} />
                )}
                {needsSetup && <PasswordMeter password={password} />}
              </div>

              {needsSetup && (
                <div>
                  <label
                    htmlFor="admin-confirm"
                    className="mb-1.5 block text-xs font-semibold text-gray-300"
                  >
                    Confirm Password
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                    <input
                      id="admin-confirm"
                      type={showConfirm ? 'text' : 'password'}
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(event) => setConfirmPassword(event.target.value)}
                      onKeyDown={handlePasswordKey}
                      onKeyUp={handlePasswordKey}
                      onBlur={() =>
                        setTouched((previous) => ({ ...previous, confirm: true }))
                      }
                      aria-invalid={Boolean(confirmError)}
                      aria-describedby={confirmError ? 'admin-confirm-error' : undefined}
                      placeholder="Repeat your password"
                      className={cn(inputClass(Boolean(confirmError)), 'pr-10')}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((value) => !value)}
                      aria-label={showConfirm ? 'Hide password confirmation' : 'Show password confirmation'}
                      aria-pressed={showConfirm}
                      className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-500 transition-colors hover:text-gray-300"
                    >
                      {showConfirm ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {confirmError && (
                    <FieldError id="admin-confirm-error" message={confirmError} />
                  )}
                </div>
              )}

              {!needsSetup && (
                <label className="flex items-center gap-2 text-[11px] font-semibold text-gray-400">
                  <input
                    type="checkbox"
                    checked={rememberEmail}
                    onChange={(event) => setRememberEmail(event.target.checked)}
                    className="h-3.5 w-3.5 rounded border-gray-600 bg-gray-800 text-blue-500 focus:ring-blue-500"
                  />
                  Remember my email on this device
                </label>
              )}

              <motion.button
                type="submit"
                disabled={isLoading || needsSetup === null}
                whileTap={ambientMotion ? { scale: 0.98 } : undefined}
                className="group relative mt-2 flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 py-3 text-sm font-bold text-white shadow-lg shadow-blue-500/25 transition-all hover:from-blue-700 hover:to-purple-700 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span
                  aria-hidden
                  className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                />
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Lock className="h-4 w-4" />
                )}
                <span className="relative">
                  {needsSetup === null
                    ? 'Checking backend…'
                    : isLoading
                      ? needsSetup
                        ? 'Creating owner…'
                        : 'Authenticating…'
                      : needsSetup
                        ? 'Create Owner Account'
                        : 'Sign In to Admin Hub'}
                </span>
                {!isLoading && <ArrowRight className="relative h-4 w-4" />}
              </motion.button>

              <p className="text-center text-[9px] leading-4 text-gray-500">
                Owner-only system · sessions are verified server-side by Supabase.
              </p>
            </form>

            {/* Footer */}
            <div className="mt-6 flex flex-col items-center gap-3 border-t border-gray-800 pt-4">
              <Link
                to="/"
                className="flex items-center gap-1 text-xs text-gray-400 transition-colors hover:text-white"
              >
                <Home className="h-3.5 w-3.5" />
                <span>Return to Portfolio</span>
              </Link>
              <p className="text-center text-[9px] font-bold uppercase tracking-wider text-gray-600">
                Supabase Auth · Row Level Security
              </p>
            </div>
          </div>
        </motion.div>
      </div>
    </div>
  );
};

export default AdminLogin;
