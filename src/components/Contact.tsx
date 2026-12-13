import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Tilt from 'react-parallax-tilt';
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Globe,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from 'lucide-react';
import { FaWhatsapp, FaLinkedin, FaGithub } from 'react-icons/fa';
import EarthCanvas from './3D/Earth';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useSound } from '../context/SoundContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import {
  analyticsAPI,
  contactAPI,
  DEFAULT_CONTACT_CONFIG,
  type ContactBudgetOption,
} from '../api/services';
import { LAUNCH_LITE_PRICE } from '../lib/pricing';
import toast from 'react-hot-toast';

// ============================================================================
// TYPES & CONFIGURATION
// ============================================================================

interface ContactFormState {
  name: string;
  email: string;
  subject: string;
  message: string;
  project_type: string;
  estimated_budget: string;
}

type ContactField = 'name' | 'email' | 'message';

interface BudgetOptionView extends ContactBudgetOption {
  accent: string;
  activeCard: string;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MESSAGE_LIMIT = 2000;

const PROJECT_TYPE_LABELS: Record<string, string> = {
  'Launch Lite / Micro Build': `Launch Lite / Micro Build (from $${LAUNCH_LITE_PRICE})`,
  'Full Stack Web': 'Full Stack Web Application',
  'AI / ML Solutions': 'AI & Machine Learning Solution',
  'Mobile App': 'Cross-Platform Mobile App (Flutter)',
  'Cloud Architecture': 'Cloud Architecture & DevOps',
  'UI/UX Design': 'UI / UX Design System',
  'Full-Time Hiring': 'Full-Time / Contract Role',
};

const formatProjectType = (value: string): string => PROJECT_TYPE_LABELS[value] ?? value;

const createInitialForm = (
  projectTypes: string[],
  budgets: ContactBudgetOption[],
): ContactFormState => ({
  name: '',
  email: '',
  subject: '',
  message: '',
  project_type: projectTypes[0] ?? '',
  estimated_budget:
    budgets.find((budget) => /popular/i.test(budget.badge || ''))?.range ??
    budgets[0]?.range ??
    '',
});

/** Static Tailwind accents cycled across the CMS-configured budget ranges. */
const BUDGET_ACCENTS = [
  { accent: 'text-emerald-600 dark:text-emerald-400', activeCard: 'border-emerald-500/60 bg-emerald-500/10 ring-2 ring-emerald-500/20' },
  { accent: 'text-cyan-600 dark:text-cyan-400', activeCard: 'border-cyan-500/60 bg-cyan-500/10 ring-2 ring-cyan-500/20' },
  { accent: 'text-blue-600 dark:text-blue-400', activeCard: 'border-blue-500/60 bg-blue-500/10 ring-2 ring-blue-500/20' },
  { accent: 'text-purple-600 dark:text-purple-400', activeCard: 'border-purple-500/60 bg-purple-500/10 ring-2 ring-purple-500/20' },
  { accent: 'text-amber-600 dark:text-amber-400', activeCard: 'border-amber-500/60 bg-amber-500/10 ring-2 ring-amber-500/20' },
  { accent: 'text-rose-600 dark:text-rose-400', activeCard: 'border-rose-500/60 bg-rose-500/10 ring-2 ring-rose-500/20' },
];

// ============================================================================
// SHARED HELPERS
// ============================================================================

/** Clipboard write with a legacy fallback for insecure origins / webviews. */
const copyTextToClipboard = async (text: string): Promise<boolean> => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the hidden textarea strategy.
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
};

const inputClass = (hasError?: boolean): string =>
  [
    'w-full rounded-2xl border bg-gray-50 px-3.5 py-2.5 text-xs text-gray-900 outline-none transition-all placeholder:text-gray-400 focus:ring-2 dark:bg-gray-800/90 dark:text-white sm:text-sm',
    hasError
      ? 'border-red-400 focus:ring-red-500/40 dark:border-red-500/70'
      : 'border-gray-200 focus:ring-blue-500 dark:border-gray-700',
  ].join(' ');

