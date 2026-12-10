import React, { useState, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Terminal as TerminalIcon,
  X,
  Maximize2,
  Minimize2,
  Send,
  Flame,
  Volume2,
  VolumeX,
  Sparkles,
  ExternalLink,
  RotateCcw,
  CheckCircle2,
  Code2,
  User,
  Briefcase,
  Activity,
  Globe,
  FileText,
} from 'lucide-react';
import { useSound } from '../../context/SoundContext';
import { useTheme } from '../../context/ThemeContext';
import { usePublicPortfolio } from '../../context/PortfolioContext';
import { analyticsAPI } from '../../api/services';

interface CyberTerminalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CommandOutput {
  id: string;
  type: 'input' | 'output' | 'error' | 'success' | 'system';
  content: React.ReactNode;
}

const CyberTerminal: React.FC<CyberTerminalProps> = ({ isOpen, onClose }) => {
  const {
    isMuted,
    toggleMute,
    playKeypress,
    playBeep,
    playSuccess,
    playClick,
    playWhoosh,
    playTerminalOpen,
    playTerminalClose,
    playTerminalCommand,
    playTerminalError,
    vibrate,
  } = useSound();

  const { toggleTheme } = useTheme();
  const {
    profile,
    skills,
    projects,
    services,
    experiences,
    certificates,
    siteSettings,
    dataSource,
  } = usePublicPortfolio();

  const ownerName = profile?.name?.trim() || 'Portfolio Owner';
  const ownerFirst = ownerName.split(/\s+/)[0] || 'Owner';
  const ownerEmail = profile?.email?.trim() || '';
  const ownerPhone = profile?.phone?.trim() || '';
  const whatsappUrl = profile?.whatsapp?.trim() || '';
  const linkedinUrl = profile?.linkedin?.trim() || '';
  const githubUrl = profile?.github?.trim() || '';
  const ownerLocation = profile?.location?.trim() || '';
  const ownerRole = profile?.titles?.join(' | ') || 'Software Engineering Portfolio';
  const ownerResumeUrl = profile?.resume_url?.trim() || '';
  const isAvailable = profile?.available_for_hire ?? true;

  const [inputVal, setInputVal] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [gameState, setGameState] = useState<{
    active: boolean;
    target: number;
    attempts: number;
    score: number;
  }>({ active: false, target: 0, attempts: 0, score: 0 });

  const [outputs, setOutputs] = useState<CommandOutput[]>([
    {
      id: 'welcome-init',
      type: 'system',
      content: (
        <div className="space-y-1 text-cyan-300 font-mono text-[11px] sm:text-xs">
          <div className="flex items-center gap-1.5">
              <span className="inline-block w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <p className="font-bold text-xs sm:text-sm text-transparent bg-clip-text bg-gradient-to-r from-cyan-300 via-blue-400 to-purple-400">
              PORTFOLIO-OS Command Terminal
            </p>
          </div>
          <p className="text-gray-400 text-[10px] sm:text-[11px]">
            System initialized. Type <span className="text-yellow-400 font-bold">help</span> or tap a quick action below.
          </p>
        </div>
      ),
    },
  ]);

  const inputRef = useRef<HTMLInputElement>(null);
  const terminalBodyRef = useRef<HTMLDivElement>(null);
  const lastKeySoundTime = useRef<number>(0);
  const closeTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Mark client mount for createPortal
  useEffect(() => {
    setMounted(true);
  }, []);

  // Play sound on mount/unmount and lock background page scrolling
  useEffect(() => {
    if (isOpen) {
      setIsExiting(false);
      playTerminalOpen();
      vibrate(10);

      const previousOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';

      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 150);

      return () => {
        document.body.style.overflow = previousOverflow;
        clearTimeout(timer);
        if (closeTimeoutRef.current) {
          clearTimeout(closeTimeoutRef.current);
        }
      };
    }
  }, [isOpen, playTerminalOpen, vibrate]);

  // Handle safe close with exit animation, sound & haptic cue
  const handleSafeClose = useCallback(() => {
    if (isExiting) return;
    setIsExiting(true);
    playTerminalClose();
    vibrate(6);

    closeTimeoutRef.current = setTimeout(() => {
      onClose();
    }, 220);
  }, [isExiting, playTerminalClose, vibrate, onClose]);

  // Auto-scroll to bottom on new output
  useEffect(() => {
    if (terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [outputs]);

  // Close on ESC key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !isExiting) {
        handleSafeClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isExiting, handleSafeClose]);

  const addOutput = (
    type: 'input' | 'output' | 'error' | 'success' | 'system',
    content: React.ReactNode
  ) => {
    setOutputs((prev) => [
      ...prev,
      { id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`, type, content },
    ]);
  };

  const handleGameGuess = (guess: number) => {
    const nextAttempts = gameState.attempts + 1;

    if (guess === gameState.target) {
      playSuccess();
      vibrate([20, 30, 20]);
      addOutput(
        'success',
        <div className="space-y-1.5 font-mono text-xs text-emerald-400 bg-emerald-500/10 p-2.5 rounded-xl border border-emerald-500/30">
          <div className="flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
            <span>ACCESS GRANTED // DECRYPTION COMPLETE!</span>
          </div>
          <p className="text-gray-300 text-[11px]">
            You successfully cracked the security code in <span className="text-emerald-300 font-bold">{nextAttempts} attempts</span>!
          </p>
          <p className="text-[10px] text-gray-400">
            Type <span className="text-yellow-400 font-semibold">game</span> to start a new round.
          </p>
        </div>
      );
      setGameState({ active: false, target: 0, attempts: 0, score: 100 });
    } else if (guess < gameState.target) {
      playBeep(700);
      addOutput(
        'system',
        <div className="flex items-center gap-1.5 font-mono text-xs text-yellow-400">
          <span>🔺 TOO LOW! Try a higher code (Attempt #{nextAttempts})</span>
        </div>
      );
      setGameState((prev) => ({ ...prev, attempts: nextAttempts }));
    } else {
      playBeep(900);
      addOutput(
        'system',
        <div className="flex items-center gap-1.5 font-mono text-xs text-cyan-400">
          <span>🔻 TOO HIGH! Try a lower code (Attempt #{nextAttempts})</span>
        </div>
      );
      setGameState((prev) => ({ ...prev, attempts: nextAttempts }));
    }
  };

  const handleCommandSubmit = (cmdStr: string) => {
    const trimmed = cmdStr.trim();
    if (!trimmed) return;

    vibrate(6);
    playTerminalCommand();

    // Add command to history
    setHistory((prev) => [...prev, trimmed]);
    setHistoryIndex(-1);

    // Echo input
    addOutput(
      'input',
      <div className="flex items-center space-x-2 text-cyan-300 font-mono text-xs">
        <span className="text-emerald-400 font-bold select-none">visitor@portfolio:~$</span>
        <span className="text-white font-medium">{trimmed}</span>
      </div>
    );

    const parts = trimmed.toLowerCase().split(' ');
    const mainCmd = parts[0];

    // Number game handling
    if (gameState.active && !isNaN(parseInt(trimmed, 10))) {
      handleGameGuess(parseInt(trimmed, 10));
      setInputVal('');
      return;
    }

    switch (mainCmd) {
      case 'help': {
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs text-gray-300">
            <div className="flex items-center gap-1.5 text-yellow-400 font-bold border-b border-yellow-400/20 pb-1">
              <Sparkles className="w-3 h-3" />
              <span>Available System Commands</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-gray-300">
              <div><span className="text-cyan-400 font-bold">help</span> — Show command directory</div>
              <div><span className="text-cyan-400 font-bold">bio</span> — View {ownerName}&apos;s profile</div>
              <div><span className="text-cyan-400 font-bold">skills</span> — Live tech stack & proficiencies</div>
              <div><span className="text-cyan-400 font-bold">projects</span> — Browse live case studies</div>
              <div><span className="text-cyan-400 font-bold">services</span> — Service offerings & rates</div>
              <div><span className="text-cyan-400 font-bold">experience</span> — Career & education timeline</div>
              <div><span className="text-cyan-400 font-bold">certificates</span> — Verified credentials</div>
              <div><span className="text-cyan-400 font-bold">status</span> — Live Supabase connection telemetry</div>
              <div><span className="text-cyan-400 font-bold">contact</span> — Direct contact channels</div>
              <div><span className="text-cyan-400 font-bold">socials</span> — Repository & social links</div>
              <div><span className="text-cyan-400 font-bold">resume</span> — Curriculum Vitae details</div>
              <div><span className="text-cyan-400 font-bold">game</span> — Code decryption mini-game</div>
              <div><span className="text-cyan-400 font-bold">theme</span> — Toggle Dark / Light mode</div>
              <div><span className="text-cyan-400 font-bold">clear</span> — Clear terminal screen</div>
            </div>
          </div>
        );
        break;
      }

      case 'bio': {
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs text-gray-300 bg-gray-900/60 p-2.5 rounded-xl border border-cyan-500/20">
            <div className="flex items-center gap-2 text-emerald-400 font-bold text-xs sm:text-sm">
              <User className="w-3.5 h-3.5 text-emerald-400" />
              <span>{ownerName}</span>
            </div>
            <p className="text-cyan-300 font-semibold">
              Role: {ownerRole}
            </p>
            <p className="text-gray-300 leading-relaxed text-[11px]">
              {profile?.bio || profile?.tagline || 'No biography configured in CMS yet.'}
            </p>
            <div className="flex flex-wrap gap-1.5 text-[10px] pt-0.5">
              {ownerLocation && (
                <span className="px-2 py-0.5 rounded bg-purple-500/20 text-purple-300 border border-purple-500/30">
                  📍 {ownerLocation}
                </span>
              )}
              <span
                className={`px-2 py-0.5 rounded border ${
                  isAvailable
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                    : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                }`}
              >
                {isAvailable ? '🟢 Available Globally Remote' : '🟡 Active Client Sprint'}
              </span>
            </div>
          </div>
        );
        break;
      }

      case 'skills': {
        const topSkills = skills.slice(0, 8);
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs">
            <div className="flex items-center gap-1.5 text-cyan-400 font-bold border-b border-cyan-500/20 pb-1">
              <Code2 className="w-3.5 h-3.5" />
              <span>Core Technical Stack</span>
            </div>
            <div className="space-y-1.5">
              {topSkills.map((s) => (
                <div key={s.id} className="flex items-center justify-between text-gray-300 gap-2">
                  <span className="text-gray-200 font-medium w-28 sm:w-36 truncate text-[11px]">
                    {s.name}
                  </span>
                  <div className="flex-1 max-w-[130px] sm:max-w-[200px] mx-1 h-1.5 bg-gray-800 rounded-full overflow-hidden border border-gray-700">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-500 via-blue-500 to-indigo-500 rounded-full transition-all duration-500"
                      style={{ width: `${s.percentage || 85}%` }}
                    />
                  </div>
                  <span className="text-cyan-400 font-mono text-[10px] font-bold w-8 text-right">
                    {s.percentage || 85}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
        break;
      }

      case 'projects': {
        const topProjects = projects.slice(0, 4);
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs">
            <div className="flex items-center gap-1.5 text-purple-400 font-bold border-b border-purple-500/20 pb-1">
              <Briefcase className="w-3.5 h-3.5" />
              <span>Featured Engineering Projects</span>
            </div>
            <div className="space-y-1.5">
              {topProjects.map((p, idx) => (
                <div
                  key={p.id}
                  className="p-2 rounded-xl bg-gray-900/70 border border-gray-800 hover:border-cyan-500/40 transition-all space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-cyan-300 font-bold text-xs truncate">
                      {idx + 1}. {p.title}
                    </span>
                    <span className="text-[10px] text-purple-300 px-1.5 py-0.5 rounded bg-purple-500/20 border border-purple-500/30 shrink-0">
                      {p.category || 'Production'}
                    </span>
                  </div>
                  <p className="text-gray-400 text-[10px] sm:text-[11px] line-clamp-2">
                    {p.short_description}
                  </p>
                  <p className="text-emerald-400 text-[10px] font-mono">
                    Tech: {p.technologies?.slice(0, 4).join(', ')}
                  </p>
                </div>
              ))}
            </div>
          </div>
        );
        break;
      }

      case 'services': {
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs">
            <div className="text-emerald-400 font-bold border-b border-emerald-500/20 pb-1">
              Active Services ({services.length})
            </div>
            {services.length === 0 ? (
              <p className="text-gray-400 text-[11px]">No active services published in CMS.</p>
            ) : (
              <div className="space-y-1.5">
                {services.map((srv) => (
                  <div key={srv.id} className="p-2 rounded-xl bg-gray-900/70 border border-gray-800 space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-cyan-300 font-bold truncate">{srv.title}</span>
                      <span className="text-emerald-400 font-bold shrink-0">{srv.starting_price || 'Custom Quote'}</span>
                    </div>
                    <p className="text-gray-400 text-[10px] line-clamp-2">{srv.description}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
        break;
      }

      case 'experience': {
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs">
            <div className="text-blue-400 font-bold border-b border-blue-500/20 pb-1">
              Career & Education Timeline ({experiences.length})
            </div>
            {experiences.length === 0 ? (
              <p className="text-gray-400 text-[11px]">No experience milestones configured in CMS.</p>
            ) : (
              <div className="space-y-1.5">
                {experiences.map((exp) => (
                  <div key={exp.id} className="p-2 rounded-xl bg-gray-900/70 border border-gray-800">
                    <div className="text-cyan-300 font-bold">{exp.title} — {exp.company_or_school}</div>
                    <div className="text-[10px] text-purple-300">{exp.period} · {exp.type}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
        break;
      }

      case 'certificates': {
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] sm:text-xs">
            <div className="text-amber-400 font-bold border-b border-amber-500/20 pb-1">
              Verified Credentials ({certificates.length})
            </div>
            {certificates.length === 0 ? (
              <p className="text-gray-400 text-[11px]">No certificates published yet.</p>
            ) : (
              <div className="space-y-1.5">
                {certificates.map((cert) => (
                  <div key={cert.id} className="p-2 rounded-xl bg-gray-900/70 border border-gray-800 flex items-center justify-between gap-2">
                    <span className="text-gray-200 font-semibold truncate">{cert.title} ({cert.issuer})</span>
                    <span className="text-amber-400 text-[10px] shrink-0">{cert.year}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
        break;
      }

      case 'status': {
        const now = new Date();
        const utcTime = now.toLocaleTimeString('en-US', {
          timeZone: 'UTC',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        });

        addOutput(
          'output',
          <div className="space-y-1.5 font-mono text-[11px] sm:text-xs text-gray-300 bg-gray-900/60 p-2.5 rounded-xl border border-cyan-500/20">
            <div className="flex items-center gap-1.5 text-cyan-400 font-bold">
              <Activity className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
              <span>Live System Telemetry</span>
            </div>
            <div className="space-y-1 text-[11px] text-gray-300">
              <p>• Server Sync State: <span className="text-cyan-400 font-bold uppercase">{dataSource}</span></p>
              <p>• Timezone ({siteSettings?.timezone || 'UTC'}): <span className="text-white font-bold">{utcTime} UTC</span></p>
              <p>• Loaded Records: <span className="text-purple-400 font-bold">{projects.length} projects · {skills.length} skills · {services.length} services</span></p>
              <p>
                • Availability:{' '}
                <span className={`font-bold ${isAvailable ? 'text-emerald-400' : 'text-amber-400'}`}>
                  {isAvailable ? '🟢 Open for Inquiries' : '🟡 Active Client Engagement'}
                </span>
              </p>
            </div>
          </div>
        );
        break;
      }

      case 'contact': {
        playSuccess();
        addOutput(
          'output',
          <div className="space-y-1.5 font-mono text-[11px] sm:text-xs text-gray-300 bg-gray-900/60 p-2.5 rounded-xl border border-emerald-500/20">
            <div className="flex items-center gap-1.5 text-emerald-400 font-bold">
              <Globe className="w-3.5 h-3.5 text-emerald-400" />
              <span>Direct Communication Channels</span>
            </div>
            <div className="space-y-1 text-[11px]">
              {ownerEmail && (
                <p className="text-cyan-300">
                  • Email: <a href={`mailto:${ownerEmail}`} className="underline hover:text-white transition-colors">{ownerEmail}</a>
                </p>
              )}
              {whatsappUrl && (
                <p className="text-emerald-400">
                  • WhatsApp: <a href={whatsappUrl} target="_blank" rel="noreferrer" className="underline hover:text-white transition-colors">{ownerPhone || whatsappUrl}</a>
                </p>
              )}
              {linkedinUrl && (
                <p className="text-purple-400">
                  • LinkedIn: <a href={linkedinUrl} target="_blank" rel="noreferrer" className="underline hover:text-white transition-colors">{linkedinUrl.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>
                </p>
              )}
              {!ownerEmail && !whatsappUrl && !linkedinUrl && (
                <p className="text-gray-400">Use the Contact form on the page to submit a message directly.</p>
              )}
            </div>
          </div>
        );
        break;
      }

      case 'matrix': {
        playSuccess();
        addOutput(
          'output',
          <div className="font-mono text-emerald-400 text-[10px] leading-relaxed bg-emerald-950/30 p-2.5 rounded-xl border border-emerald-500/30 space-y-1">
            <p className="text-emerald-300 font-bold">⚡ INITIATING MATRIX QUANTUM STREAM...</p>
            <p className="opacity-90">01001000 01100101 01101100 01101100 01101111 00100000 01010111 01101111 01110010 01101100 01100100</p>
            <p className="opacity-75">µ§Δ ≈ ∞ √π Σ λ ψ Ω 0x7F4A 0x9B1C [QUANTUM_RESOLVE_TRUE]</p>
            <p className="opacity-90">AI_CORE_NEURAL_LINK: STABLE // ALL NODES SYNCHRONIZED</p>
          </div>
        );
        break;
      }

      case 'socials': {
        addOutput(
          'output',
          <div className="space-y-1.5 font-mono text-[11px] sm:text-xs text-gray-300">
            <p className="text-cyan-400 font-bold">🔗 Social & Code Repositories:</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
              {githubUrl && (
                <a
                  href={githubUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-xl bg-gray-900/80 border border-gray-800 hover:border-cyan-500/40 text-cyan-300 flex items-center justify-between group"
                >
                  <span className="truncate">GitHub // {githubUrl.split('/').filter(Boolean).pop() || 'profile'}</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                </a>
              )}
              {linkedinUrl && (
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="p-2 rounded-xl bg-gray-900/80 border border-gray-800 hover:border-cyan-500/40 text-cyan-300 flex items-center justify-between group"
                >
                  <span className="truncate">LinkedIn // {ownerName}</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-60 group-hover:opacity-100 shrink-0" />
                </a>
              )}
            </div>
          </div>
        );
        break;
      }

      case 'resume':
      case 'cv': {
        playSuccess();
        addOutput(
          'output',
          <div className="space-y-1.5 font-mono text-xs text-gray-300 bg-gray-900/60 p-2.5 rounded-xl border border-cyan-500/30">
            <div className="flex items-center gap-1.5 text-cyan-300 font-bold">
              <FileText className="w-3.5 h-3.5 text-cyan-400" />
              <span>Curriculum Vitae / Resume</span>
            </div>
            <p className="text-gray-300 text-[11px]">
              {ownerName} — {profile?.titles?.[0] || 'Engineering Profile'}{profile?.years_experience ? ` (${profile.years_experience} Years Experience)` : ''}.
            </p>
            {ownerResumeUrl ? (
              <a
                href={ownerResumeUrl}
                target="_blank"
                rel="noreferrer"
                onClick={() => void analyticsAPI.track('cv_download', { source: 'cyber_terminal' })}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/30 text-[11px] font-bold transition-colors"
              >
                <ExternalLink className="w-3 h-3" />
                <span>Open Resume / CV PDF</span>
              </a>
            ) : (
              <p className="text-yellow-400 text-[10px]">
                Tap the Contact section in navigation to request an official PDF copy.
              </p>
            )}
          </div>
        );
        break;
      }

      case 'game': {
        playBeep(1200);
        const secret = Math.floor(Math.random() * 50) + 1;
        setGameState({ active: true, target: secret, attempts: 0, score: 0 });
        addOutput(
          'system',
          <div className="space-y-1.5 font-mono text-xs text-yellow-300 bg-yellow-500/10 p-2.5 rounded-xl border border-yellow-500/30">
            <div className="font-bold flex items-center gap-1.5 text-yellow-400">
              <Flame className="w-3.5 h-3.5 text-orange-400" />
              <span>CYBER PUZZLE: Guess the secret code (1 to 50)!</span>
            </div>
            <p className="text-gray-300 text-[11px]">
              Type your number in the terminal prompt below and press Enter.
            </p>
          </div>
        );
        break;
      }

      case 'theme': {
        toggleTheme();
        playClick();
        addOutput('success', <p className="font-mono text-xs text-emerald-400">✨ Interface theme toggled successfully!</p>);
        break;
      }

      case 'clear': {
        playWhoosh();
        setOutputs([]);
        break;
      }

      case 'exit': {
        handleSafeClose();
        break;
      }

      case 'sudo': {
        playTerminalError();
        addOutput(
          'error',
          <div className="font-mono text-xs text-red-400 bg-red-500/10 p-2.5 rounded-xl border border-red-500/30">
            <p className="font-bold">⚠️ Permission Denied</p>
            <p className="text-gray-300 text-[11px]">Guest user is not in the sudoers file. Incident logged and reported to Muhammad Ahmad. 😄</p>
          </div>
        );
        break;
      }

      case 'whoami': {
        addOutput('output', <p className="font-mono text-xs text-cyan-300">guest@quantum-node (Cyber Explorer)</p>);
        break;
      }

      default: {
        playTerminalError();
        addOutput(
          'error',
          <div className="font-mono text-xs text-red-400 space-y-1 bg-red-500/10 p-2.5 rounded-xl border border-red-500/20">
            <p>Command not recognized: '{trimmed}'</p>
            <p className="text-gray-400 text-[10px]">
              Type <span className="text-yellow-400 font-bold">help</span> to view available system commands.
            </p>
          </div>
        );
      }
    }

    setInputVal('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Subtle typing sound throttled
    const now = Date.now();
    if (now - lastKeySoundTime.current > 70 && e.key.length === 1) {
      playKeypress();
      lastKeySoundTime.current = now;
    }

    if (e.key === 'Enter') {
      handleCommandSubmit(inputVal);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length > 0) {
        const nextIdx =
          historyIndex === -1 ? history.length - 1 : Math.max(0, historyIndex - 1);
        setHistoryIndex(nextIdx);
        setInputVal(history[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIndex !== -1) {
        const nextIdx = historyIndex + 1;
        if (nextIdx < history.length) {
          setHistoryIndex(nextIdx);
          setInputVal(history[nextIdx]);
        } else {
          setHistoryIndex(-1);
          setInputVal('');
        }
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const commands = [
        'help',
        'skills',
        'projects',
        'services',
        'experience',
        'certificates',
        'bio',
        'status',
        'contact',
        'matrix',
        'socials',
        'resume',
        'game',
        'clear',
        'theme',
        'exit',
      ];
      const match = commands.find((c) => c.startsWith(inputVal.toLowerCase().trim()));
      if (match) {
        setInputVal(match);
      }
    }
  };

  const quickPills = [
    'help',
    'skills',
    'projects',
    'services',
    'experience',
    'bio',
    'status',
    'contact',
    'clear',
  ];

  if (!isOpen && !isExiting) return null;
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {!isExiting && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 md:p-6 select-none pointer-events-auto">
          {/* Backdrop with High-Tech Blur - Strictly covers everything */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={handleSafeClose}
            className="fixed inset-0 bg-black/85 backdrop-blur-md"
          />

          {/* Main Terminal Window */}
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.94, y: 12, filter: 'blur(4px)' }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative z-10 w-full rounded-2xl sm:rounded-3xl bg-[#060a16]/96 dark:bg-[#040813]/98 border border-cyan-500/35 shadow-[0_0_50px_-10px_rgba(6,182,212,0.25)] backdrop-blur-2xl flex flex-col overflow-hidden transition-all duration-300 ${
              isMaximized
                ? 'fixed inset-2 sm:inset-3 md:inset-4 w-auto h-auto max-w-none max-h-none z-[100]'
                : 'max-w-[min(94vw,760px)] h-[min(540px,80dvh)] max-h-[calc(100dvh-2rem)]'
            }`}
          >
            {/* Subtle Decorative HUD Corner Accent Ticks */}
            <div className="absolute top-1.5 left-1.5 w-2.5 h-2.5 border-t-2 border-l-2 border-cyan-400/50 rounded-tl pointer-events-none" />
            <div className="absolute top-1.5 right-1.5 w-2.5 h-2.5 border-t-2 border-r-2 border-cyan-400/50 rounded-tr pointer-events-none" />
            <div className="absolute bottom-1.5 left-1.5 w-2.5 h-2.5 border-b-2 border-l-2 border-cyan-400/50 rounded-bl pointer-events-none" />
            <div className="absolute bottom-1.5 right-1.5 w-2.5 h-2.5 border-b-2 border-r-2 border-cyan-400/50 rounded-br pointer-events-none" />

            {/* Terminal Title Bar */}
            <div className="px-3 sm:px-4 py-2 sm:py-2.5 bg-gradient-to-r from-gray-950 via-gray-900/95 to-gray-950 border-b border-cyan-500/20 flex items-center justify-between shrink-0 gap-2 min-h-[38px] sm:min-h-[42px]">
              {/* Left: Window Control Icons & Title */}
              <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
                {/* Ultra-Sleek Tiny Window Control Dots (Clean 8px, No Bulky Shadows) */}
                <div className="flex items-center space-x-1.5 shrink-0 pl-0.5">
                  {/* Red: Close */}
                  <button
                    type="button"
                    onClick={handleSafeClose}
                    className="w-2 h-2 rounded-full bg-[#ff5f56] hover:bg-[#ff3b30] active:scale-75 border border-[#e0443e]/50 transition-all cursor-pointer"
                    title="Close Terminal (ESC)"
                    aria-label="Close Terminal"
                  />

                  {/* Yellow: Maximize / Minimize */}
                  <button
                    type="button"
                    onClick={() => {
                      playClick();
                      setIsMaximized(!isMaximized);
                    }}
                    className="w-2 h-2 rounded-full bg-[#ffbd2e] hover:bg-[#ff9500] active:scale-75 border border-[#dea123]/50 transition-all cursor-pointer"
                    title="Toggle Fullscreen"
                    aria-label="Toggle Fullscreen"
                  />

                  {/* Green: Clear Buffer */}
                  <button
                    type="button"
                    onClick={() => {
                      playWhoosh();
                      setOutputs([]);
                    }}
                    className="w-2 h-2 rounded-full bg-[#27c93f] hover:bg-[#34c759] active:scale-75 border border-[#1aab29]/50 transition-all cursor-pointer"
                    title="Clear Console Output"
                    aria-label="Clear Console Output"
                  />
                </div>

                <div className="h-2.5 w-px bg-cyan-500/25 hidden xs:block shrink-0" />

                {/* Title & Badge */}
                <div className="flex items-center gap-1.5 min-w-0">
                  <TerminalIcon className="w-3 h-3 text-cyan-400 shrink-0" />
                  <span className="font-mono text-[11px] sm:text-xs font-semibold text-cyan-300 truncate">
                    ahmad@quantum-node:~$
                  </span>
                </div>

                {/* Telemetry live status tag */}
                <div className="hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[9px] font-mono text-emerald-400 shrink-0">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  <span>ONLINE // 14ms</span>
                </div>
              </div>

              {/* Right: Audio Toggle, Maximize & Close Button */}
              <div className="flex items-center gap-1 shrink-0">
                {/* Sound Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    toggleMute();
                    playClick();
                  }}
                  className="w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-md bg-white/5 hover:bg-white/10 active:scale-90 border border-white/10 text-gray-300 hover:text-cyan-300 flex items-center justify-center transition-all cursor-pointer"
                  title={isMuted ? 'Unmute Terminal Audio' : 'Mute Terminal Audio'}
                  aria-label="Toggle Sound"
                >
                  {isMuted ? (
                    <VolumeX className="w-3 h-3 text-gray-400" />
                  ) : (
                    <Volume2 className="w-3 h-3 text-cyan-400" />
                  )}
                </button>

                {/* Maximize Toggle */}
                <button
                  type="button"
                  onClick={() => {
                    playClick();
                    setIsMaximized(!isMaximized);
                  }}
                  className="w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-md bg-white/5 hover:bg-white/10 active:scale-90 border border-white/10 text-gray-300 hover:text-white hidden xs:flex items-center justify-center transition-all cursor-pointer"
                  title={isMaximized ? 'Restore Viewport' : 'Maximize Window'}
                  aria-label="Maximize Window"
                >
                  {isMaximized ? (
                    <Minimize2 className="w-3 h-3" />
                  ) : (
                    <Maximize2 className="w-3 h-3" />
                  )}
                </button>

                {/* Close Button (X) - Perfectly aligned, sleek and compact */}
                <button
                  type="button"
                  onClick={handleSafeClose}
                  className="w-6 h-6 sm:w-6.5 sm:h-6.5 rounded-md bg-white/5 hover:bg-red-500/20 active:bg-red-500/30 active:scale-90 border border-white/10 hover:border-red-500/40 text-gray-300 hover:text-red-400 flex items-center justify-center transition-all cursor-pointer shrink-0 shadow-sm"
                  title="Close Terminal (ESC)"
                  aria-label="Close Terminal"
                >
                  <X className="w-3 h-3 sm:w-3.5 sm:h-3.5" />
                </button>
              </div>
            </div>

            {/* Quick Suggestion Pills Bar */}
            <div className="px-2.5 sm:px-3 py-1.5 bg-gray-950/70 border-b border-cyan-500/15 flex items-center gap-1.5 overflow-x-auto custom-scrollbar shrink-0 select-none">
              <span className="text-[9px] font-mono text-cyan-400/80 uppercase tracking-wider shrink-0 pl-1">
                Quick:
              </span>
              {quickPills.map((cmd) => (
                <button
                  key={cmd}
                  type="button"
                  onClick={() => handleCommandSubmit(cmd)}
                  className="px-2 py-0.5 rounded-md bg-gray-800/80 hover:bg-cyan-500/20 active:scale-95 border border-gray-700/80 hover:border-cyan-500/50 text-cyan-300 text-[10px] sm:text-[11px] font-mono transition-all shrink-0 cursor-pointer shadow-sm"
                >
                  {cmd}
                </button>
              ))}
            </div>

            {/* Terminal Output Logs Body */}
            <div
              ref={terminalBodyRef}
              className="flex-1 p-3 sm:p-4 overflow-y-auto space-y-2.5 font-mono custom-scrollbar overscroll-contain"
            >
              {outputs.map((out) => (
                <div key={out.id} className="leading-relaxed animate-in fade-in duration-150">
                  {out.content}
                </div>
              ))}
            </div>

            {/* Command Prompt Input Bar */}
            <div className="p-2 sm:p-2.5 bg-gradient-to-r from-gray-950 via-gray-900/95 to-gray-950 border-t border-cyan-500/20 flex items-center space-x-2 shrink-0">
              <span className="text-emerald-400 font-mono font-bold text-xs sm:text-sm pl-1 shrink-0 select-none">
                ➜
              </span>
              <input
                ref={inputRef}
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Type command ('help', 'skills', 'game')..."
                className="flex-1 bg-transparent text-white font-mono text-xs sm:text-sm focus:outline-none placeholder:text-gray-500 min-w-0"
                spellCheck={false}
                autoComplete="off"
                aria-label="Terminal Command Input"
              />
              {inputVal && (
                <button
                  type="button"
                  onClick={() => setInputVal('')}
                  className="p-1 rounded text-gray-400 hover:text-white transition-colors shrink-0"
                  title="Clear input"
                  aria-label="Clear input"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCommandSubmit(inputVal)}
                className="p-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 active:scale-95 text-gray-950 font-bold transition-all shadow-sm shadow-cyan-500/30 shrink-0 cursor-pointer"
                title="Execute Command"
                aria-label="Execute Command"
              >
                <Send className="w-3 h-3" />
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default CyberTerminal;
