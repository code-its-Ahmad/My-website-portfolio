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
  Search,
  History,
  Calendar,
  Gauge,
  Quote,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useSound } from '../../context/SoundContext';
import { useTheme } from '../../context/ThemeContext';
import { usePublicPortfolio } from '../../context/PortfolioContext';
import { useDeviceCapabilities } from '../../context/DeviceCapabilitiesContext';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../../lib/scrollLock';
import { scrollToSection } from '../../lib/scrollTo';
import { cn } from '../../lib/utils';
import { analyticsAPI } from '../../api/services';

interface CyberTerminalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface CommandOutput {
  id: string;
  type: 'input' | 'output' | 'error' | 'success' | 'system';
  content: React.ReactNode;
  createdAt: number;
}

type CommandCategory = 'core' | 'portfolio' | 'system' | 'fun';

interface CommandSpec {
  name: string;
  description: string;
  category: CommandCategory;
  usage?: string;
  aliases?: string[];
}

/**
 * Single source of truth for help, Tab completion, quick pills and
 * "did you mean" suggestions. The switch below implements the behaviour.
 */
const COMMANDS: CommandSpec[] = [
  { name: 'help', description: 'Show the command directory', category: 'core', usage: 'help [command]' },
  { name: 'bio', description: 'Profile, role and availability', category: 'portfolio', aliases: ['about'] },
  { name: 'skills', description: 'Live tech stack & proficiencies', category: 'portfolio', aliases: ['stack'] },
  { name: 'projects', description: 'Published case studies', category: 'portfolio' },
  { name: 'services', description: 'Service offerings & rates', category: 'portfolio', aliases: ['pricing', 'rates'] },
  { name: 'experience', description: 'Career & education timeline', category: 'portfolio', aliases: ['exp'] },
  { name: 'certificates', description: 'Verified credentials', category: 'portfolio', aliases: ['certs'] },
  { name: 'testimonials', description: 'Client reviews', category: 'portfolio', aliases: ['reviews'] },
  { name: 'status', description: 'Backend & data telemetry', category: 'system' },
  { name: 'contact', description: 'Direct contact channels', category: 'portfolio' },
  { name: 'hire', description: 'Start a project inquiry', category: 'core', aliases: ['quote', 'inquiry'] },
  { name: 'socials', description: 'GitHub, LinkedIn & social links', category: 'portfolio', aliases: ['social'] },
  { name: 'resume', description: 'CV details and download', category: 'portfolio', aliases: ['cv'] },
  { name: 'search', description: 'Search projects, skills, services, certificates', category: 'core', usage: 'search <term>' },
  { name: 'open', description: 'Jump to a portfolio section', category: 'core', usage: 'open <section>' },
  { name: 'stats', description: 'Portfolio record counts', category: 'system' },
  { name: 'history', description: 'Recent commands from this browser', category: 'system' },
  { name: 'date', description: 'Current date and local time', category: 'system', aliases: ['time'] },
  { name: 'neofetch', description: 'System summary card', category: 'fun' },
  { name: 'game', description: 'Code decryption mini-game', category: 'fun' },
  { name: 'matrix', description: 'Quantum stream animation', category: 'fun' },
  { name: 'theme', description: 'Toggle dark / light mode', category: 'system' },
  { name: 'whoami', description: 'Current terminal identity', category: 'system' },
  { name: 'echo', description: 'Print text back', category: 'core', usage: 'echo <text>' },
  { name: 'sudo', description: 'Try it 😄', category: 'fun' },
  { name: 'clear', description: 'Clear the terminal buffer', category: 'core', aliases: ['cls'] },
  { name: 'exit', description: 'Close the terminal', category: 'core', aliases: ['quit', 'close'] },
];

const COMMAND_LOOKUP = new Map<string, CommandSpec>();
COMMANDS.forEach((command) => {
  COMMAND_LOOKUP.set(command.name, command);
  (command.aliases ?? []).forEach((alias) => COMMAND_LOOKUP.set(alias, command));
});

const CATEGORY_LABELS: Record<CommandCategory, string> = {
  core: 'Core',
  portfolio: 'Portfolio',
  system: 'System',
  fun: 'Fun',
};

const OPENABLE_SECTIONS: Record<string, string> = {
  home: 'Home',
  about: 'About',
  projects: 'Projects',
  skills: 'Skills',
  experience: 'Experience',
  services: 'Services',
  certificates: 'Certificates',
  testimonials: 'Testimonials',
  contact: 'Contact',
};

const HISTORY_STORAGE_KEY = 'cyber-terminal-history-v1';
const HISTORY_LIMIT = 100;