const FieldError = ({ id, message }: { id: string; message: string }) => (
  <p
    id={id}
    role="alert"
    className="mt-1 flex items-center gap-1 text-[10px] font-semibold text-red-500"
  >
    <AlertCircle className="h-3 w-3 shrink-0" />
    {message}
  </p>
);

// ============================================================================
// MAIN COMPONENT
// ============================================================================

const Contact = () => {
  const { profile, siteSettings } = usePublicPortfolio();
  const { playClick, playHover, playSuccess } = useSound();
  const { enable3D, reducedMotion, tier, isTouch } = useDeviceCapabilities();
  const canTilt = !reducedMotion && tier !== 'low' && !isTouch;

  // Everything below is CMS-controlled from Admin → Contact Section.
  const contactConfig = siteSettings?.contact_config ?? DEFAULT_CONTACT_CONFIG;

  const projectTypeOptions = useMemo(
    () =>
      contactConfig.project_types?.length
        ? contactConfig.project_types
        : DEFAULT_CONTACT_CONFIG.project_types,
    [contactConfig.project_types],
  );

  const budgetOptions = useMemo<BudgetOptionView[]>(
    () =>
      (contactConfig.budget_options?.length
        ? contactConfig.budget_options
        : DEFAULT_CONTACT_CONFIG.budget_options
      ).map((option, index) => ({
        ...option,
        ...BUDGET_ACCENTS[index % BUDGET_ACCENTS.length],
      })),
    [contactConfig.budget_options],
  );

  const [formData, setFormData] = useState<ContactFormState>(() =>
    createInitialForm(projectTypeOptions, budgetOptions),
  );
  const [touched, setTouched] = useState<Partial<Record<ContactField, boolean>>>({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [hasCopiedEmail, setHasCopiedEmail] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState<string | null>(null);
  const [subjectTouched, setSubjectTouched] = useState(false);

  // Keep the selected project type / budget valid when CMS options change.
  useEffect(() => {
    setFormData((previous) => {
      const projectType = projectTypeOptions.includes(previous.project_type)
        ? previous.project_type
        : projectTypeOptions[0] ?? '';
      const budget = budgetOptions.some((option) => option.range === previous.estimated_budget)
        ? previous.estimated_budget
        : budgetOptions.find((option) => /popular/i.test(option.badge || ''))?.range ??
          budgetOptions[0]?.range ??
          '';
      if (projectType === previous.project_type && budget === previous.estimated_budget) {
        return previous;
      }
      return { ...previous, project_type: projectType, estimated_budget: budget };
    });
  }, [budgetOptions, projectTypeOptions]);

  // ----------------------------- Live profile data -------------------------
  const emailAddress = profile?.email?.trim() || '';
  const phoneNumber = profile?.phone?.trim() || '';
  const ownerName = profile?.name?.trim() || 'the portfolio owner';
  const whatsappBase =
    profile?.whatsapp?.trim() ||
    (phoneNumber ? `https://wa.me/${phoneNumber.replace(/[^0-9]/g, '')}` : '');
  const whatsappHref = whatsappBase
    ? `${whatsappBase.split('?')[0]}?text=${encodeURIComponent(
        `Hi ${ownerName}! I found your portfolio and would like to discuss a project.`,
      )}`
    : '';
  const linkedinUrl = profile?.linkedin?.trim() || '';
  const githubUrl = profile?.github?.trim() || '';
  const workingHours = siteSettings?.working_hours?.trim() || '';
  const timezone = siteSettings?.timezone?.trim() || '';

  // ----------------------------- Validation --------------------------------
  const errors = useMemo<Partial<Record<ContactField, string>>>(() => {
    const next: Partial<Record<ContactField, string>> = {};
    const name = formData.name.trim();
    const email = formData.email.trim();
    const message = formData.message.trim();

    if (!name) next.name = 'Please enter your name.';
    else if (name.length < 2) next.name = 'Name must be at least 2 characters.';

    if (!email) next.email = 'Please enter your email address.';
    else if (!EMAIL_PATTERN.test(email)) next.email = 'Enter a valid email address.';

    if (!message) next.message = 'Tell me a little about the project.';
    else if (message.length < 10) next.message = 'Please write at least 10 characters.';

    return next;
  }, [formData]);

  const isValid = Object.keys(errors).length === 0;

  const fieldError = useCallback(
    (field: ContactField): string | undefined =>
      touched[field] || hasAttemptedSubmit ? errors[field] : undefined,
    [errors, hasAttemptedSubmit, touched],
  );

  const nameError = fieldError('name');
  const emailError = fieldError('email');
  const messageError = fieldError('message');

  const selectedBudget = useMemo(
    () =>
      budgetOptions.find((option) => option.range === formData.estimated_budget) ??
      budgetOptions.find((option) => /popular/i.test(option.badge || '')) ??
      budgetOptions[0],
    [budgetOptions, formData.estimated_budget],
  );

  // ----------------------------- Handlers ----------------------------------
  const updateField = useCallback((field: keyof ContactFormState, value: string) => {
    setFormData((previous) => ({ ...previous, [field]: value }));
  }, []);

  const handleBlur = useCallback((field: ContactField) => {
    setTouched((previous) => ({ ...previous, [field]: true }));
  }, []);

  const handleProjectTypeChange = useCallback((value: string) => {
    playClick();
    setFormData((previous) => ({
      ...previous,
      project_type: value,
      // Keep the subject in sync until the visitor edits it themselves.
      subject: subjectTouched ? previous.subject : `${value} Inquiry`,
    }));
  }, [playClick, subjectTouched]);

  const handleBudgetChange = useCallback(
    (range: string) => {
      playClick();
      updateField('estimated_budget', range);
    },
    [playClick, updateField],
  );

  const copyEmailToClipboard = useCallback(async () => {
    if (!emailAddress) return;
    playClick();
    const copied = await copyTextToClipboard(emailAddress);
    if (!copied) {
      toast.error('Could not copy the email address.');
      return;
    }
    setHasCopiedEmail(true);
    toast.success('Email copied to clipboard!');
    window.setTimeout(() => setHasCopiedEmail(false), 2500);
  }, [emailAddress, playClick]);

  const handleWhatsAppClick = useCallback(() => {
    void analyticsAPI.track('outbound_click', {
      channel: 'whatsapp',
      source: 'contact_section',
    });
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setHasAttemptedSubmit(true);

    if (!isValid) {
      const firstInvalid = (['name', 'email', 'message'] as ContactField[]).find(
        (field) => errors[field],
      );
      if (firstInvalid) document.getElementById(`contact-${firstInvalid}`)?.focus();
      toast.error('Please fix the highlighted fields.');
      return;
    }

    if (isSubmitting) return;

    try {
      setIsSubmitting(true);
      playClick();

      const response = await contactAPI.sendMessage({
        name: formData.name.trim(),
        email: formData.email.trim(),
        subject: formData.subject.trim() || `${formData.project_type} Inquiry`,
        message: formData.message.trim(),
        project_type: formData.project_type,
        estimated_budget: formData.estimated_budget,
        source: 'contact_form',
      });

      playSuccess();
      setSubmittedMessage(response?.message || contactConfig.success_message);
      toast.success('Message delivered successfully!');

      void analyticsAPI.track('contact_submit', {
        project_type: formData.project_type,
        estimated_budget: formData.estimated_budget,
        source: 'contact_form',
      });

      setFormData(createInitialForm(projectTypeOptions, budgetOptions));
      setTouched({});
      setHasAttemptedSubmit(false);
      setSubjectTouched(false);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : 'Failed to send message. Please try again in a moment.',
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  // Memoised so typing in the form never re-renders the WebGL globe subtree.
  const earthStage = useMemo(
    () =>
      enable3D ? (
        <EarthCanvas />
      ) : (
        <div className="relative flex h-full w-full items-center justify-center">
          <div className="relative flex h-32 w-32 items-center justify-center rounded-full bg-gradient-to-br from-blue-500 via-cyan-500 to-emerald-500 shadow-[0_0_60px_rgba(59,130,246,0.45)]">
            <Globe className="h-14 w-14 text-white/90" />
            <span aria-hidden className="absolute -inset-4 rounded-full border border-blue-400/30" />
            <span
              aria-hidden
              className="absolute -inset-8 rounded-full border border-dashed border-cyan-400/20"
            />
          </div>
        </div>
      ),
    [enable3D],
  );

  const enterY = reducedMotion ? 0 : 16;

  return (
    <section
      id="contact"
      className="relative min-h-dvh overflow-hidden bg-gradient-to-b from-gray-100 via-gray-50 to-gray-100 px-4 py-16 transition-colors duration-300 dark:from-gray-900 dark:via-gray-950 dark:to-gray-900 sm:px-6 sm:py-24 lg:px-8"
    >
      {/* Ambient field */}
      {!reducedMotion && (
        <>
          <div
            aria-hidden
            className="pointer-events-none absolute left-[5%] top-24 h-56 w-56 rounded-full bg-blue-500/10 blur-[90px]"
          />
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-24 right-[4%] h-64 w-64 rounded-full bg-purple-500/10 blur-[105px]"
          />
        </>
      )}

      <div className="relative z-10 mx-auto w-full max-w-7xl space-y-8 sm:space-y-10">
        {/* Header */}
        <div className="space-y-2.5 text-center">
          <motion.div
            initial={{ opacity: 0, y: enterY }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            className="inline-flex items-center gap-2 rounded-full border border-blue-500/20 bg-blue-500/10 px-3.5 py-1.5 text-xs font-semibold text-blue-600 backdrop-blur-md dark:text-blue-400"
          >
            <Send className="h-3.5 w-3.5" />
            <span>Let&apos;s Build Something Exceptional</span>
          </motion.div>

          <motion.h2
            initial={{ opacity: 0, y: enterY }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: reducedMotion ? 0 : 0.08 }}
            className="bg-gradient-to-r from-blue-400 via-purple-500 to-pink-500 bg-clip-text text-2xl font-extrabold text-transparent sm:text-4xl md:text-5xl"
          >
            {contactConfig.headline}
          </motion.h2>

          <motion.p
            initial={{ opacity: 0, y: enterY }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ delay: reducedMotion ? 0 : 0.16 }}
            className="mx-auto max-w-lg text-xs leading-relaxed text-gray-600 dark:text-gray-400 sm:text-sm md:text-base"
          >
            {contactConfig.subheadline}
          </motion.p>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1 text-[9px] font-black uppercase tracking-wider">
            <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-emerald-600 dark:text-emerald-400">
              <ShieldCheck className="h-3 w-3" /> Secure backend
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-blue-600 dark:text-blue-400">
              <Clock className="h-3 w-3" /> Reply within 1 business day
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-purple-500/20 bg-purple-500/10 px-2.5 py-1 text-purple-600 dark:text-purple-400">
              <Zap className="h-3 w-3" /> Launch Lite from ${LAUNCH_LITE_PRICE}
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 sm:gap-8 lg:grid-cols-12">
          {/* ── Form first on phones, right column on desktop ─────────────── */}
          <motion.div
            initial={{ opacity: 0, x: reducedMotion ? 0 : 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: reducedMotion ? 0.2 : 0.55 }}
            className="order-1 lg:order-2 lg:col-span-7"
          >
            <Tilt
              tiltMaxAngleX={canTilt ? 4 : 0}
              tiltMaxAngleY={canTilt ? 4 : 0}
              perspective={1000}
              scale={canTilt ? 1.005 : 1}
              transitionSpeed={500}
              tiltEnable={canTilt}
              glareEnable={canTilt}
              glareMaxOpacity={0.06}
            >
              <AnimatePresence mode="wait" initial={false}>
                {!contactConfig.enabled ? (
                  <motion.div
                    key="contact-closed"
                    initial={{ opacity: 0, y: reducedMotion ? 0 : 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reducedMotion ? 0 : -10 }}
                    className="rounded-3xl border border-amber-500/20 bg-white/90 p-6 text-center shadow-2xl backdrop-blur-2xl dark:bg-gray-900/90 sm:p-10"
                  >
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-500/15 text-amber-500">
                      <Mail className="h-7 w-7" />
                    </div>
                    <h3 className="mt-4 text-lg font-black text-gray-900 dark:text-white">
                      The contact form is temporarily paused
                    </h3>
                    <p className="mx-auto mt-1.5 max-w-sm text-xs leading-5 text-gray-500 dark:text-gray-400">
                      You can still reach {ownerName} directly through WhatsApp or email.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      {whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={handleWhatsAppClick}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-emerald-600"
                        >
                          <FaWhatsapp className="h-3.5 w-3.5" /> WhatsApp
                        </a>
                      )}
                      {emailAddress && (
                        <a
                          href={`mailto:${emailAddress}`}
                          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-blue-500/30 bg-blue-500/10 px-4 py-2.5 text-xs font-bold text-blue-600 transition-colors hover:bg-blue-500/20 dark:text-blue-400"
                        >
                          <Mail className="h-3.5 w-3.5" /> Email
                        </a>
                      )}
                    </div>
                  </motion.div>
                ) : submittedMessage ? (
                  <motion.div
                    key="contact-success"
                    role="status"
                    aria-live="polite"
                    initial={{ opacity: 0, scale: reducedMotion ? 1 : 0.97 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: reducedMotion ? 1 : 0.97 }}
                    transition={{ duration: reducedMotion ? 0 : 0.28 }}
                    className="rounded-3xl border border-emerald-500/20 bg-white/90 p-6 text-center shadow-2xl backdrop-blur-2xl dark:bg-gray-900/90 sm:p-10"
                  >
                    <motion.div
                      initial={{ scale: reducedMotion ? 1 : 0 }}
                      animate={{ scale: 1 }}
                      transition={{ type: 'spring', stiffness: 300, damping: 18 }}
                      className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-500"
                    >
                      <CheckCircle2 className="h-8 w-8" />
                    </motion.div>
                    <h3 className="mt-4 text-xl font-black text-gray-900 dark:text-white">
                      Message delivered
                    </h3>
                    <p className="mx-auto mt-1.5 max-w-md text-xs leading-5 text-gray-500 dark:text-gray-400">
                      {submittedMessage}
                    </p>
                    <div className="mt-5 grid gap-2 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          playClick();
                          setSubmittedMessage(null);
                        }}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-r from-blue-600 to-indigo-600 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-blue-500/20 transition-all hover:from-blue-700 hover:to-indigo-700 active:scale-95"
                      >
                        <MessageSquare className="h-3.5 w-3.5" /> Send another message
                      </button>
                      {contactConfig.show_whatsapp && whatsappHref && (
                        <a
                          href={whatsappHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={handleWhatsAppClick}
                          className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-bold text-emerald-600 transition-all hover:bg-emerald-500/20 active:scale-95 dark:text-emerald-400"
                        >
                          <FaWhatsapp className="h-3.5 w-3.5" /> Chat on WhatsApp
                        </a>
                      )}
                    </div>
                  </motion.div>
                ) : (
                  <motion.form
                    key="contact-form"
                    noValidate
                    onSubmit={handleSubmit}
                    initial={{ opacity: 0, y: reducedMotion ? 0 : 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: reducedMotion ? 0 : -12 }}
                    transition={{ duration: reducedMotion ? 0 : 0.25 }}
                    className="space-y-4 rounded-3xl border border-gray-200 bg-white/90 p-6 shadow-2xl backdrop-blur-2xl dark:border-gray-800 dark:bg-gray-900/90 sm:p-8"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-0.5">
                        <h3 className="text-xl font-extrabold text-gray-900 dark:text-white sm:text-2xl">
                          Send a Message
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                          Fill in your project details for an immediate follow-up.
                        </p>
                      </div>
                      <span className="hidden shrink-0 items-center gap-1 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2 py-1 text-[9px] font-bold uppercase tracking-wide text-emerald-600 dark:text-emerald-400 xs:inline-flex">
                        <ShieldCheck className="h-3 w-3" /> Secure
                      </span>
                    </div>

                    {/* Low-price callout */}
                    <div className="flex items-start gap-2 rounded-2xl border border-emerald-500/20 bg-emerald-500/[0.06] px-3 py-2.5 text-[10px] font-semibold leading-4 text-emerald-700 dark:text-emerald-300">
                      <Zap className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                      <span>{contactConfig.low_price_note}</span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="contact-name"
                          className="mb-1 block text-[11px] font-semibold text-gray-700 dark:text-gray-300"
                        >
                          Your Name *
                        </label>
                        <input
                          id="contact-name"
                          type="text"
                          autoComplete="name"
                          value={formData.name}
                          onChange={(event) => updateField('name', event.target.value)}
                          onBlur={() => handleBlur('name')}
                          aria-invalid={Boolean(nameError)}
                          aria-describedby={nameError ? 'contact-name-error' : undefined}
                          placeholder="e.g. Elena Rostova"
                          className={inputClass(Boolean(nameError))}
                        />
                        {nameError && <FieldError id="contact-name-error" message={nameError} />}
                      </div>

                      <div>
                        <label
                          htmlFor="contact-email"
                          className="mb-1 block text-[11px] font-semibold text-gray-700 dark:text-gray-300"
                        >
                          Your Email *
                        </label>
                        <input
                          id="contact-email"
                          type="email"
                          autoComplete="email"
                          value={formData.email}
                          onChange={(event) => updateField('email', event.target.value)}
                          onBlur={() => handleBlur('email')}
                          aria-invalid={Boolean(emailError)}
                          aria-describedby={emailError ? 'contact-email-error' : undefined}
                          placeholder="e.g. elena@company.com"
                          className={inputClass(Boolean(emailError))}
                        />
                        {emailError && <FieldError id="contact-email-error" message={emailError} />}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor="contact-project-type"
                          className="mb-1 block text-[11px] font-semibold text-gray-700 dark:text-gray-300"
                        >
                          Project Type
                        </label>
                        <select
                          id="contact-project-type"
                          value={formData.project_type}
                          onChange={(event) => handleProjectTypeChange(event.target.value)}
                          className="w-full rounded-2xl border border-gray-200 bg-gray-50 px-3.5 py-2.5 text-xs text-gray-900 outline-none transition-all focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800/90 dark:text-white sm:text-sm"
                        >
                          {projectTypeOptions.map((option) => (
                            <option key={option} value={option}>
                              {formatProjectType(option)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label
                          htmlFor="contact-subject"
                          className="mb-1 block text-[11px] font-semibold text-gray-700 dark:text-gray-300"
                        >
                          Subject <span className="text-gray-400">(optional)</span>
                        </label>
                        <input
                          id="contact-subject"
                          type="text"
                          value={formData.subject}
                          onChange={(event) => {
                            setSubjectTouched(true);
                            updateField('subject', event.target.value);
                          }}
                          placeholder="Auto-filled from project type"
                          className={inputClass(false)}
                        />
                      </div>
                    </div>

                    {/* Budget selector */}
                    <div>
                      <div className="mb-1.5 flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1 text-[11px] font-semibold text-gray-700 dark:text-gray-300">
                          <Wallet className="h-3 w-3 text-blue-500" /> Estimated Budget
                        </span>
                        <span className="text-[9px] font-bold uppercase tracking-wider text-gray-400">
                          Tap a range
                        </span>
                      </div>

                      <div
                        className="grid grid-cols-2 gap-2 sm:grid-cols-3"
                        role="radiogroup"
                        aria-label="Estimated budget"
                      >
                        {budgetOptions.map((option) => {
                          const active = formData.estimated_budget === option.range;
                          return (
                            <label
                              key={option.id}
                              className={`relative cursor-pointer rounded-2xl border p-2.5 transition-all focus-within:ring-2 focus-within:ring-blue-500/40 active:scale-[0.98] ${
                                active
                                  ? option.activeCard
                                  : 'border-gray-200 bg-gray-50/70 hover:border-blue-300 dark:border-gray-700 dark:bg-gray-800/50'
                              }`}
                            >
                              <input
                                type="radio"
                                name="estimated_budget"
                                value={option.range}
                                checked={active}
                                onChange={() => handleBudgetChange(option.range)}
                                className="sr-only"
                              />
                              {option.badge && (
                                <span
                                  className={`absolute -top-1.5 right-2 rounded-full px-1.5 py-0.5 text-[8px] font-black uppercase text-white ${
                                    option.badge === 'Lowest price' ? 'bg-emerald-500' : 'bg-blue-600'
                                  }`}
                                >
                                  {option.badge}
                                </span>
                              )}
                              <span
                                className={`block text-[9px] font-black uppercase tracking-wide ${
                                  active ? option.accent : 'text-gray-500'
                                }`}
                              >
                                {option.label}
                              </span>
                              <span className="mt-0.5 block text-[11px] font-bold text-gray-900 dark:text-white">
                                {option.range}
                              </span>
                              <span className="mt-0.5 block text-[9px] leading-tight text-gray-400">
                                {option.scope}
                              </span>
                            </label>
                          );
                        })}
                      </div>

                      <p className="mt-1.5 flex items-start gap-1 text-[10px] leading-4 text-gray-500 dark:text-gray-400">
                        <Sparkles className="mt-0.5 h-3 w-3 shrink-0 text-blue-500" />
                        <span>
                          Selected:{' '}
                          <strong className="text-gray-700 dark:text-gray-200">
                            {selectedBudget?.range ?? 'Custom scope'}
                          </strong>{' '}
                          · typical delivery {selectedBudget?.delivery ?? 'after a quick call'}. We
                          can right-size the scope after a quick call.
                        </span>
                      </p>
                    </div>

                    {/* Message */}
                    <div>
                      <div className="mb-1 flex items-center justify-between">
                        <label
                          htmlFor="contact-message"
                          className="block text-[11px] font-semibold text-gray-700 dark:text-gray-300"
                        >
                          Message &amp; Requirements *
                        </label>
                        <span
                          className={`text-[9px] font-bold tabular-nums ${
                            formData.message.length > MESSAGE_LIMIT * 0.9
                              ? 'text-amber-500'
                              : 'text-gray-400'
                          }`}
                        >
                          {formData.message.length}/{MESSAGE_LIMIT}
                        </span>
                      </div>
                      <textarea
                        id="contact-message"
                        rows={4}
                        maxLength={MESSAGE_LIMIT}
                        value={formData.message}
                        onChange={(event) => updateField('message', event.target.value)}
                        onBlur={() => handleBlur('message')}
                        aria-invalid={Boolean(messageError)}
                        aria-describedby={messageError ? 'contact-message-error' : undefined}
                        placeholder="Tell me about your project goals, timelines, or role details..."
                        className={`${inputClass(Boolean(messageError))} resize-none`}
                      />
                      {messageError ? (
                        <FieldError id="contact-message-error" message={messageError} />
                      ) : (
                        <p className="mt-1 text-[9px] text-gray-400">
                          Minimum 10 characters. Include goals, timeline or useful links.
                        </p>
                      )}
                    </div>

                    <motion.button
                      type="submit"
                      disabled={isSubmitting}
                      whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                      className="group relative flex w-full items-center justify-center gap-2 overflow-hidden rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 py-3.5 text-xs font-bold text-white shadow-xl shadow-blue-500/25 transition-all hover:from-blue-700 hover:to-purple-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                    >
                      <span
                        aria-hidden
                        className="absolute inset-0 -translate-x-full bg-gradient-to-r from-transparent via-white/20 to-transparent transition-transform duration-700 group-hover:translate-x-full"
                      />
                      {isSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send className="h-4 w-4" />
                      )}
                      <span className="relative">
                        {isSubmitting ? 'Delivering message...' : `Send Message to ${ownerName}`}
                      </span>
                    </motion.button>
                  </motion.form>
                )}
              </AnimatePresence>
            </Tilt>
          </motion.div>

          {/* ── Channels + 3D Earth, left column on desktop ──────────────── */}
          <motion.div
            initial={{ opacity: 0, x: reducedMotion ? 0 : -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: reducedMotion ? 0.2 : 0.55 }}
            className="order-2 space-y-4 sm:space-y-6 lg:order-1 lg:col-span-5"
          >
            {/* Quick contact cards */}
            <div className="space-y-4 rounded-3xl border border-gray-200 bg-white/85 p-6 shadow-xl backdrop-blur-xl dark:border-gray-800 dark:bg-gray-900/85 sm:p-7">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-lg font-extrabold text-gray-900 dark:text-white sm:text-xl">
                  Direct Channels
                </h3>
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/10 px-2 py-0.5 text-[9px] font-black uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" /> Open
                </span>
              </div>

              <div className="space-y-3">
                {contactConfig.show_whatsapp && whatsappHref && (
                  <a
                    href={whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleWhatsAppClick}
                    onMouseEnter={playHover}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-emerald-500/20 bg-emerald-500/10 p-3.5 transition-all hover:-translate-y-0.5 hover:bg-emerald-500/20 hover:shadow-lg hover:shadow-emerald-500/10"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-500 text-white shadow-md transition-transform group-hover:rotate-3 group-hover:scale-110">
                        <FaWhatsapp className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-xs font-bold text-gray-900 dark:text-white sm:text-sm">
                            WhatsApp Instant Chat
                          </span>
                          <span className="relative flex h-1.5 w-1.5 shrink-0">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          </span>
                        </div>
                        <div className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                          Fastest response · usually minutes
                        </div>
                      </div>
                    </div>
                    <span className="flex shrink-0 items-center gap-1 text-xs font-bold text-emerald-600 transition-transform group-hover:translate-x-0.5 dark:text-emerald-400">
                      Chat <ArrowRight className="h-3 w-3" />
                    </span>
                  </a>
                )}

                {emailAddress && (
                  <div className="flex items-center justify-between gap-3 rounded-2xl border border-blue-500/20 bg-blue-500/10 p-3.5">
                    <div className="flex min-w-0 items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500 text-white shadow-md">
                        <Mail className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-gray-900 dark:text-white sm:text-sm">
                          Direct Email
                        </div>
                        <div className="truncate text-[11px] text-gray-500 dark:text-gray-400">
                          {emailAddress}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={copyEmailToClipboard}
                      aria-label="Copy email address"
                      title="Copy email"
                      className="ml-1.5 shrink-0 rounded-xl bg-blue-500/20 p-2 text-blue-600 transition-colors hover:bg-blue-500/30 active:scale-95 dark:text-blue-400"
                    >
                      {hasCopiedEmail ? (
                        <Check className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Copy className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                )}

                {(linkedinUrl || githubUrl) && (
                  <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                    {linkedinUrl && (
                      <a
                        href={linkedinUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-100 p-2.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-blue-50 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-blue-950/40"
                      >
                        <FaLinkedin className="h-4 w-4 shrink-0 text-blue-500" />
                        <span className="truncate">LinkedIn</span>
                      </a>
                    )}
                    {githubUrl && (
                      <a
                        href={githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-2 rounded-xl border border-gray-200 bg-gray-100 p-2.5 text-xs font-semibold text-gray-700 transition-colors hover:bg-gray-200 dark:border-gray-700 dark:bg-gray-800 dark:text-gray-200 dark:hover:bg-gray-700"
                      >
                        <FaGithub className="h-4 w-4 shrink-0 text-purple-500" />
                        <span className="truncate">GitHub</span>
                      </a>
                    )}
                  </div>
                )}

                {!(contactConfig.show_whatsapp && whatsappHref) &&
                  !emailAddress &&
                  !linkedinUrl &&
                  !githubUrl && (
                  <p className="py-2 text-xs text-gray-500 dark:text-gray-400">
                    Send an inquiry directly using the form.
                  </p>
                )}
              </div>

              {(workingHours || timezone || profile?.location) && (
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3 text-[11px] text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  <span className="inline-flex items-center gap-1">
                    <Clock className="h-3 w-3 text-blue-500" />
                    <span>{workingHours || 'Mon - Fri'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3 text-purple-500" />
                    <span>{timezone || profile?.location}</span>
                  </span>
                </div>
              )}
            </div>

            {/* 3D Planet / static globe */}
            <div
              className="relative w-full overflow-hidden rounded-3xl border border-blue-500/20 shadow-2xl h-[220px] sm:h-[260px]"
              aria-label="Global remote availability"
            >
              <div className="absolute inset-0 bg-gradient-to-br from-[#020817] via-[#0a1628] to-[#020817]" />
              <div className="absolute inset-0">{earthStage}</div>
              <div className="absolute bottom-2.5 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-white/10 bg-white/10 px-3 py-1 text-[10px] font-semibold text-blue-300 shadow-lg backdrop-blur sm:text-xs">
                <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-green-400" />
                Global Remote · Available Worldwide
              </div>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

export default Contact;