const readStoredHistory = (): string[] => {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === 'string').slice(-HISTORY_LIMIT)
      : [];
  } catch {
    return [];
  }
};

const writeStoredHistory = (entries: string[]): void => {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(entries.slice(-HISTORY_LIMIT)),
    );
  } catch {
    // History persistence is optional.
  }
};

/** Classic edit distance, used only for "did you mean" suggestions. */
const levenshtein = (a: string, b: string): number => {
  const rows = a.length + 1;
  const cols = b.length + 1;
  const matrix = Array.from({ length: rows }, (_, row) =>
    Array.from({ length: cols }, (_, col) => (row === 0 ? col : col === 0 ? row : 0)),
  );
  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = a[row - 1] === b[col - 1] ? 0 : 1;
      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + cost,
      );
    }
  }
  return matrix[a.length][b.length];
};

const closestCommand = (input: string): string | null => {
  const value = input.toLowerCase().trim();
  if (!value) return null;
  const names = Array.from(new Set(COMMANDS.map((command) => command.name)));
  const prefix = names.find((name) => name.startsWith(value));
  if (prefix) return prefix;

  let best: { name: string; distance: number } | null = null;
  for (const name of names) {
    const distance = levenshtein(value, name);
    if (!best || distance < best.distance) best = { name, distance };
  }
  return best && best.distance <= Math.max(2, Math.floor(value.length / 2)) ? best.name : null;
};

/* =========================================================================
   NUMBER-GUESS GAME STATE
   ========================================================================= */

interface GameState {
  active: boolean;
  target: number;
  attempts: number;
  maxAttempts: number;
  /** Remaining possible range, narrowed by every hint. */
  min: number;
  max: number;
  guessed: number[];
}

const INITIAL_GAME_STATE: GameState = {
  active: false,
  target: 0,
  attempts: 0,
  maxAttempts: 7,
  min: 1,
  max: 50,
  guessed: [],
};

const BEST_SCORE_KEY = 'cyber-terminal-best-score';

const readBestScore = (): number => {
  if (typeof window === 'undefined') return 0;
  try {
    const value = Number(window.localStorage.getItem(BEST_SCORE_KEY));
    return Number.isFinite(value) ? value : 0;
  } catch {
    return 0;
  }
};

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

  const { theme, toggleTheme } = useTheme();
  const {
    profile,
    skills,
    projects,
    services,
    experiences,
    certificates,
    testimonials,
    siteSettings,
    dataSource,
    isConfigured,
  } = usePublicPortfolio();

  const { tier, reducedMotion } = useDeviceCapabilities();
  const flatMotion = reducedMotion || tier === 'low';

  const ownerName = profile?.name?.trim() || 'Portfolio Owner';
  const ownerFirst = ownerName.split(/\s+/)[0] || 'Owner';
  const ownerEmail = profile?.email?.trim() || '';
  const ownerPhone = profile?.phone?.trim() || '';
  // Keep the number private in the terminal too; only the chat link is shown.
  const whatsappUrl =
    profile?.whatsapp?.trim() ||
    (ownerPhone ? `https://wa.me/${ownerPhone.replace(/[^0-9]/g, '')}` : '');
  const linkedinUrl = profile?.linkedin?.trim() || '';
  const githubUrl = profile?.github?.trim() || '';
  const ownerLocation = profile?.location?.trim() || '';
  const ownerRole = profile?.titles?.join(' | ') || 'Software Engineering Portfolio';
  const ownerResumeUrl = profile?.resume_url?.trim() || '';
  const isAvailable = profile?.available_for_hire ?? true;

  const [inputVal, setInputVal] = useState('');
  const [history, setHistory] = useState<string[]>(readStoredHistory);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);
  const [isMaximized, setIsMaximized] = useState(false);
  const [isExiting, setIsExiting] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [gameState, setGameState] = useState<GameState>(INITIAL_GAME_STATE);
  const gameStateRef = useRef<GameState>(INITIAL_GAME_STATE);
  const [bestScore, setBestScore] = useState(readBestScore);

  const [outputs, setOutputs] = useState<CommandOutput[]>([
    {
      id: 'welcome-init',
      type: 'system',
      createdAt: Date.now(),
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

  // Command history survives closing the terminal and page reloads.
  useEffect(() => {
    writeStoredHistory(history);
  }, [history]);

  // The game reads from a ref so two rapid guesses can never see stale state.
  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  // Play sound on mount/unmount and lock background page scrolling
  useEffect(() => {
    if (!isOpen) return;
    setIsExiting(false);
    playTerminalOpen();
    vibrate(10);
    lockScroll('cyber-terminal');

    const timer = window.setTimeout(() => inputRef.current?.focus(), 150);

    return () => {
      unlockScroll('cyber-terminal');
      window.clearTimeout(timer);
      if (closeTimeoutRef.current) {
        window.clearTimeout(closeTimeoutRef.current);
      }
    };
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

  // Modal keyboard containment + Escape, shared with the rest of the overlays.
  const terminalRef = useFocusTrap<HTMLDivElement>(isOpen && !isExiting, {
    onEscape: handleSafeClose,
    initialFocus: '[data-terminal-input]',
  });

  // Redundant Escape path for when focus sits outside the trapped container
  // (for example on a quick pill). The trap stops propagation, so this never
  // double-fires when both are active.
  useEffect(() => {
    if (!isOpen || isExiting) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      handleSafeClose();
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [isOpen, isExiting, handleSafeClose]);

  // Auto-scroll to bottom on new output
  useEffect(() => {
    if (terminalBodyRef.current) {
      terminalBodyRef.current.scrollTop = terminalBodyRef.current.scrollHeight;
    }
  }, [outputs]);

  /*
   * Keep the terminal above the soft keyboard. On Infinix / Android the
   * visual viewport shrinks while the layout viewport does not, so a fixed
   * `80dvh` panel would put the prompt behind the keyboard.
   */
  useEffect(() => {
    if (!isOpen || typeof window === 'undefined' || !window.visualViewport) return;
    const root = document.documentElement;
    let frame = 0;

    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        root.style.setProperty('--terminal-vh', `${window.visualViewport!.height}px`);
      });
    };

    update();
    window.visualViewport.addEventListener('resize', update);
    window.visualViewport.addEventListener('scroll', update);
    return () => {
      cancelAnimationFrame(frame);
      window.visualViewport?.removeEventListener('resize', update);
      window.visualViewport?.removeEventListener('scroll', update);
      root.style.removeProperty('--terminal-vh');
    };
  }, [isOpen]);

  const addOutput = (
    type: 'input' | 'output' | 'error' | 'success' | 'system',
    content: React.ReactNode
  ) => {
    setOutputs((prev) => [
      ...prev,
      {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        type,
        content,
        createdAt: Date.now(),
      },
    ]);
  };

  const handleGameGuess = (guess: number) => {
    const current = gameStateRef.current;
    if (!current.active) return;

    if (!Number.isInteger(guess) || guess < 1 || guess > 50) {
      playTerminalError();
      addOutput(
        'error',
        <p className="font-mono text-xs text-red-400">
          Enter a whole number between 1 and 50.
        </p>,
      );
      return;
    }

    if (current.guessed.includes(guess)) {
      playBeep(600);
      addOutput(
        'system',
        <p className="font-mono text-xs text-yellow-300">
          {guess} was already tried. Pick a different code.
        </p>,
      );
      return;
    }

    const attempts = current.attempts + 1;
    const guessed = [...current.guessed, guess];

    if (guess === current.target) {
      const score = Math.max(10, 100 - (attempts - 1) * 10);
      const isBest = score > bestScore;
      if (isBest) {
        setBestScore(score);
        try {
          window.localStorage.setItem(BEST_SCORE_KEY, String(score));
        } catch {
          // Best score is a nice-to-have.
        }
      }

      playSuccess();
      vibrate([20, 30, 20]);
      addOutput(
        'success',
        <div className="space-y-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 font-mono text-xs text-emerald-400">
          <div className="flex items-center gap-1.5 font-bold">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>ACCESS GRANTED // DECRYPTION COMPLETE!</span>
          </div>
          <p className="text-[11px] text-gray-300">
            Cracked in{' '}
            <span className="font-bold text-emerald-300">
              {attempts} attempt{attempts === 1 ? '' : 's'}
            </span>{' '}
            · score <span className="font-bold text-emerald-300">{score}</span>
            {isBest ? ' · new best!' : ` · best ${bestScore}`}
          </p>
          <p className="text-[10px] text-gray-400">
            Type <span className="font-semibold text-yellow-400">game</span> to start a new
            round.
          </p>
        </div>,
      );

      const next = { ...INITIAL_GAME_STATE };
      gameStateRef.current = next;
      setGameState(next);
      return;
    }

    if (attempts >= current.maxAttempts) {
      playTerminalError();
      addOutput(
        'error',
        <div className="space-y-1.5 rounded-xl border border-red-500/30 bg-red-500/10 p-2.5 font-mono text-xs text-red-400">
          <p className="font-bold">🔒 ACCESS LOCKED // OUT OF ATTEMPTS</p>
          <p className="text-[11px] text-gray-300">
            The secret code was{' '}
            <span className="font-bold text-white">{current.target}</span>.
          </p>
          <p className="text-[10px] text-gray-400">
            Type <span className="font-semibold text-yellow-400">game</span> to try again.
          </p>
        </div>,
      );

      const next = { ...INITIAL_GAME_STATE };
      gameStateRef.current = next;
      setGameState(next);
      return;
    }

    const tooLow = guess < current.target;
    const min = tooLow ? Math.max(current.min, guess + 1) : current.min;
    const max = tooLow ? current.max : Math.min(current.max, guess - 1);
    const remaining = current.maxAttempts - attempts;

    if (tooLow) playBeep(700);
    else playBeep(900);

    addOutput(
      'system',
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 font-mono text-xs">
        <span className={tooLow ? 'text-yellow-400' : 'text-cyan-400'}>
          {tooLow ? '🔺 TOO LOW!' : '🔻 TOO HIGH!'}
        </span>
        <span className="text-gray-400">
          Range narrowed to{' '}
          <span className="font-bold text-white">
            {min}–{max}
          </span>{' '}
          · {remaining} attempt{remaining === 1 ? '' : 's'} left
        </span>
      </div>,
    );

    const next: GameState = { ...current, attempts, guessed, min, max };
    gameStateRef.current = next;
    setGameState(next);
  };

  const handleCommandSubmit = (cmdStr: string) => {
    const trimmed = cmdStr.trim();
    if (!trimmed) return;

    vibrate(6);
    playTerminalCommand();

    // Add command to history (bounded, persisted)
    setHistory((prev) => [...prev, trimmed].slice(-HISTORY_LIMIT));
    setHistoryIndex(-1);

    // Echo input
    addOutput(
      'input',
      <div className="flex items-center space-x-2 text-cyan-300 font-mono text-xs">
        <span className="text-emerald-400 font-bold select-none">ahmad@quantum-node:~$</span>
        <span className="text-white font-medium">{trimmed}</span>
      </div>
    );

    const parts = trimmed.split(/\s+/);
    const typedCmd = (parts[0] || '').toLowerCase();
    const args = parts.slice(1);
    // Aliases (about → bio, pricing → services, cv → resume, …) resolve here.
    const mainCmd = COMMAND_LOOKUP.get(typedCmd)?.name ?? typedCmd;

    const numericGuess = Number(trimmed);

    // Leave an active game without closing the terminal.
    if (
      gameStateRef.current.active &&
      ['cancel', 'stop', 'exit game', 'quit game'].includes(trimmed.toLowerCase())
    ) {
      const next = { ...INITIAL_GAME_STATE };
      gameStateRef.current = next;
      setGameState(next);
      addOutput(
        'system',
        <p className="font-mono text-xs text-gray-400">
          Game cancelled. Type <span className="font-bold text-yellow-400">game</span> to play
          again.
        </p>,
      );
      setInputVal('');
      return;
    }

    // Number game handling. Anything starting with a digit goes to the
    // validator so "10abc", "5.5" and "99" produce a helpful error instead of
    // being silently parsed as 10, 5 or 99.
    if (gameStateRef.current.active && /^[+-]?\d/.test(trimmed)) {
      handleGameGuess(numericGuess);
      setInputVal('');
      return;
    }

    switch (mainCmd) {
      case 'help': {
        const requested = args[0]?.toLowerCase();
        if (requested) {
          const spec = COMMAND_LOOKUP.get(requested);
          addOutput(
            'output',
            spec ? (
              <div className="space-y-1.5 rounded-xl border border-cyan-500/20 bg-gray-900/60 p-2.5 font-mono text-[11px] text-gray-300 sm:text-xs">
                <div className="flex flex-wrap items-center gap-1.5 font-bold text-cyan-300">
                  <Sparkles className="h-3 w-3" />
                  <span>{spec.name}</span>
                  {spec.aliases?.length ? (
                    <span className="text-[10px] font-normal text-gray-500">
                      aliases: {spec.aliases.join(', ')}
                    </span>
                  ) : null}
                </div>
                <p>{spec.description}</p>
                <p className="text-[10px] text-gray-500">
                  usage: <span className="text-yellow-400">{spec.usage || spec.name}</span>
                </p>
              </div>
            ) : (
              <p className="font-mono text-xs text-red-400">
                Unknown command “{requested}”. Type help for the directory.
              </p>
            ),
          );
          break;
        }

        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] text-gray-300 sm:text-xs">
            <div className="flex items-center gap-1.5 border-b border-yellow-400/20 pb-1 font-bold text-yellow-400">
              <Sparkles className="h-3 w-3" />
              <span>Available System Commands</span>
              <span className="ml-auto text-[9px] font-normal text-gray-500">
                {COMMANDS.length} commands
              </span>
            </div>
            {(Object.keys(CATEGORY_LABELS) as CommandCategory[]).map((category) => {
              const categoryCommands = COMMANDS.filter(
                (command) => command.category === category,
              );
              if (!categoryCommands.length) return null;
              return (
                <div key={category} className="space-y-0.5">
                  <div className="text-[9px] font-black uppercase tracking-wider text-gray-500">
                    {CATEGORY_LABELS[category]}
                  </div>
                  <div className="grid grid-cols-1 gap-x-4 gap-y-0.5 sm:grid-cols-2">
                    {categoryCommands.map((command) => (
                      <div key={command.name} className="truncate">
                        <span className="font-bold text-cyan-400">{command.name}</span>
                        <span className="text-gray-500"> — {command.description}</span>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>,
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

      case 'testimonials': {
        addOutput(
          'output',
          <div className="space-y-2 font-mono text-[11px] text-gray-300 sm:text-xs">
            <div className="flex items-center gap-1.5 border-b border-pink-500/20 pb-1 font-bold text-pink-400">
              <Quote className="h-3.5 w-3.5" />
              <span>Client Reviews ({testimonials.length})</span>
            </div>
            {testimonials.length === 0 ? (
              <p className="text-[11px] text-gray-400">
                No approved testimonials published yet.
              </p>
            ) : (
              <div className="space-y-1.5">
                {testimonials.slice(0, 4).map((testimonial) => (
                  <div
                    key={testimonial.id}
                    className="space-y-0.5 rounded-xl border border-gray-800 bg-gray-900/70 p-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-bold text-cyan-300">
                        {testimonial.name}
                      </span>
                      <span className="shrink-0 text-[10px] text-amber-400">
                        {'★'.repeat(Math.max(1, Math.min(5, testimonial.rating || 5)))}
                      </span>
                    </div>
                    <p className="line-clamp-2 text-[10px] text-gray-400">
                      {testimonial.text}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>,
        );
        break;
      }

      case 'stats': {
        const rows: Array<[string, number]> = [
          ['Projects', projects.length],
          ['Skills', skills.length],
          ['Services', services.length],
          ['Experience', experiences.length],
          ['Certificates', certificates.length],
          ['Testimonials', testimonials.length],
        ];
        addOutput(
          'output',
          <div className="space-y-1.5 rounded-xl border border-cyan-500/20 bg-gray-900/60 p-2.5 font-mono text-[11px] text-gray-300 sm:text-xs">
            <div className="flex items-center gap-1.5 font-bold text-cyan-400">
              <Gauge className="h-3.5 w-3.5" /> Portfolio Record Counts
            </div>
            <div className="grid grid-cols-2 gap-1 sm:grid-cols-3">
              {rows.map(([label, count]) => (
                <div
                  key={label}
                  className="flex items-center justify-between rounded-lg border border-gray-800 bg-gray-950/60 px-2 py-1"
                >
                  <span className="text-gray-400">{label}</span>
                  <span className="font-bold text-white">{count}</span>
                </div>
              ))}
            </div>
          </div>,
        );
        break;
      }

      case 'search': {
        const query = args.join(' ').trim().toLowerCase();
        if (!query) {
          addOutput(
            'system',
            <p className="font-mono text-xs text-yellow-400">
              Usage: search &lt;term&gt; — e.g. search react
            </p>,
          );
          break;
        }

        const projectHits = projects.filter((project) =>
          [
            project.title,
            project.short_description,
            project.category,
            ...(project.technologies || []),
          ]
            .filter(Boolean)
            .some((value) => String(value).toLowerCase().includes(query)),
        );
        const skillHits = skills.filter(
          (skill) =>
            skill.name.toLowerCase().includes(query) ||
            skill.category.toLowerCase().includes(query),
        );
        const serviceHits = services.filter(
          (service) =>
            service.title.toLowerCase().includes(query) ||
            (service.description || '').toLowerCase().includes(query),
        );
        const certificateHits = certificates.filter(
          (certificate) =>
            certificate.title.toLowerCase().includes(query) ||
            certificate.issuer.toLowerCase().includes(query),
        );
        const total =
          projectHits.length + skillHits.length + serviceHits.length + certificateHits.length;

        addOutput(
          total > 0 ? 'success' : 'error',
          <div className="space-y-2 font-mono text-[11px] text-gray-300 sm:text-xs">
            <div className="flex items-center gap-1.5 border-b border-cyan-500/20 pb-1 font-bold text-cyan-300">
              <Search className="h-3.5 w-3.5" /> search “{query}” → {total} match
              {total === 1 ? '' : 'es'}
            </div>
            {projectHits.length > 0 && (
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-purple-400">
                  Projects
                </div>
                {projectHits.slice(0, 4).map((project) => (
                  <div key={project.id} className="truncate">
                    • {project.title}{' '}
                    <span className="text-gray-500">({project.category})</span>
                  </div>
                ))}
              </div>
            )}
            {skillHits.length > 0 && (
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-blue-400">
                  Skills
                </div>
                {skillHits.slice(0, 6).map((skill) => (
                  <div key={skill.id} className="truncate">
                    • {skill.name}{' '}
                    <span className="text-gray-500">({skill.percentage}%)</span>
                  </div>
                ))}
              </div>
            )}
            {serviceHits.length > 0 && (
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-emerald-400">
                  Services
                </div>
                {serviceHits.slice(0, 4).map((service) => (
                  <div key={service.id} className="truncate">
                    • {service.title}{' '}
                    <span className="text-gray-500">{service.starting_price || 'Custom'}</span>
                  </div>
                ))}
              </div>
            )}
            {certificateHits.length > 0 && (
              <div>
                <div className="text-[9px] font-black uppercase tracking-wider text-amber-400">
                  Certificates
                </div>
                {certificateHits.slice(0, 4).map((certificate) => (
                  <div key={certificate.id} className="truncate">
                    • {certificate.title}{' '}
                    <span className="text-gray-500">({certificate.issuer})</span>
                  </div>
                ))}
              </div>
            )}
            {total === 0 && (
              <p className="text-gray-400">
                Nothing matched. Try search react, search ai, search docker…
              </p>
            )}
          </div>,
        );
        break;
      }

      case 'open': {
        const target = (args[0] || '').toLowerCase();
        if (!target) {
          addOutput(
            'system',
            <p className="font-mono text-[11px] text-yellow-400">
              Usage: open &lt;section&gt; · {Object.keys(OPENABLE_SECTIONS).join(', ')}
            </p>,
          );
          break;
        }
        if (!OPENABLE_SECTIONS[target]) {
          addOutput(
            'error',
            <p className="font-mono text-xs text-red-400">
              Unknown section “{target}”. Try: {Object.keys(OPENABLE_SECTIONS).join(', ')}
            </p>,
          );
          break;
        }
        addOutput(
          'success',
          <p className="font-mono text-xs text-emerald-400">
            Opening {OPENABLE_SECTIONS[target]}…
          </p>,
        );
        handleSafeClose();
        window.setTimeout(() => scrollToSection(target, { updateHash: true }), 240);
        break;
      }

      case 'hire': {
        addOutput(
          'success',
          <p className="font-mono text-xs text-emerald-400">
            Launching the project inquiry assistant…
          </p>,
        );
        window.dispatchEvent(
          new CustomEvent('open-chatbot', {
            detail: { query: 'I want to start a project inquiry' },
          }),
        );
        handleSafeClose();
        break;
      }

      case 'history': {
        const recentHistory = history.slice(-12);
        addOutput(
          'output',
          <div className="space-y-1 font-mono text-[11px] text-gray-300 sm:text-xs">
            <div className="flex items-center gap-1.5 border-b border-gray-700 pb-1 font-bold text-gray-400">
              <History className="h-3.5 w-3.5" /> Command History ({history.length})
            </div>
            {recentHistory.length === 0 ? (
              <p className="text-gray-500">No commands yet.</p>
            ) : (
              recentHistory.map((entry, index) => (
                <div key={`${entry}-${index}`} className="flex gap-2">
                  <span className="w-6 shrink-0 text-right text-gray-600">
                    {history.length - recentHistory.length + index + 1}
                  </span>
                  <span className="truncate text-cyan-300">{entry}</span>
                </div>
              ))
            )}
          </div>,
        );
        break;
      }

      case 'date': {
        const current = new Date();
        addOutput(
          'output',
          <div className="space-y-1 rounded-xl border border-cyan-500/20 bg-gray-900/60 p-2.5 font-mono text-[11px] text-gray-300 sm:text-xs">
            <div className="flex items-center gap-1.5 font-bold text-cyan-400">
              <Calendar className="h-3.5 w-3.5" /> Current Time
            </div>
            <p>
              • Local: <span className="font-bold text-white">{current.toLocaleString()}</span>
            </p>
            <p>
              • UTC:{' '}
              <span className="text-gray-400">
                {current.toISOString().replace('T', ' ').slice(0, 19)} UTC
              </span>
            </p>
            <p>
              • CMS zone:{' '}
              <span className="text-purple-300">{siteSettings?.timezone || 'UTC'}</span>
            </p>
          </div>,
        );
        break;
      }

      case 'neofetch': {
        addOutput(
          'output',
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-cyan-500/20 bg-gray-900/60 p-2.5 font-mono text-[11px] text-gray-300 sm:grid-cols-[auto_1fr] sm:text-xs">
            <pre className="text-cyan-400 leading-tight">{`   ▄▄▄▄▄▄▄
  █ ███ █
  █ █ █ █
  ███████
  █ ███ █
  ▀▀▀▀▀▀▀`}</pre>
            <div className="space-y-0.5">
              <p>
                <span className="font-bold text-emerald-400">{ownerName}</span>@
                <span className="text-cyan-300">quantum-node</span>
              </p>
              <p>
                <span className="text-purple-400">Role</span>: {ownerRole}
              </p>
              <p>
                <span className="text-purple-400">Location</span>:{' '}
                {ownerLocation || 'Remote'}
              </p>
              <p>
                <span className="text-purple-400">Stack</span>: {skills.length} skills ·{' '}
                {projects.length} projects
              </p>
              <p>
                <span className="text-purple-400">Theme</span>: {theme} ·{' '}
                <span className="text-purple-400">Data</span>: {dataSource}
              </p>
              <p>
                <span className="text-purple-400">Status</span>:{' '}
                {isAvailable ? 'available for work' : 'booked'}
              </p>
            </div>
          </div>,
        );
        break;
      }

      case 'echo': {
        addOutput(
          'output',
          <p className="font-mono text-xs text-gray-300">{args.join(' ') || ' '}</p>,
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
                  • WhatsApp:{' '}
                  <a
                    href={whatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline transition-colors hover:text-white"
                  >
                    WhatsApp Chat
                  </a>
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
        const nextGame: GameState = {
          active: true,
          target: secret,
          attempts: 0,
          maxAttempts: 7,
          min: 1,
          max: 50,
          guessed: [],
        };
        gameStateRef.current = nextGame;
        setGameState(nextGame);
        addOutput(
          'system',
          <div className="space-y-1.5 rounded-xl border border-yellow-500/30 bg-yellow-500/10 p-2.5 font-mono text-xs text-yellow-300">
            <div className="flex items-center gap-1.5 font-bold text-yellow-400">
              <Flame className="h-3.5 w-3.5 text-orange-400" />
              <span>CYBER PUZZLE: Crack the secret code (1–50)!</span>
            </div>
            <p className="text-[11px] text-gray-300">
              You have <span className="font-bold text-white">7 attempts</span>. Type a number
              below and press Enter.
            </p>
            <p className="text-[10px] text-gray-400">
              Best score: <span className="font-bold text-emerald-300">{bestScore || '—'}</span>{' '}
              · Type <span className="font-semibold text-yellow-400">cancel</span> to stop.
            </p>
          </div>,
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
        const suggestion = closestCommand(mainCmd);
        addOutput(
          'error',
          <div className="space-y-1 rounded-xl border border-red-500/20 bg-red-500/10 p-2.5 font-mono text-xs text-red-400">
            <p>Command not recognized: '{trimmed}'</p>
            {suggestion && (
              <p className="text-[10px] text-cyan-300">
                Did you mean{' '}
                <button
                  type="button"
                  onClick={() => handleCommandSubmit(suggestion)}
                  className="font-bold underline underline-offset-2 hover:text-white"
                >
                  {suggestion}
                </button>
                ?
              </p>
            )}
            <p className="text-[10px] text-gray-400">
              Type <span className="font-bold text-yellow-400">help</span> to view available
              system commands.
            </p>
          </div>,
        );
      }
    }

    setInputVal('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    // Subtle typing sound throttled
    const now = Date.now();
    if (
      now - lastKeySoundTime.current > 70 &&
      e.key.length === 1 &&
      !e.ctrlKey &&
      !e.metaKey &&
      !e.altKey
    ) {
      playKeypress();
      lastKeySoundTime.current = now;
    }

    if (e.key === 'Escape') {
      e.preventDefault();
      handleSafeClose();
      return;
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
      const value = inputVal.toLowerCase().trim();
      const names = Array.from(new Set(COMMANDS.map((command) => command.name)));
      const matches = value ? names.filter((name) => name.startsWith(value)) : names;
      if (!matches.length) return;
      // Repeated Tab cycles through every matching command.
      const currentIndex = matches.indexOf(value);
      setInputVal(matches[(currentIndex + 1) % matches.length]);
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'l') {
      e.preventDefault();
      playWhoosh();
      setOutputs([]);
    } else if (e.ctrlKey && e.key.toLowerCase() === 'u') {
      e.preventDefault();
      setInputVal('');
    }
  };

  const quickPills = [
    'help',
    'skills',
    'projects',
    'services',
    'experience',
    'bio',
    'stats',
    'contact',
    'hire',
    'game',
    'clear',
  ];

  if (!isOpen && !isExiting) return null;
  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {!isExiting && (
        <div
          className="pointer-events-auto fixed left-0 right-0 top-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 md:p-6"
          style={{ height: 'var(--terminal-vh, 100dvh)' }}
        >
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
            ref={terminalRef}
            role="dialog"
            aria-modal="true"
            aria-label="Cyber Terminal"
            initial={{ opacity: 0, scale: 0.94, y: 16, filter: 'blur(6px)' }}
            animate={{ opacity: 1, scale: 1, y: 0, filter: 'blur(0px)' }}
            exit={{ opacity: 0, scale: 0.94, y: 12, filter: 'blur(4px)' }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            onClick={(e) => e.stopPropagation()}
            className={`relative z-10 flex w-full flex-col overflow-hidden rounded-2xl border border-cyan-500/35 bg-[#060a16]/96 shadow-[0_0_50px_-10px_rgba(6,182,212,0.25)] backdrop-blur-2xl transition-all duration-300 dark:bg-[#040813]/98 sm:rounded-3xl ${
              isMaximized
                ? 'h-full max-h-full max-w-none'
                : 'h-[min(540px,80dvh)] max-h-full max-w-[min(94vw,760px)]'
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

                {/* Real data-source tag (no invented latency numbers) */}
                <div
                  className={cn(
                    'hidden shrink-0 items-center gap-1 rounded-full border px-1.5 py-0.5 font-mono text-[9px] sm:flex',
                    !isConfigured
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                      : dataSource === 'live'
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
                        : dataSource === 'partial'
                          ? 'border-amber-500/30 bg-amber-500/10 text-amber-400'
                          : 'border-rose-500/30 bg-rose-500/10 text-rose-400',
                  )}
                  title={`Supabase data source: ${dataSource}`}
                >
                  {isConfigured && dataSource === 'live' ? (
                    <Wifi className="h-2.5 w-2.5" />
                  ) : (
                    <WifiOff className="h-2.5 w-2.5" />
                  )}
                  <span className="uppercase">{isConfigured ? dataSource : 'offline'}</span>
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
              role="log"
              aria-live="polite"
              aria-label="Terminal output"
              className="custom-scrollbar flex-1 space-y-2.5 overflow-y-auto overscroll-contain p-3 font-mono sm:p-4"
            >
              {outputs.map((out) => (
                <motion.div
                  key={out.id}
                  initial={flatMotion ? false : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: flatMotion ? 0 : 0.18 }}
                  className="leading-relaxed"
                >
                  {out.content}
                </motion.div>
              ))}
            </div>

            {/* Command Prompt Input Bar */}
            <div className="p-2 sm:p-2.5 bg-gradient-to-r from-gray-950 via-gray-900/95 to-gray-950 border-t border-cyan-500/20 flex items-center space-x-2 shrink-0">
              <span className="text-emerald-400 font-mono font-bold text-xs sm:text-sm pl-1 shrink-0 select-none">
                ➜
              </span>
              <input
                ref={inputRef}
                data-terminal-input
                type="text"
                value={inputVal}
                onChange={(e) => setInputVal(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={
                  gameState.active
                    ? 'Enter your guess (1-50)...'
                    : "Type command ('help', 'skills', 'game')..."
                }
                // 16px on phones prevents iOS/Chrome from zooming the page
                // when the soft keyboard opens.
                className="min-w-0 flex-1 bg-transparent font-mono text-base text-white focus:outline-none placeholder:text-gray-500 sm:text-sm"
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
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

            {/* Keyboard / session hint strip */}
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-cyan-500/10 bg-gray-950/80 px-3 py-1 font-mono text-[9px] text-gray-500">
              <span className="truncate">Tab autocomplete · ↑↓ history · Ctrl+L clear</span>
              <span className="shrink-0 text-cyan-400/70">{history.length} cmds</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};

export default CyberTerminal;
