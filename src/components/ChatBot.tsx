import { useState, useRef, useEffect, memo, Suspense, useMemo, useCallback } from 'react';
import {
  Send,
  X,
  User,
  Bot,
  RefreshCw,
  Phone,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
  Check,
  Copy,
  Mic,
  MicOff,
  ExternalLink,
  Minimize2,
  Maximize2,
  ArrowRight,
  Headphones,
  Sparkles,
  FileText,
  Briefcase,
  Layers,
  AlertCircle,
  Code2,
  Download,
  FolderOpen,
  Loader2,
  MessageSquare,
  MoreVertical,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Wallet,
  Wifi,
  WifiOff,
  type LucideIcon,
} from 'lucide-react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Preload, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { motion, AnimatePresence, Variants } from 'framer-motion';
import { v4 as uuidv4 } from 'uuid';
import { ErrorBoundary } from 'react-error-boundary';
import { useTheme } from '../context/ThemeContext';
import { useSound } from '../context/SoundContext';
import { usePublicPortfolio } from '../context/PortfolioContext';
import { useDeviceCapabilities } from '../context/DeviceCapabilitiesContext';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { lockScroll, unlockScroll } from '../lib/scrollLock';
import { cn } from '../lib/utils';
import { analyticsAPI, chatbotAPI } from '../api/services';
import toast from 'react-hot-toast';

/* =========================================================================
   INTERFACES & TYPES
   ========================================================================= */
export interface ChatMessage {
  id: string;
  text: string;
  isUser: boolean;
  timestamp: Date;
  suggestions?: string[];
  isError?: boolean;
  /** Backend intent category, used for contextual actions and analytics. */
  category?: string;
  /** Client feedback on an assistant reply. */
  feedback?: 'up' | 'down';
  /** Original user text, kept on error bubbles so the request can be retried. */
  retryText?: string;
  actions?: Array<{
    label: string;
    actionType: 'link' | 'whatsapp' | 'email' | 'inquiry' | 'cv' | 'projects' | 'section';
    url?: string;
  }>;
}

export interface ProjectLeadDetails {
  clientType?: 'company' | 'individual';
  clientName?: string;
  companyName?: string;
  projectType?: string;
  positionTitle?: string;
  budget?: string;
  timeline?: string;
  requirements?: string;
  contactEmail?: string;
  phone?: string;
}

export type ConversationState =
  | 'idle_chat'
  | 'collecting_client_type'
  | 'collecting_name'
  | 'collecting_company_name'
  | 'collecting_project_type'
  | 'collecting_position_title'
  | 'collecting_budget'
  | 'collecting_timeline'
  | 'collecting_requirements'
  | 'collecting_contact'
  | 'completed';

interface SpeechQueueItem {
  text: string;
  isUser: boolean;
}

/* =========================================================================
   ANIMATION VARIANTS (GPU-accelerated)
   ========================================================================= */
const containerVariants: Variants = {
  hidden: { opacity: 0, y: 30, scale: 0.95 },
  visible: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { type: 'spring', stiffness: 320, damping: 28, mass: 0.7 },
  },
  exit: {
    opacity: 0,
    y: 25,
    scale: 0.95,
    transition: { duration: 0.2, ease: 'easeOut' },
  },
};

/** Opacity-only panel entrance for reduced motion / low-tier hardware. */
const containerVariantsReduced: Variants = {
  hidden: { opacity: 0 },
  visible: { opacity: 1, transition: { duration: 0.2 } },
  exit: { opacity: 0, transition: { duration: 0.15 } },
};

const messageVariants: Variants = {
  initial: { opacity: 0, y: 10, scale: 0.98 },
  animate: {
    opacity: 1,
    y: 0,
    scale: 1,
    transition: { duration: 0.2, ease: 'easeOut' },
  },
};

/** Opacity-only counterpart used under reduced motion / low-tier devices. */
const messageVariantsReduced: Variants = {
  initial: { opacity: 0 },
  animate: { opacity: 1, transition: { duration: 0.15 } },
};

const buttonVariants: Variants = {
  hover: { scale: 1.06, transition: { duration: 0.15 } },
  tap: { scale: 0.92 },
};

/* =========================================================================
   SHARED UTILITIES
   ========================================================================= */

/** Clipboard write with a legacy fallback for non-secure origins/webviews. */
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

/**
 * Races a promise against a timer. A hung edge-function invocation used to
 * leave the composer stuck in "typing" forever; this guarantees an error the
 * UI can recover from.
 */
const withTimeout = <T,>(promise: Promise<T>, timeoutMs: number, label = 'Request'): Promise<T> =>
  new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out. Please try again.`)),
      timeoutMs,
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });

/** Plain-text version of a markdown-ish reply, for TTS exports and aria-live. */
const stripMarkdown = (value: string): string =>
  value
    .replace(/```[\s\S]*?```/g, ' code block ')
    .replace(/\[(.*?)\]\(.*?\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

type MessageSegment =
  | { type: 'text'; content: string }
  | { type: 'code'; content: string; language: string };

/** Splits a reply into prose and fenced code blocks so code can be rendered. */
const parseMessageSegments = (content: string): MessageSegment[] => {
  const segments: MessageSegment[] = [];
  const fence = /```([\w+#.-]*)\n?([\s\S]*?)```/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = fence.exec(content)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: content.slice(lastIndex, match.index) });
    }
    segments.push({
      type: 'code',
      language: (match[1] || 'code').toLowerCase(),
      content: match[2].replace(/\n$/, ''),
    });
    lastIndex = fence.lastIndex;
  }

  if (lastIndex < content.length) {
    segments.push({ type: 'text', content: content.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', content }];
};

interface ContextActionSources {
  whatsappUrl: string;
  ownerEmail: string;
  resumeUrl: string;
}

/** Turns the backend intent category into useful follow-up buttons. */
const buildContextActions = (
  category: string | undefined,
  sources: ContextActionSources,
): NonNullable<ChatMessage['actions']> => {
  const actions: NonNullable<ChatMessage['actions']> = [];
  const normalized = (category || 'general').toLowerCase();

  if (
    ['projects', 'skills', 'services', 'certificates', 'experience', 'testimonials'].includes(
      normalized,
    )
  ) {
    actions.push({
      label: `Open ${normalized[0].toUpperCase()}${normalized.slice(1)}`,
      actionType: 'section',
      url: normalized,
    });
  }

  actions.push({ label: 'Start Project Inquiry', actionType: 'inquiry' });
  if (sources.whatsappUrl) actions.push({ label: 'WhatsApp Direct', actionType: 'whatsapp' });
  if ((normalized === 'contact' || normalized === 'availability') && sources.ownerEmail) {
    actions.push({ label: 'Send Email', actionType: 'email' });
  }
  if (normalized === 'cv' && sources.resumeUrl) {
    actions.push({ label: 'Download CV', actionType: 'cv' });
  }

  const seen = new Set<string>();
  return actions.filter((action) => {
    const key = `${action.actionType}:${action.label}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

/** Contextual icon for a suggested prompt chip. */
const getSuggestionIcon = (text: string): LucideIcon => {
  const value = text.toLowerCase();
  if (/project|portfolio|work|case study/.test(value)) return FolderOpen;
  if (/skill|tech|stack|tool/.test(value)) return Code2;
  if (/price|rate|cost|budget|service|package/.test(value)) return Wallet;
  if (/hire|inquiry|start|quote|estimate/.test(value)) return Briefcase;
  if (/contact|email|whatsapp|reach|call/.test(value)) return MessageSquare;
  if (/cv|resume|download/.test(value)) return FileText;
  return Sparkles;
};

/* =========================================================================
   RICH MARKDOWN RENDERER
   Zero-lag formatting for code, links, bold, lists, and plain text
   ========================================================================= */
const RichMessageContent = memo(({ content, isUser }: { content: string; isUser: boolean }) => {
  const segments = useMemo(() => parseMessageSegments(content), [content]);

  const renderFormattedText = useCallback((text: string) => {
    const regex = /(\*\*.*?\*\*|`.*?`|\[.*?\]\(.*?\)|https?:\/\/[^\s)]+)/g;
    const parts = text.split(regex);

    return parts.map((part, index) => {
      if (!part) return null;

      // Bold text **bold**
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong
            key={index}
            className={`font-bold ${isUser ? 'text-white' : 'text-blue-600 dark:text-blue-400 font-semibold'}`}
          >
            {part.slice(2, -2)}
          </strong>
        );
      }

      // Inline code `code`
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={index}
            className="px-1.5 py-0.5 mx-0.5 text-[11px] sm:text-xs font-mono rounded bg-indigo-100/80 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60"
          >
            {part.slice(1, -1)}
          </code>
        );
      }

      // Markdown Link [title](url)
      const linkMatch = part.match(/^\[(.*?)\]\((.*?)\)$/);
      if (linkMatch) {
        const [, linkText, linkUrl] = linkMatch;
        return (
          <a
            key={index}
            href={linkUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-500 hover:text-blue-600 dark:text-cyan-400 dark:hover:text-cyan-300 underline underline-offset-2 transition-colors break-words"
          >
            <span>{linkText}</span>
            <ExternalLink className="w-3 h-3 inline-block opacity-80 shrink-0" />
          </a>
        );
      }

      // Plain URL
      if (part.startsWith('http://') || part.startsWith('https://')) {
        return (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-blue-500 hover:text-blue-600 dark:text-cyan-400 dark:hover:text-cyan-300 underline underline-offset-2 break-all transition-colors"
          >
            <span>{part}</span>
            <ExternalLink className="w-3 h-3 inline-block opacity-80 shrink-0" />
          </a>
        );
      }

      return <span key={index}>{part}</span>;
    });
  }, [isUser]);

  const handleCopyCode = useCallback(async (code: string) => {
    const ok = await copyTextToClipboard(code);
    if (ok) toast.success('Code copied!');
    else toast.error('Could not copy code.');
  }, []);

  const renderTextBlock = (text: string, blockIndex: number) => {
    const lines = text.split('\n');
    return (
      <div
        key={`text-${blockIndex}`}
        className="space-y-1.5 leading-relaxed text-xs sm:text-sm select-text break-words"
      >
        {lines.map((line, lineIndex) => {
          const trimmed = line.trim();
          const key = `${blockIndex}-${lineIndex}`;

          if (!trimmed) return <div key={key} className="h-1.5" />;

          // Markdown heading
          if (/^#{1,4}\s+/.test(trimmed)) {
            return (
              <h4
                key={key}
                className={cn(
                  'pt-0.5 text-sm font-extrabold',
                  isUser ? 'text-white' : 'text-gray-900 dark:text-white',
                )}
              >
                {renderFormattedText(trimmed.replace(/^#{1,4}\s+/, ''))}
              </h4>
            );
          }

          // Blockquote
          if (/^>\s?/.test(trimmed)) {
            return (
              <blockquote
                key={key}
                className={cn(
                  'border-l-2 pl-2 text-xs italic',
                  isUser
                    ? 'border-blue-200 text-blue-50'
                    : 'border-indigo-300 text-gray-600 dark:border-indigo-700 dark:text-gray-300',
                )}
              >
                {renderFormattedText(trimmed.replace(/^>\s?/, ''))}
              </blockquote>
            );
          }

          // Horizontal rule
          if (/^([-*_])\1{2,}$/.test(trimmed)) {
            return (
              <hr
                key={key}
                className={cn(
                  'my-1 border-t',
                  isUser ? 'border-blue-300/40' : 'border-gray-200 dark:border-gray-800',
                )}
              />
            );
          }

          // Bullet list
          if (trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
            const bulletText = trimmed.replace(/^[•\-*]\s*/, '');
            return (
              <div key={key} className="flex items-start gap-2 py-0.5 pl-1">
                <span
                  className={`mt-1 shrink-0 text-[10px] sm:text-xs ${
                    isUser ? 'text-blue-200' : 'text-indigo-500 dark:text-indigo-400'
                  }`}
                >
                  ●
                </span>
                <div className="min-w-0 flex-1">{renderFormattedText(bulletText)}</div>
              </div>
            );
          }

          // Numbered list
          const numberedMatch = trimmed.match(/^(\d+)\.\s*(.*)/);
          if (numberedMatch) {
            const [, num, itemText] = numberedMatch;
            return (
              <div key={key} className="flex items-start gap-2 py-0.5 pl-1">
                <span
                  className={`mt-0.5 shrink-0 text-[11px] font-bold ${
                    isUser ? 'text-blue-200' : 'text-indigo-500 dark:text-indigo-400'
                  }`}
                >
                  {num}.
                </span>
                <div className="min-w-0 flex-1">{renderFormattedText(itemText)}</div>
              </div>
            );
          }

          return <div key={key}>{renderFormattedText(line)}</div>;
        })}
      </div>
    );
  };

  return (
    <div className="space-y-2">
      {segments.map((segment, index) =>
        segment.type === 'code' ? (
          <div
            key={`code-${index}`}
            className="my-2 overflow-hidden rounded-xl border border-indigo-200/70 bg-slate-950 text-slate-100 dark:border-indigo-900/60"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/10 bg-white/5 px-3 py-1.5">
              <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                {segment.language}
              </span>
              <button
                type="button"
                onClick={() => void handleCopyCode(segment.content)}
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <Copy className="h-3 w-3" />
                Copy
              </button>
            </div>
            <pre className="custom-chat-scrollbar overflow-x-auto p-3 text-[11px] leading-relaxed">
              <code>{segment.content}</code>
            </pre>
          </div>
        ) : (
          renderTextBlock(segment.content, index)
        ),
      )}
    </div>
  );
});
RichMessageContent.displayName = 'RichMessageContent';

/* =========================================================================
   CANVAS DYNAMIC RESIZE CONTROLLER
   Tracks container dimensions via ResizeObserver and synchronizes renderer DPR,
   exact pixel sizes, and camera projection matrix.
   ========================================================================= */
const CanvasResizeController = ({
  containerRef,
}: {
  containerRef: React.RefObject<HTMLDivElement | null>;
}) => {
  const { gl, camera } = useThree();

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const handleResize = () => {
      const width = container.clientWidth;
      const height = container.clientHeight;
      if (width > 0 && height > 0) {
        if (camera instanceof THREE.PerspectiveCamera) {
          camera.aspect = width / height;
          camera.updateProjectionMatrix();
        }
        const dpr = Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 1, 2);
        gl.setPixelRatio(dpr);
        gl.setSize(width, height, false);
      }
    };

    handleResize();

    const resizeObserver = new ResizeObserver(() => {
      handleResize();
    });
    resizeObserver.observe(container);

    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      resizeObserver.disconnect();
      window.removeEventListener('resize', handleResize);
    };
  }, [containerRef, gl, camera]);

  return null;
};

/* =========================================================================
   3D AVATAR MODEL (Smooth Performance & Lip-Sync Animation)
   ========================================================================= */
const AvatarModel = memo(({
  isSpeaking,
  isMobile,
}: {
  isSpeaking: boolean;
  theme: 'light' | 'dark';
  isMobile: boolean;
}) => {
  const groupRef = useRef<THREE.Group>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);

  const { scene, animations } = useGLTF('/avator.glb', true);

  useEffect(() => {
    if (!scene) return;

    try {
      if (animations && animations.length > 0) {
        const mixer = new THREE.AnimationMixer(scene);
        mixerRef.current = mixer;

        const clip = animations[0];
        const action = mixer.clipAction(clip);
        action.setEffectiveTimeScale(1.0);
        action.setLoop(THREE.LoopRepeat, Infinity);
        activeActionRef.current = action;
        action.stop();
      }
    } catch {
      // Ignore animation mixer failures on unsupported models.
    }

    return () => {
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current.uncacheRoot(scene);
        mixerRef.current = null;
      }
    };
  }, [scene, animations]);

  useEffect(() => {
    if (activeActionRef.current) {
      if (isSpeaking) {
        activeActionRef.current.reset().fadeIn(0.2).play();
      } else {
        activeActionRef.current.fadeOut(0.3);
      }
    }
  }, [isSpeaking]);

  useFrame((state, delta) => {
    if (mixerRef.current && isSpeaking) {
      mixerRef.current.update(delta);
    }

    if (groupRef.current) {
      const time = state.clock.getElapsedTime();

      if (isSpeaking) {
        groupRef.current.position.y = -1.25 + Math.sin(time * 6.5) * 0.035;
        groupRef.current.rotation.y = Math.sin(time * 2.8) * 0.08;
      } else {
        groupRef.current.position.y = -1.25 + Math.sin(time * 1.8) * 0.015;
        groupRef.current.rotation.y = THREE.MathUtils.lerp(
          groupRef.current.rotation.y,
          Math.sin(time * 0.8) * 0.04,
          0.05
        );
      }

      const pointer = state.pointer;
      groupRef.current.rotation.x = THREE.MathUtils.lerp(
        groupRef.current.rotation.x,
        -pointer.y * 0.12,
        0.05
      );
    }
  });

  const scale = isMobile ? 1.35 : 1.45;

  return (
    <group ref={groupRef} scale={[scale, scale, scale]} position={[0, -1.25, 0]}>
      <primitive object={scene} />
    </group>
  );
});
AvatarModel.displayName = 'AvatarModel';

/* =========================================================================
   3D FALLBACK COMPONENT
   ========================================================================= */
const AvatarFallback = memo(({ theme }: { theme: 'light' | 'dark' }) => {
  const meshRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);

  useFrame((state) => {
    const t = state.clock.getElapsedTime();
    if (meshRef.current) {
      meshRef.current.rotation.y = t * 0.9;
      meshRef.current.rotation.x = Math.sin(t * 0.5) * 0.2;
      meshRef.current.position.y = Math.sin(t * 2) * 0.1;
    }
    if (ringRef.current) {
      ringRef.current.rotation.z = -t * 0.6;
      ringRef.current.rotation.x = Math.PI / 3 + Math.sin(t) * 0.1;
    }
  });

  return (
    <group position={[0, 0, 0]}>
      <mesh ref={meshRef}>
        <octahedronGeometry args={[0.85, 0]} />
        <meshStandardMaterial
          color={theme === 'dark' ? '#6366f1' : '#3b82f6'}
          wireframe
          emissive={theme === 'dark' ? '#4f46e5' : '#2563eb'}
          emissiveIntensity={0.6}
        />
      </mesh>
      <mesh ref={ringRef}>
        <torusGeometry args={[1.3, 0.025, 16, 64]} />
        <meshBasicMaterial color="#38bdf8" wireframe />
      </mesh>
      <pointLight position={[0, 0, 2]} intensity={1.8} color="#38bdf8" />
    </group>
  );
});
AvatarFallback.displayName = 'AvatarFallback';

/* =========================================================================
   MEMOIZED CHAT INPUT AREA (Zero input jank on mobile keyboards)
   ========================================================================= */
const ChatInputArea = memo(({
  onSendMessage,
  isTyping,
  isSubmitting,
  conversationState,
  isOffline,
  isMobile,
}: {
  onSendMessage: (text: string) => void;
  isTyping: boolean;
  isSubmitting: boolean;
  conversationState: ConversationState;
  isOffline: boolean;
  isMobile: boolean;
}) => {
  interface SpeechRecognitionResultEventLike {
    results: ArrayLike<ArrayLike<{ transcript: string }>>;
  }

  interface SpeechRecognitionInstanceLike {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onresult: ((event: SpeechRecognitionResultEventLike) => void) | null;
    onerror: (() => void) | null;
    onend: (() => void) | null;
    start: () => void;
    stop: () => void;
  }

  type SpeechRecognitionConstructorLike = new () => SpeechRecognitionInstanceLike;

  const [inputText, setInputText] = useState('');
  const [isListening, setIsListening] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);

  // Initialize Speech Recognition
  useEffect(() => {
    if (typeof window !== 'undefined') {
      const speechWindow = window as unknown as {
        SpeechRecognition?: SpeechRecognitionConstructorLike;
        webkitSpeechRecognition?: SpeechRecognitionConstructorLike;
      };
      const SpeechRecognition =
        speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

      if (SpeechRecognition) {
        try {
          const recognition = new SpeechRecognition();
          recognition.continuous = false;
          recognition.interimResults = false;
          recognition.lang = 'en-US';

          recognition.onresult = (event: SpeechRecognitionResultEventLike) => {
            const transcript = event.results[0][0].transcript;
            if (transcript) {
              setInputText(transcript);
              toast.success(`Voice: "${transcript}"`);
              requestAnimationFrame(() => textareaRef.current?.focus());
            }
            setIsListening(false);
          };

          recognition.onerror = () => {
            setIsListening(false);
          };

          recognition.onend = () => {
            setIsListening(false);
          };

          recognitionRef.current = recognition;
        } catch {
          // SpeechRecognition unavailable in this context.
        }
      }
    }
  }, []);

  // Auto-grow the composer up to a comfortable multi-line height.
  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = 'auto';
    element.style.height = `${Math.min(element.scrollHeight, 120)}px`;
  }, [inputText]);

  const toggleVoice = () => {
    if (!recognitionRef.current) {
      toast.error('Voice recognition not supported in this browser.');
      return;
    }

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
        toast('🎙️ Listening... Speak now!', { icon: '🎙️' });
      } catch {
        setIsListening(false);
      }
    }
  };

  const handleSend = () => {
    if (!inputText.trim() || isTyping || isSubmitting) return;
    if (isOffline) {
      // Keep the draft: reconnecting should never lose what was typed.
      toast.error('You are offline. Your message will be ready to send when the connection returns.');
      return;
    }
    const textToSend = inputText.trim();
    setInputText('');
    onSendMessage(textToSend);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className="p-2 sm:p-3.5 bg-white dark:bg-gray-900 border-t border-gray-200/80 dark:border-gray-800/80 flex items-center gap-1.5 sm:gap-2 shrink-0"
      style={{ touchAction: 'manipulation' }}
    >
      <button
        onClick={toggleVoice}
        title={isListening ? 'Stop Listening' : 'Voice Input'}
        type="button"
        className={`p-2.5 sm:p-3 rounded-2xl transition-all flex items-center justify-center shrink-0 cursor-pointer touch-manipulation ${isListening
            ? 'bg-red-500 text-white animate-pulse shadow-lg shadow-red-500/30'
            : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 hover:text-blue-600 dark:hover:text-blue-400 hover:bg-gray-200 dark:hover:bg-gray-700'
          }`}
        aria-label="Voice Input"
      >
        {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
      </button>

      <div className="flex-1 min-w-0">
        <textarea
          ref={textareaRef}
          rows={1}
          value={inputText}
          maxLength={1000}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={handleKeyDown}
          // Desktop opens with the composer ready; mobile must not pop the
          // software keyboard over the conversation the moment it opens.
          autoFocus={!isMobile}
          disabled={isSubmitting}
          aria-label="Chat message"
          placeholder={
            isOffline
              ? 'You are offline - reconnect to send...'
              : isListening
              ? 'Listening to your voice...'
              : conversationState === 'collecting_client_type'
                ? 'Type Company or Individual...'
                : conversationState === 'collecting_company_name'
                  ? 'Enter company name...'
                  : conversationState === 'collecting_name'
                    ? 'Enter your name...'
                    : conversationState === 'collecting_position_title'
                      ? 'Enter desired role or position...'
                      : conversationState === 'collecting_project_type'
                        ? 'Enter project type...'
                        : conversationState === 'collecting_budget'
                          ? 'Enter budget range (e.g. $1,500)...'
                          : conversationState === 'collecting_timeline'
                            ? 'Enter timeline (e.g. 1 month)...'
                            : conversationState === 'collecting_requirements'
                              ? 'Brief requirements...'
                              : conversationState === 'collecting_contact'
                                ? 'Enter your contact email...'
                                : 'Ask about skills, projects, rates, or hire...'
          }
          className="custom-chat-scrollbar max-h-[120px] min-h-[42px] w-full resize-none rounded-2xl border border-gray-200 bg-gray-100/90 px-3 py-2.5 text-xs text-gray-900 transition-all placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 dark:border-gray-700 dark:bg-gray-800/90 dark:text-white dark:placeholder-gray-500 sm:px-4 sm:py-3 sm:text-sm"
        />
        <div className="flex items-center justify-between gap-2 px-1 pt-0.5 text-[9px] text-gray-400 select-none">
          <span className="hidden sm:inline">Enter to send · Shift+Enter for a new line</span>
          <span
            className={cn(
              'ml-auto tabular-nums',
              inputText.length > 900 && 'font-bold text-amber-500',
            )}
          >
            {inputText.length}/1000
          </span>
        </div>
      </div>

      <button
        onClick={handleSend}
        disabled={!inputText.trim() || isTyping || isSubmitting || isOffline}
        type="button"
        className="p-2.5 sm:p-3 rounded-2xl bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-indigo-700 disabled:opacity-40 text-white shadow-md shadow-blue-500/25 transition-all active:scale-95 shrink-0 cursor-pointer touch-manipulation"
        aria-label="Send Message"
      >
        {isTyping || isSubmitting ? (
          <Loader2 className="w-4 h-4 animate-spin" />
        ) : (
          <Send className="w-4 h-4" />
        )}
      </button>
    </div>
  );
});
ChatInputArea.displayName = 'ChatInputArea';

/* =========================================================================
   MAIN CHATBOT COMPONENT
   ========================================================================= */
const ChatBot = ({ theme: propTheme }: { theme?: 'light' | 'dark' }) => {
  const { theme: contextTheme } = useTheme();
  const theme = propTheme || contextTheme || 'dark';
  const { profile, siteSettings } = usePublicPortfolio();
  const { playClick, playHover, playSuccess, vibrate } = useSound();
  const { enable3D, tier, reducedMotion, isTouch } = useDeviceCapabilities();
  const isBudgetDevice = tier === 'low';
  const flatMotion = reducedMotion || isBudgetDevice;
  const activeMessageVariants = flatMotion ? messageVariantsReduced : messageVariants;
  const activeContainerVariants = flatMotion ? containerVariantsReduced : containerVariants;

  const ownerName = profile?.name?.trim() || 'the portfolio owner';
  const ownerEmail = profile?.email?.trim() || '';
  const ownerPhone = profile?.phone?.trim() || '';
  const whatsappUrl = profile?.whatsapp?.trim() || (ownerPhone ? `https://wa.me/${ownerPhone.replace(/[^0-9]/g, '')}` : '');
  const resumeUrl = profile?.resume_url?.trim() || '';
  const botConfig = siteSettings?.chatbot_config;
  const botName = botConfig?.bot_name?.trim() || `${ownerName}'s Assistant`;
  const voiceAllowed = botConfig?.voice_enabled !== false;

  const [chatSessionId, setChatSessionId] = useState(() => {
    try {
      const existing = localStorage.getItem('portfolio_chat_session_id');
      if (existing) return existing;
      const next = uuidv4();
      localStorage.setItem('portfolio_chat_session_id', next);
      return next;
    } catch {
      return uuidv4();
    }
  });

  // State Variables
  const [isOpen, setIsOpen] = useState(false);
  const [isMinimized, setIsMinimized] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mobileAvatarMode, setMobileAvatarMode] = useState<'expanded' | 'compact' | 'hidden'>('compact');
  const [copiedMessageId, setCopiedMessageId] = useState<string | null>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [backendStatus, setBackendStatus] = useState<'online' | 'offline' | 'checking'>(() =>
    typeof navigator === 'undefined' || navigator.onLine ? 'online' : 'offline',
  );
  const [isNetworkOnline, setIsNetworkOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine,
  );

  const ttsSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [isTtsEnabled, setIsTtsEnabled] = useState(() => {
    try {
      const saved = localStorage.getItem('chatTtsEnabled');
      if (saved !== null) return saved === 'true';
    } catch {
      // Ignore unavailable storage.
    }
    return voiceAllowed;
  });

  const canvasContainerRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const messagesFeedRef = useRef<HTMLDivElement>(null);
  const replyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inFlightRef = useRef(false);
  const dragStartYRef = useRef<number | null>(null);

  // Full-screen on mobile → behave like a modal. On desktop it stays a
  // non-modal floating widget so the page underneath remains usable.
  const chatDialogRef = useFocusTrap<HTMLDivElement>(isOpen && isMobile && !isMinimized, {
    onEscape: () => setIsOpen(false),
    initialFocus: '[data-chat-close]',
  });

  const initialWelcomeMessage: ChatMessage = useMemo(() => {
    const defaultSuggestions =
      botConfig?.suggested_prompts?.length
        ? botConfig.suggested_prompts
        : [
            'What projects have you built?',
            'Tell me about your skills',
            'What are your rates & services?',
            'Start a project inquiry',
          ];

    const defaultActions: NonNullable<ChatMessage['actions']> = [
      { label: 'Start Project Inquiry', actionType: 'inquiry' },
      ...(resumeUrl ? [{ label: 'Download CV', actionType: 'cv' as const }] : []),
      ...(whatsappUrl ? [{ label: 'WhatsApp Chat', actionType: 'whatsapp' as const }] : []),
    ];

    return {
      id: 'welcome-msg-1',
      text:
        botConfig?.welcome_message?.trim() ||
        `Hello! I am **${botName}**. Ask me about published projects, technical skills, active service rates, certifications, or start a custom project inquiry directly.`,
      isUser: false,
      timestamp: new Date(),
      suggestions: defaultSuggestions,
      actions: defaultActions,
    };
  }, [botConfig?.welcome_message, botConfig?.suggested_prompts, botName, resumeUrl, whatsappUrl]);

  // Messages State
  const [messages, setMessages] = useState<ChatMessage[]>(() => {
    try {
      const saved = localStorage.getItem('chatMessages');
      if (saved) {
        return JSON.parse(saved, (key, value) =>
          key === 'timestamp' ? new Date(value) : value
        );
      }
    } catch {
      // Ignore corrupt or unavailable localStorage chat history.
    }
    return [initialWelcomeMessage];
  });

  // Keep the DOM small on budget phones: only the newest slice is rendered,
  // while the full (capped) history stays in state and localStorage.
  const [messageWindow, setMessageWindow] = useState(40);
  const [isNearBottom, setIsNearBottom] = useState(true);
  const [unreadCount, setUnreadCount] = useState(0);
  const previousMessageCountRef = useRef(messages.length);
  const visibleMessages = useMemo(() => messages.slice(-messageWindow), [messages, messageWindow]);
  const hiddenMessageCount = Math.max(0, messages.length - visibleMessages.length);

  // Conversation State Machine
  const [conversationState, setConversationState] = useState<ConversationState>(
    () => (localStorage.getItem('conversationState') as ConversationState) || 'idle_chat'
  );

  // Project Lead Details
  const [projectDetails, setProjectDetails] = useState<ProjectLeadDetails>(() => {
    try {
      const saved = localStorage.getItem('projectDetails');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const speechQueueRef = useRef<SpeechQueueItem[]>([]);
  const isSpeakingRef = useRef(false);
  const hasSpokenWelcomeRef = useRef(false);
  const handleBotResponseRef = useRef<((text: string) => Promise<void>) | null>(null);

  // Synchronize localStorage
  useEffect(() => {
    try {
      // Cap the persisted transcript so a long-lived chat cannot grow the
      // storage entry (or the next hydration) without bound.
      localStorage.setItem('chatMessages', JSON.stringify(messages.slice(-120)));
      localStorage.setItem('conversationState', conversationState);
      localStorage.setItem('projectDetails', JSON.stringify(projectDetails));
    } catch {
      // Ignore localStorage write errors.
    }
  }, [messages, conversationState, projectDetails]);

  // Remember the visitor's voice choice across visits.
  useEffect(() => {
    try {
      localStorage.setItem('chatTtsEnabled', String(isTtsEnabled));
    } catch {
      // Ignore unavailable storage.
    }
  }, [isTtsEnabled]);

  // Keep the header status honest about the backend connection.
  useEffect(() => {
    const goOnline = () => {
      setBackendStatus('online');
      setIsNetworkOnline(true);
    };
    const goOffline = () => {
      setBackendStatus('offline');
      setIsNetworkOnline(false);
    };
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  // Close the header menu on any outside pointer interaction.
  useEffect(() => {
    if (!isMenuOpen) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsMenuOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    return () => document.removeEventListener('pointerdown', handlePointerDown);
  }, [isMenuOpen]);

  // The mobile assistant is full-screen: lock the page behind it.
  useEffect(() => {
    if (!isOpen || !isMobile) return;
    lockScroll('chatbot-overlay');
    return () => unlockScroll('chatbot-overlay');
  }, [isOpen, isMobile]);

  // Never update state from a reply timer after unmount.
  useEffect(
    () => () => {
      if (replyTimerRef.current) clearTimeout(replyTimerRef.current);
    },
    [],
  );

  // Responsive device check
  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout>;
    const handleResize = () => {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        setIsMobile(window.innerWidth < 768);
      }, 120);
    };
    setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize, { passive: true });
    return () => {
      clearTimeout(debounceTimer);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Visual viewport resize handler for Infinix, Samsung, Pixel Android & iOS soft keyboards
  useEffect(() => {
    if (typeof window === 'undefined' || !window.visualViewport) return;

    let rafId: number;
    const handleVisualViewportChange = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        if (!isOpen) return;
        const vh = window.visualViewport!.height;
        document.documentElement.style.setProperty('--chat-vh', `${vh}px`);
        setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      });
    };

    handleVisualViewportChange();
    window.visualViewport.addEventListener('resize', handleVisualViewportChange);
    window.visualViewport.addEventListener('scroll', handleVisualViewportChange);
    return () => {
      cancelAnimationFrame(rafId);
      window.visualViewport?.removeEventListener('resize', handleVisualViewportChange);
      window.visualViewport?.removeEventListener('scroll', handleVisualViewportChange);
      document.documentElement.style.removeProperty('--chat-vh');
    };
  }, [isOpen]);

  // Scroll to the newest message. Reduced-motion users get an instant jump.
  const scrollToBottom = useCallback(() => {
    setIsNearBottom(true);
    setUnreadCount(0);
    requestAnimationFrame(() => {
      messagesEndRef.current?.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'nearest',
      });
    });
  }, [reducedMotion]);

  useEffect(() => {
    if (isOpen && !isMinimized) {
      scrollToBottom();
    }
  }, [messages, isTyping, isOpen, isMinimized, scrollToBottom]);

  // Track whether the visitor is reading older messages, and count arrivals
  // they have not seen yet so the jump-to-bottom pill is meaningful.
  const handleFeedScroll = useCallback(() => {
    const element = messagesFeedRef.current;
    if (!element) return;
    const distanceFromBottom =
      element.scrollHeight - element.scrollTop - element.clientHeight;
    const nearBottom = distanceFromBottom < 96;
    setIsNearBottom(nearBottom);
    if (nearBottom) setUnreadCount(0);
  }, []);

  useEffect(() => {
    const arrived = messages.length - previousMessageCountRef.current;
    previousMessageCountRef.current = messages.length;
    if (arrived > 0 && !isNearBottom) {
      setUnreadCount((count) => count + arrived);
    }
  }, [messages, isNearBottom]);

  // Swipe the mobile drag handle down to dismiss the sheet.
  const handleSheetTouchStart = useCallback((event: React.TouchEvent) => {
    dragStartYRef.current = event.touches[0]?.clientY ?? null;
  }, []);

  const handleSheetTouchEnd = useCallback((event: React.TouchEvent) => {
    const start = dragStartYRef.current;
    dragStartYRef.current = null;
    if (start === null) return;
    const end = event.changedTouches[0]?.clientY ?? start;
    if (end - start > 72) setIsOpen(false);
  }, []);

  /* =========================================================================
     SPEECH SYNTHESIS (TTS)
     ========================================================================= */
  const speakMessage = useCallback(
    (text: string, isUser: boolean, onEnd?: () => void) => {
      if (!isTtsEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) {
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        if (onEnd) onEnd();
        return;
      }

      try {
        window.speechSynthesis.cancel();

        const cleanText = text
          .replace(/\[(.*?)\]\(.*?\)/g, '$1')
          .replace(/[#*_`~[\]()]/g, '')
          .replace(/•/g, '')
          .replace(
            /([\u2700-\u27BF]|[\uE000-\uF8FF]|\uD83C[\uDC00-\uDFFF]|\uD83D[\uDC00-\uDFFF]|[\u2011-\u26FF]|\uD83E[\uDD10-\uDDFF])/g,
            ''
          )
          .trim();

        if (!cleanText) {
          if (onEnd) onEnd();
          return;
        }

        const utterance = new SpeechSynthesisUtterance(cleanText);
        utterance.lang = 'en-US';
        utterance.rate = 1.0;
        utterance.pitch = isUser ? 1.0 : 1.05;
        utterance.volume = 0.95;

        const voices = window.speechSynthesis.getVoices();
        if (voices.length > 0) {
          const selectedVoice =
            voices.find(
              (v) =>
                v.lang.startsWith('en') &&
                (v.name.includes('Natural') ||
                  v.name.includes('Google') ||
                  v.name.includes('Samantha') ||
                  v.name.includes('Victoria') ||
                  v.name.includes('Daniel') ||
                  v.name.includes('Guy'))
            ) ||
            voices.find((v) => v.lang.startsWith('en')) ||
            voices[0];
          utterance.voice = selectedVoice;
        }

        setIsSpeaking(true);
        isSpeakingRef.current = true;

        utterance.onend = () => {
          setIsSpeaking(false);
          isSpeakingRef.current = false;
          if (onEnd) onEnd();
        };

        utterance.onerror = () => {
          setIsSpeaking(false);
          isSpeakingRef.current = false;
          if (onEnd) onEnd();
        };

        window.speechSynthesis.speak(utterance);
      } catch {
        setIsSpeaking(false);
        isSpeakingRef.current = false;
        if (onEnd) onEnd();
      }
    },
    [isTtsEnabled]
  );

  const processSpeechQueue = useCallback(() => {
    if (speechQueueRef.current.length === 0 || isSpeakingRef.current) return;
    const next = speechQueueRef.current.shift();
    if (next) {
      speakMessage(next.text, next.isUser, () => {
        processSpeechQueue();
      });
    }
  }, [speakMessage]);

  const queueSpeech = useCallback(
    (text: string, isUser = false) => {
      speechQueueRef.current.push({ text, isUser });
      processSpeechQueue();
    },
    [processSpeechQueue]
  );

  useEffect(() => {
    if (isOpen && !hasSpokenWelcomeRef.current) {
      hasSpokenWelcomeRef.current = true;
      const initialText = messages[0]?.text || initialWelcomeMessage.text;
      queueSpeech(initialText, false);
    }
  }, [isOpen, messages, initialWelcomeMessage.text, queueSpeech]);

  useEffect(() => {
    if (!isOpen && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      isSpeakingRef.current = false;
      speechQueueRef.current = [];
    }
  }, [isOpen]);

  /* =========================================================================
     COPY MESSAGE UTILITY
     ========================================================================= */
  const handleCopyMessage = useCallback(
    async (msgId: string, text: string) => {
      playClick();
      const copied = await copyTextToClipboard(text);
      if (!copied) {
        toast.error('Failed to copy text.');
        return;
      }
      setCopiedMessageId(msgId);
      toast.success('Copied to clipboard!');
      setTimeout(() => setCopiedMessageId(null), 2000);
    },
    [playClick],
  );

  const handleFeedback = useCallback(
    (message: ChatMessage, rating: 'up' | 'down') => {
      playClick();
      setMessages((previous) =>
        previous.map((item) => (item.id === message.id ? { ...item, feedback: rating } : item)),
      );
      void analyticsAPI.track('chatbot_interaction', {
        action: 'feedback',
        rating,
        category: message.category ?? 'general',
        message: stripMarkdown(message.text).slice(0, 180),
      });
      toast.success(
        rating === 'up' ? 'Thanks! Glad it helped.' : 'Thanks. I will use this to improve.',
      );
    },
    [playClick],
  );

  /**
   * Re-runs the previous user turn and replaces the latest assistant reply.
   * Only offered outside the guided lead flow, where replaying a turn would
   * advance the state machine twice.
   */
  const handleRegenerate = useCallback(() => {
    if (isTyping || isSubmitting || inFlightRef.current) return;
    if (conversationState !== 'idle_chat' && conversationState !== 'completed') return;

    const lastBot = [...messages].reverse().find((message) => !message.isUser && !message.isError);
    if (!lastBot) return;
    const botIndex = messages.findIndex((message) => message.id === lastBot.id);
    const previousUser = [...messages.slice(0, botIndex)]
      .reverse()
      .find((message) => message.isUser);
    if (!previousUser) return;

    playClick();
    setMessages((previous) => previous.filter((message) => message.id !== lastBot.id));
    setIsTyping(true);
    inFlightRef.current = true;

    replyTimerRef.current = setTimeout(async () => {
      try {
        await handleBotResponseRef.current?.(previousUser.text);
      } finally {
        setIsTyping(false);
        inFlightRef.current = false;
      }
    }, isBudgetDevice ? 120 : 260);
  }, [conversationState, isBudgetDevice, isSubmitting, isTyping, messages, playClick]);

  const transcriptText = useMemo(
    () =>
      messages
        .map(
          (message) =>
            `${message.isUser ? 'You' : botName} · ${new Date(message.timestamp).toLocaleString()}\n${stripMarkdown(message.text)}`,
        )
        .join('\n\n'),
    [botName, messages],
  );

  const handleCopyTranscript = useCallback(async () => {
    playClick();
    const copied = await copyTextToClipboard(transcriptText);
    if (copied) toast.success('Conversation copied.');
    else toast.error('Could not copy the conversation.');
    setIsMenuOpen(false);
  }, [playClick, transcriptText]);

  const handleDownloadTranscript = useCallback(() => {
    playClick();
    try {
      const blob = new Blob([transcriptText], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = `portfolio-chat-${new Date().toISOString().slice(0, 10)}.txt`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success('Conversation downloaded.');
    } catch {
      toast.error('Could not download the conversation.');
    }
    setIsMenuOpen(false);
  }, [playClick, transcriptText]);

  /* =========================================================================
     INQUIRY & LEAD SUBMISSION
     ========================================================================= */
  const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  const submitProjectInquiry = async (finalDetails: ProjectLeadDetails) => {
    setIsSubmitting(true);
    try {
      const response = await chatbotAPI.submitLead({
        name: finalDetails.clientName || finalDetails.companyName || 'Portfolio Visitor',
        email: finalDetails.contactEmail,
        phone: finalDetails.phone || undefined,
        projectType: finalDetails.projectType || finalDetails.positionTitle || 'General Inquiry',
        budget: finalDetails.budget || 'Flexible',
        timeline: finalDetails.timeline || 'Flexible',
        requirements: [
          finalDetails.clientType ? `Client Type: ${finalDetails.clientType}` : null,
          finalDetails.companyName ? `Company: ${finalDetails.companyName}` : null,
          finalDetails.positionTitle ? `Role: ${finalDetails.positionTitle}` : null,
          finalDetails.requirements || 'Inquiry initiated via AI Portfolio Assistant.',
        ]
          .filter(Boolean)
          .join('\n'),
      });

      playSuccess();
      const successMsg =
        response?.message ||
        `Your project inquiry has been received by ${ownerName}! Expect a reply at **${finalDetails.contactEmail}** shortly.`;

      const actions: NonNullable<ChatMessage['actions']> = [
        ...(whatsappUrl ? [{ label: 'WhatsApp Direct', actionType: 'whatsapp' as const }] : []),
        { label: 'Explore Projects', actionType: 'projects' },
        ...(resumeUrl ? [{ label: 'Download CV', actionType: 'cv' as const }] : []),
      ];

      const botMessage: ChatMessage = {
        id: uuidv4(),
        text: successMsg,
        isUser: false,
        timestamp: new Date(),
        suggestions: ['Start a new inquiry', 'View Portfolio Projects'],
        actions,
      };

      setMessages((prev) => [...prev, botMessage]);
      queueSpeech(successMsg, false);
      setConversationState('completed');
    } catch (err) {
      const errMsg =
        err instanceof Error
          ? `Could not submit inquiry right now (${err.message}). Please try again or use the Contact section.`
          : 'Could not submit inquiry right now. Please try again via the Contact form.';
      const actions: NonNullable<ChatMessage['actions']> = [
        ...(whatsappUrl ? [{ label: 'Open WhatsApp Chat', actionType: 'whatsapp' as const }] : []),
        ...(ownerEmail ? [{ label: 'Send Email', actionType: 'email' as const }] : []),
      ];
      const botMessage: ChatMessage = {
        id: uuidv4(),
        text: errMsg,
        isUser: false,
        timestamp: new Date(),
        isError: true,
        actions,
      };
      setMessages((prev) => [...prev, botMessage]);
      queueSpeech(errMsg, false);
    } finally {
      setIsSubmitting(false);
    }
  };

  /* =========================================================================
     ACTION CARD DISPATCHER
     ========================================================================= */
  const sendMsgRef = useRef<((text: string) => Promise<void>) | null>(null);

  const handleActionClick = useCallback(
    (action: { label: string; actionType: string; url?: string }) => {
      playClick();
      switch (action.actionType) {
        case 'whatsapp':
          if (whatsappUrl) {
            window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
          } else {
            toast.error('WhatsApp link is not configured in profile yet.');
          }
          break;
        case 'email':
          if (ownerEmail) {
            window.location.href = `mailto:${ownerEmail}?subject=Project%20Inquiry%20from%20Portfolio`;
          } else {
            toast.error('Email address is not configured in profile yet.');
          }
          break;
        case 'cv':
          if (resumeUrl) {
            window.open(resumeUrl, '_blank', 'noopener,noreferrer');
          } else {
            toast.error('Resume / CV URL is not published yet.');
          }
          break;
        case 'projects': {
          const el = document.getElementById('projects');
          if (el) {
            el.scrollIntoView({ behavior: 'smooth' });
            if (isMobile) setIsMinimized(true);
          }
          break;
        }
        case 'inquiry':
          setConversationState('collecting_client_type');
          void sendMsgRef.current?.('I want to start a project inquiry');
          break;
        case 'section':
          if (action.url) {
            document.getElementById(action.url)?.scrollIntoView({ behavior: 'smooth' });
            if (isMobile) setIsOpen(false);
          }
          break;
        case 'link':
          if (action.url) window.open(action.url, '_blank', 'noopener,noreferrer');
          break;
      }
    },
    [playClick, isMobile, whatsappUrl, ownerEmail, resumeUrl],
  );

  /* =========================================================================
     DATABASE-GROUNDED AI & CONVERSATION STATE MACHINE
     ========================================================================= */
  const handleBotResponse = async (userText: string) => {
    const text = userText.trim();
    const lower = text.toLowerCase();

    if (lower === 'restart' || lower === 'reset' || lower === 'start over' || lower === 'start a new inquiry') {
      handleResetChat();
      return;
    }

    if (lower.includes('whatsapp') || lower.includes('phone') || lower.includes('call')) {
      const reply = whatsappUrl || ownerPhone || ownerEmail
        ? `Direct contact channels for **${ownerName}**:${ownerPhone ? `\n\n📱 Phone / WhatsApp: **${ownerPhone}**` : ''}${ownerEmail ? `\n✉️ Email: **${ownerEmail}**` : ''}`
        : 'Direct phone/WhatsApp is not published — please submit your inquiry through this chat or the Contact form.';

      const actions: NonNullable<ChatMessage['actions']> = [
        ...(whatsappUrl ? [{ label: 'Open WhatsApp', actionType: 'whatsapp' as const }] : []),
        ...(ownerEmail ? [{ label: 'Send Email', actionType: 'email' as const }] : []),
      ];

      const botMsg: ChatMessage = {
        id: uuidv4(),
        text: reply,
        isUser: false,
        timestamp: new Date(),
        suggestions: ['Start Project Inquiry', 'View Projects'],
        actions,
      };
      setMessages((prev) => [...prev, botMsg]);
      queueSpeech(reply, false);
      return;
    }

    // Guided State Machine
    if (conversationState !== 'idle_chat' && conversationState !== 'completed') {
      let nextState: ConversationState = conversationState;
      let botReply = '';
      let suggestions: string[] = [];

      switch (conversationState) {
        case 'collecting_client_type':
          if (lower.includes('company') || lower.includes('business') || lower.includes('hire') || lower.includes('organization') || lower.includes('team')) {
            setProjectDetails((prev) => ({ ...prev, clientType: 'company' }));
            nextState = 'collecting_company_name';
            botReply = "🏢 Excellent! What is the **name of your company or organization**?";
            suggestions = ['Google', 'Tech Startup', 'Consulting Firm', 'Enter Company Name'];
          } else {
            setProjectDetails((prev) => ({ ...prev, clientType: 'individual' }));
            nextState = 'collecting_name';
            botReply = "👋 Wonderful! What is **your name**?";
            suggestions = ['Enter your name'];
          }
          break;

        case 'collecting_company_name':
          if (text.length < 2) {
            botReply = "Please enter a valid company name (at least 2 characters):";
          } else {
            setProjectDetails((prev) => ({ ...prev, companyName: text }));
            nextState = 'collecting_position_title';
            botReply = `Great to connect with **${text}**! What role or project scope are you looking to fill?`;
            suggestions = ['Senior Full Stack Engineer', 'AI/ML Specialist', 'Frontend Engineer (React)', 'Mobile App Dev (Flutter)'];
          }
          break;

        case 'collecting_name':
          if (text.length < 2) {
            botReply = "Please enter your name (at least 2 characters):";
          } else {
            setProjectDetails((prev) => ({ ...prev, clientName: text }));
            nextState = 'collecting_project_type';
            botReply = `Nice to meet you, **${text}**! What type of project are you looking to build?`;
            suggestions = ['Full Stack Web Application', 'AI/ML Custom Solution', 'Mobile App (Flutter iOS/Android)', 'Interactive 3D / WebGL'];
          }
          break;

        case 'collecting_position_title':
          setProjectDetails((prev) => ({ ...prev, positionTitle: text }));
          nextState = 'collecting_budget';
          botReply = `Got it! What is the **estimated budget or compensation range** for this engagement?`;
          suggestions = ['$800 - $1,500', '$1,500 - $3,000', '$3,000 - $5,000+', 'Hourly / Retainer'];
          break;

        case 'collecting_project_type':
          setProjectDetails((prev) => ({ ...prev, projectType: text }));
          nextState = 'collecting_budget';
          botReply = `A **${text}** project sounds fantastic! What is your estimated budget for this build?`;
          suggestions = ['$800 - $1,500', '$1,500 - $3,000', '$3,000 - $5,000+', 'Flexible'];
          break;

        case 'collecting_budget':
          setProjectDetails((prev) => ({ ...prev, budget: text }));
          nextState = 'collecting_timeline';
          botReply = `Thank you! What is your **target timeline** for completion or kickoff?`;
          suggestions = ['Immediate (1-2 weeks)', '1 month', '2-3 months', 'Flexible / Ongoing'];
          break;

        case 'collecting_timeline':
          setProjectDetails((prev) => ({ ...prev, timeline: text }));
          nextState = 'collecting_requirements';
          botReply = `Understood. Please provide a **brief summary of the key features, goals, or tech stack requirements**:`;
          suggestions = ['Modern Full Stack (Next.js + Node + DB)', 'AI Integration & Analytics', 'End-to-End MVP from scratch'];
          break;

        case 'collecting_requirements':
          setProjectDetails((prev) => ({ ...prev, requirements: text }));
          nextState = 'collecting_contact';
          botReply = `Almost finished! What is the **best email address** for ${ownerName} to follow up with you?`;
          break;

        case 'collecting_contact':
          if (!isValidEmail(text) && !text.includes('@')) {
            botReply = `Please provide a valid email address (e.g., name@domain.com) so ${ownerName} can reply:`;
          } else {
            const updated = { ...projectDetails, contactEmail: text };
            setProjectDetails(updated);
            await submitProjectInquiry(updated);
            return;
          }
          break;
      }

      setConversationState(nextState);
      const botMsg: ChatMessage = {
        id: uuidv4(),
        text: botReply,
        isUser: false,
        timestamp: new Date(),
        suggestions,
      };
      setMessages((prev) => [...prev, botMsg]);
      queueSpeech(botReply, false);
      return;
    }

    // Trigger Guided Inquiry
    if (
      lower.includes('hire') ||
      lower.includes('start a project') ||
      lower.includes('project inquiry') ||
      lower.includes('work together') ||
      lower.includes('quote') ||
      lower.includes('proposal') ||
      lower.includes('estimate')
    ) {
      setConversationState('collecting_client_type');
      const reply = `I would be glad to connect you with **${ownerName}**! Are you reaching out on behalf of a **Company / Business** or as an **Individual / Startup**?`;
      const botMsg: ChatMessage = {
        id: uuidv4(),
        text: reply,
        isUser: false,
        timestamp: new Date(),
        suggestions: ['Company / Organization', 'Individual / Startup'],
      };
      setMessages((prev) => [...prev, botMsg]);
      queueSpeech(reply, false);
      return;
    }

    // Query Live Supabase Edge Function (`chatbot-ask`)
    try {
      setBackendStatus('checking');
      const conversationHistory = messages.slice(-6).map((m) => ({
        role: m.isUser ? 'user' : 'assistant',
        content: m.text,
      }));

      const res = await withTimeout(
        chatbotAPI.ask(text, conversationHistory, chatSessionId),
        25_000,
        'Assistant request',
      );
      setBackendStatus('online');

      const botMsg: ChatMessage = {
        id: uuidv4(),
        text: res.reply,
        isUser: false,
        timestamp: new Date(),
        category: res.category,
        suggestions:
          res.suggestions && res.suggestions.length > 0
            ? res.suggestions
            : ['What projects have you built?', 'Start a project inquiry'],
        actions: buildContextActions(res.category, { whatsappUrl, ownerEmail, resumeUrl }),
      };
      setMessages((prev) => [...prev, botMsg]);
      queueSpeech(res.reply, false);
    } catch (err) {
      setBackendStatus('offline');
      const errorText =
        err instanceof Error
          ? `Unable to reach the assistant backend (${err.message}). You can still start a project inquiry below or use the Contact form.`
          : 'Unable to reach the assistant service right now. Please try again in a moment.';
      const botMsg: ChatMessage = {
        id: uuidv4(),
        text: errorText,
        isUser: false,
        timestamp: new Date(),
        isError: true,
        retryText: text,
        suggestions: ['Start a project inquiry'],
        actions: [
          { label: 'Start Project Inquiry', actionType: 'inquiry' },
          ...(whatsappUrl ? [{ label: 'WhatsApp Direct', actionType: 'whatsapp' as const }] : []),
          ...(ownerEmail ? [{ label: 'Send Email', actionType: 'email' as const }] : []),
        ],
      };
      setMessages((prev) => [...prev, botMsg]);
      queueSpeech(errorText, false);
    }
  };

  // Keep latest handlers in refs to stabilize callbacks
  handleBotResponseRef.current = handleBotResponse;

  /* =========================================================================
     SEND MESSAGE HANDLER
     ========================================================================= */
  const handleSendMessage = useCallback(async (textToSend: string) => {
    // `isTyping` lives in render state, so two rapid Enter presses could both
    // pass the check before React re-rendered. The ref closes that race.
    if (!textToSend || !textToSend.trim() || isTyping || isSubmitting || inFlightRef.current) {
      return;
    }
    inFlightRef.current = true;

    playClick();

    const userMessage: ChatMessage = {
      id: uuidv4(),
      text: textToSend.trim(),
      isUser: true,
      timestamp: new Date(),
    };

    setMessages((prev) => [...prev, userMessage]);
    setIsTyping(true);

    replyTimerRef.current = setTimeout(async () => {
      try {
        await handleBotResponseRef.current?.(textToSend.trim());
      } finally {
        setIsTyping(false);
        inFlightRef.current = false;
      }
    }, isBudgetDevice ? 180 : 550 + Math.random() * 250);
  }, [isTyping, isSubmitting, playClick, isBudgetDevice]);

  sendMsgRef.current = handleSendMessage;

  /* =========================================================================
     GLOBAL EVENT LISTENERS
     ========================================================================= */
  useEffect(() => {
    const handleOpenChat = (e?: Event) => {
      setIsOpen(true);
      setIsMinimized(false);
      vibrate(12);
      playClick();
      const customEvent = e as CustomEvent<{ query?: string }> | undefined;
      if (customEvent?.detail?.query) {
        setTimeout(() => {
          handleSendMessage(customEvent.detail.query!);
        }, 300);
      }
    };

    const handleCloseChat = () => {
      setIsOpen(false);
    };

    const handleToggleChat = () => {
      setIsOpen((prev) => !prev);
      if (isMinimized) setIsMinimized(false);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('open-chatbot', handleOpenChat);
    window.addEventListener('close-chatbot', handleCloseChat);
    window.addEventListener('toggle-chatbot', handleToggleChat);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.removeEventListener('open-chatbot', handleOpenChat);
      window.removeEventListener('close-chatbot', handleCloseChat);
      window.removeEventListener('toggle-chatbot', handleToggleChat);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, isMinimized, handleSendMessage, playClick, vibrate]);

  // Reset Conversation
  const handleResetChat = useCallback(() => {
    playClick();
    setIsMenuOpen(false);
    if (replyTimerRef.current) {
      clearTimeout(replyTimerRef.current);
      replyTimerRef.current = null;
    }
    inFlightRef.current = false;
    setIsTyping(false);
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
    isSpeakingRef.current = false;
    speechQueueRef.current = [];
    hasSpokenWelcomeRef.current = false;
    setConversationState('idle_chat');
    setProjectDetails({});
    setMessageWindow(40);
    setUnreadCount(0);
    setIsNearBottom(true);

    // A restarted conversation is a new backend session, not a continuation.
    const nextSessionId = uuidv4();
    setChatSessionId(nextSessionId);
    try {
      localStorage.setItem('portfolio_chat_session_id', nextSessionId);
    } catch {
      // Session id persistence is best-effort.
    }

    const freshMsg: ChatMessage = {
      id: 'welcome-msg-reset',
      text: "👋 Conversation refreshed! How can **Muhammad Ahmad's AI Assistant** help turn your ideas into production reality?",
      isUser: false,
      timestamp: new Date(),
      suggestions: [
        '🚀 What projects have you built?',
        '🧠 Tell me about your AI/ML skills',
        '💼 I want to hire Muhammad',
        '💰 What are your rates & services?',
      ],
      actions: [
        { label: '💼 Start Project Inquiry', actionType: 'inquiry' },
        { label: '📄 Download CV', actionType: 'cv' },
      ],
    };

    setMessages([freshMsg]);
    queueSpeech(freshMsg.text, false);
    try {
      localStorage.removeItem('chatMessages');
      localStorage.removeItem('conversationState');
      localStorage.removeItem('projectDetails');
    } catch {
      // Ignore localStorage cleanup errors.
    }
    toast.success('Chat restarted');
  }, [playClick, queueSpeech]);

  // Step Progress Calculation
  const stepProgress = useMemo(() => {
    switch (conversationState) {
      case 'collecting_client_type':
        return { current: 1, total: 5, label: 'Client Type' };
      case 'collecting_name':
      case 'collecting_company_name':
        return { current: 2, total: 5, label: 'Name / Organization' };
      case 'collecting_project_type':
      case 'collecting_position_title':
        return { current: 3, total: 5, label: 'Scope / Project Type' };
      case 'collecting_budget':
      case 'collecting_timeline':
        return { current: 4, total: 5, label: 'Budget & Timeline' };
      case 'collecting_requirements':
      case 'collecting_contact':
        return { current: 5, total: 5, label: 'Contact Details' };
      default:
        return null;
    }
  }, [conversationState]);

  // The CMS can pause the assistant entirely; mounting nothing is the honest UI.
  const isChatEnabled = botConfig?.enabled !== false;
  const lastBotMessage = useMemo(
    () => [...messages].reverse().find((message) => !message.isUser),
    [messages],
  );
  // Contextual chips: follow-ups from the latest reply first, then CMS prompts.
  const quickPrompts = useMemo(() => {
    const merged = [
      ...(lastBotMessage?.suggestions ?? []),
      ...(botConfig?.suggested_prompts ?? []),
      'What projects have you built?',
      'What are your rates?',
      'Are you available for hire?',
      'How can I contact you?',
    ];
    return Array.from(
      new Set(merged.filter((item): item is string => Boolean(item && item.trim()))),
    ).slice(0, 6);
  }, [lastBotMessage, botConfig?.suggested_prompts]);
  const liveAnnouncement = isTyping
    ? 'Assistant is typing a reply'
    : lastBotMessage
      ? stripMarkdown(lastBotMessage.text).slice(0, 320)
      : '';

  if (!isChatEnabled) return null;

  return (
    <>
      {/* =========================================================================
          PERMANENT FLOATING TRIGGER BUTTON
          ========================================================================= */}
      <div
        className="fixed bottom-4 sm:bottom-6 right-4 sm:right-6 z-[90] flex items-center gap-2 pointer-events-auto"
        style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
      >
        <motion.button
          variants={buttonVariants}
          whileHover="hover"
          whileTap="tap"
          onClick={() => {
            vibrate(15);
            playClick();
            setIsOpen(!isOpen);
            if (isMinimized) setIsMinimized(false);
          }}
          onMouseEnter={playHover}
          className="relative group p-3.5 sm:p-4 rounded-full bg-gradient-to-tr from-blue-600 via-indigo-600 to-purple-600 text-white shadow-2xl shadow-blue-500/40 border border-white/30 backdrop-blur-md focus:outline-none focus:ring-4 focus:ring-blue-500/40 transition-all cursor-pointer select-none touch-manipulation"
          aria-label={isOpen ? 'Close AI Assistant' : 'Open AI Assistant'}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
        >
          {/* Animated Glow Aura */}
          <span
            className={`absolute -inset-1.5 rounded-full bg-gradient-to-r from-blue-500 via-indigo-500 to-purple-600 opacity-70 blur-md group-hover:opacity-100 transition duration-300 pointer-events-none ${!isOpen ? 'animate-pulse' : ''
              }`}
          />

          <div className="relative flex items-center justify-center">
            {isOpen ? <X className="w-5 h-5 sm:w-6 sm:h-6" /> : <Bot className="w-5 h-5 sm:w-6 sm:h-6" />}
          </div>

          {/* Live connection beacon: amber when the assistant is unreachable. */}
          {!isOpen && (
            <span className="absolute right-0 top-0 flex h-3.5 w-3.5 sm:h-4 sm:w-4">
              <span
                className={cn(
                  'absolute inline-flex h-full w-full animate-ping rounded-full opacity-75',
                  backendStatus === 'offline' ? 'bg-amber-400' : 'bg-emerald-400',
                )}
              />
              <span
                className={cn(
                  'relative inline-flex h-3.5 w-3.5 rounded-full border-2 border-white dark:border-gray-900 sm:h-4 sm:w-4',
                  backendStatus === 'offline' ? 'bg-amber-500' : 'bg-emerald-500',
                )}
              />
            </span>
          )}

          {/* Desktop Hover Tooltip */}
          {!isOpen && !isMobile && (
            <span className="absolute right-full mr-3 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-xl bg-gray-900/95 text-white text-xs font-semibold whitespace-nowrap shadow-xl border border-gray-700/60 opacity-0 group-hover:opacity-100 pointer-events-none transition-all duration-200">
              💬 Chat with AI Assistant
            </span>
          )}
        </motion.button>
      </div>

      {/* =========================================================================
          MOBILE BACKDROP BLUR OVERLAY
          ========================================================================= */}
      <AnimatePresence>
        {isOpen && isMobile && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-[94] bg-black/60 backdrop-blur-sm lg:hidden"
            aria-hidden="true"
          />
        )}
      </AnimatePresence>

      {/* =========================================================================
          MAIN CHAT MODAL WINDOW
          ========================================================================= */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            ref={chatDialogRef}
            variants={activeContainerVariants}
            initial="hidden"
            animate="visible"
            exit="exit"
            style={{ willChange: 'transform, opacity' }}
            className={`fixed z-[95] transition-all duration-300 flex flex-col overflow-hidden text-gray-900 dark:text-white bg-white/95 dark:bg-gray-950/95 backdrop-blur-2xl border border-gray-200/80 dark:border-gray-800/80 shadow-2xl ${isMobile
                ? 'inset-x-2 bottom-2 top-2 h-[calc(100dvh-16px)] max-h-[var(--chat-vh,820px)] rounded-2xl sm:rounded-3xl pb-[env(safe-area-inset-bottom,0px)]'
                : isFullscreen
                  ? 'inset-4 sm:inset-8 rounded-3xl'
                  : isMinimized
                    ? 'bottom-20 right-4 sm:right-6 w-[calc(100vw-32px)] max-w-[340px] sm:w-[380px] sm:max-w-none h-auto rounded-2xl shadow-xl'
                    : 'bottom-20 right-4 sm:right-6 w-[calc(100vw-32px)] sm:w-[540px] md:w-[840px] lg:w-[940px] h-[86vh] max-h-[740px] rounded-3xl'
              }`}
            role="dialog"
            aria-modal={isMobile ? 'true' : undefined}
            aria-labelledby="chatbot-title"
          >
            {/* Screen-reader-only live region for new replies and typing state */}
            <div aria-live="polite" aria-atomic="true" className="sr-only">
              {liveAnnouncement}
            </div>
            {/* Mobile Drag Indicator Bar */}
            {isMobile && (
              <div
                onTouchStart={handleSheetTouchStart}
                onTouchEnd={handleSheetTouchEnd}
                className="flex w-full touch-none select-none justify-center bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 pb-1 pt-2"
                role="presentation"
              >
                <div className="h-1 w-10 rounded-full bg-white/40" />
              </div>
            )}

            {/* Header */}
            <div className="relative shrink-0 select-none bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-700 px-3.5 py-2.5 text-white shadow-md sm:px-4 sm:py-3">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                  <div className="relative shrink-0">
                    <div className="relative flex h-8 w-8 items-center justify-center overflow-hidden rounded-2xl border border-white/30 bg-white/20 shadow-inner backdrop-blur-md sm:h-9 sm:w-9">
                      <Bot className="h-4 w-4 text-white sm:h-5 sm:w-5" />
                      {isSpeaking && (
                        <span
                          aria-hidden
                          className="absolute inset-0 rounded-2xl ring-2 ring-emerald-300/60"
                        />
                      )}
                    </div>
                    {isSpeaking && (
                      <span className="absolute -bottom-1.5 left-1/2 flex -translate-x-1/2 items-end gap-[2px]">
                        {[0, 1, 2, 3].map((bar) => (
                          <motion.span
                            key={bar}
                            className="w-[2px] rounded-full bg-emerald-300"
                            animate={{ height: [4, 10, 5, 8, 4] }}
                            transition={{
                              duration: 0.9,
                              repeat: Infinity,
                              delay: bar * 0.12,
                              ease: 'easeInOut',
                            }}
                          />
                        ))}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 truncate text-xs font-bold sm:text-sm md:text-base">
                      <span id="chatbot-title" className="truncate">
                        {botName}
                      </span>
                      <span
                        className={cn(
                          'shrink-0 rounded-full border px-1.5 py-0.5 text-[8px] font-extrabold uppercase sm:text-[9px]',
                          backendStatus === 'offline'
                            ? 'border-amber-300/40 bg-amber-300/20 text-amber-100'
                            : backendStatus === 'checking'
                              ? 'border-sky-300/40 bg-sky-300/20 text-sky-100'
                              : 'border-emerald-400/30 bg-emerald-400/20 text-emerald-300',
                        )}
                      >
                        {backendStatus === 'offline'
                          ? 'Offline'
                          : backendStatus === 'checking'
                            ? 'Thinking'
                            : 'Live'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 truncate text-[10px] font-medium text-blue-100/90 sm:text-[11px]">
                      {isSpeaking ? (
                        <span className="flex items-center gap-1 truncate text-emerald-200">
                          <Headphones className="h-3 w-3 shrink-0 animate-pulse" />
                          Speaking & animating…
                        </span>
                      ) : isTyping ? (
                        <span className="flex items-center gap-1 truncate text-sky-100">
                          <Loader2 className="h-3 w-3 shrink-0 animate-spin" />
                          Thinking…
                        </span>
                      ) : (
                        <span className="truncate">
                          {profile?.titles?.[0] || 'Portfolio Assistant'}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Action Buttons in Header */}
                <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
                  {ttsSupported && voiceAllowed && (
                    <button
                      onClick={() => {
                        playClick();
                        setIsTtsEnabled(!isTtsEnabled);
                        if (isTtsEnabled) {
                          window.speechSynthesis?.cancel();
                          setIsSpeaking(false);
                          isSpeakingRef.current = false;
                        }
                      }}
                      title={isTtsEnabled ? 'Mute AI Voice' : 'Enable AI Voice'}
                      type="button"
                      className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all cursor-pointer touch-manipulation sm:h-auto sm:w-auto sm:p-2 ${
                        isTtsEnabled
                          ? 'bg-white/25 text-white shadow-inner'
                          : 'text-blue-200 hover:bg-white/20'
                      }`}
                      aria-label="Toggle Voice"
                      aria-pressed={isTtsEnabled}
                    >
                      {isTtsEnabled ? (
                        <Volume2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      ) : (
                        <VolumeX className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                      )}
                    </button>
                  )}

                  {/* Overflow menu: transcript + restart */}
                  <div ref={menuRef} className="relative">
                    <button
                      type="button"
                      aria-label="Assistant options"
                      aria-haspopup="menu"
                      aria-expanded={isMenuOpen}
                      onClick={() => {
                        playClick();
                        setIsMenuOpen((open) => !open);
                      }}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-blue-200 transition-all hover:bg-white/20 hover:text-white sm:h-auto sm:w-auto sm:p-2"
                    >
                      <MoreVertical className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </button>

                    <AnimatePresence>
                      {isMenuOpen && (
                        <motion.div
                          role="menu"
                          initial={{ opacity: 0, y: -6, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: -6, scale: 0.97 }}
                          transition={{ duration: 0.16 }}
                          className="absolute right-0 top-full z-[60] mt-1.5 w-48 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 text-gray-700 shadow-2xl dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200"
                        >
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleCopyTranscript}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-800"
                          >
                            <Copy className="h-3.5 w-3.5 text-blue-500" /> Copy transcript
                          </button>
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleDownloadTranscript}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold hover:bg-gray-100 dark:hover:bg-gray-800"
                          >
                            <Download className="h-3.5 w-3.5 text-emerald-500" /> Download .txt
                          </button>
                          <div className="my-1 h-px bg-gray-100 dark:bg-gray-800" />
                          <button
                            type="button"
                            role="menuitem"
                            onClick={handleResetChat}
                            className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/40"
                          >
                            <RefreshCw className="h-3.5 w-3.5" /> Restart conversation
                          </button>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>

                  {whatsappUrl && (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`WhatsApp ${ownerName}`}
                      className="flex h-9 w-9 items-center justify-center rounded-xl text-blue-200 transition-all hover:bg-white/20 hover:text-white touch-manipulation sm:h-auto sm:w-auto sm:p-2"
                      aria-label={`WhatsApp ${ownerName}`}
                    >
                      <Phone className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                    </a>
                  )}

                  {!isMobile && (
                    <button
                      onClick={() => {
                        playClick();
                        setIsFullscreen(!isFullscreen);
                        if (isMinimized) setIsMinimized(false);
                      }}
                      title={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
                      type="button"
                      className="rounded-xl p-1.5 text-blue-200 transition-all hover:bg-white/20 hover:text-white cursor-pointer sm:p-2"
                      aria-label="Toggle Fullscreen"
                    >
                      {isFullscreen ? (
                        <Minimize2 className="h-4 w-4" />
                      ) : (
                        <Maximize2 className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  {!isMobile && (
                    <button
                      onClick={() => {
                        playClick();
                        setIsMinimized(!isMinimized);
                      }}
                      title={isMinimized ? 'Expand Chat' : 'Minimize Chat'}
                      type="button"
                      className="rounded-xl p-1.5 text-blue-200 transition-all hover:bg-white/20 hover:text-white cursor-pointer sm:p-2"
                      aria-label={isMinimized ? 'Expand' : 'Minimize'}
                    >
                      {isMinimized ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>
                  )}

                  <button
                    data-chat-close
                    onClick={() => {
                      playClick();
                      setIsOpen(false);
                    }}
                    title="Close Assistant"
                    type="button"
                    className="flex h-9 w-9 items-center justify-center rounded-xl text-blue-200 transition-all hover:bg-white/20 hover:text-white cursor-pointer touch-manipulation sm:h-auto sm:w-auto sm:p-2"
                    aria-label="Close Assistant"
                  >
                    <X className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </button>
                </div>
              </div>

              {/* Minimized preview keeps the collapsed bar useful. */}
              {isMinimized && (
                <div className="mt-2 flex items-center gap-2 border-t border-white/15 pt-2 text-[11px] text-blue-100">
                  <Bot className="h-3 w-3 shrink-0" />
                  <span className="truncate">
                    {lastBotMessage ? stripMarkdown(lastBotMessage.text) : 'Assistant ready'}
                  </span>
                </div>
              )}
            </div>

            {/* Modal Body */}
            {!isMinimized && (
              <div className="flex-1 min-h-0 flex flex-col md:flex-row overflow-hidden relative">
                {/* 3D AVATAR STAGE */}
                <div
                  className={`relative transition-all duration-300 ${isMobile
                      ? mobileAvatarMode === 'hidden'
                        ? 'hidden'
                        : mobileAvatarMode === 'compact'
                          ? 'h-[110px] w-full shrink-0'
                          : 'h-[240px] w-full shrink-0'
                      : 'w-[40%] lg:w-[38%] h-full shrink-0'
                    } bg-gradient-to-b from-blue-50/60 via-indigo-50/30 to-purple-50/40 dark:from-gray-900/90 dark:via-gray-950/80 dark:to-gray-950 border-b md:border-b-0 md:border-r border-gray-200/70 dark:border-gray-800/70 flex flex-col items-center justify-between overflow-hidden`}
                >
                  {/* WebGL Canvas Container */}
                  <div
                    ref={canvasContainerRef}
                    className="w-full h-full relative cursor-grab active:cursor-grabbing select-none block"
                    style={{ width: '100%', height: '100%', display: 'block' }}
                  >
                    {enable3D ? (
                      <Canvas
                        frameloop={isMobile && mobileAvatarMode === 'hidden' ? 'never' : 'always'}
                      camera={{ position: [0, 0.35, 3.6], fov: isMobile ? (mobileAvatarMode === 'compact' ? 58 : 50) : 46 }}
                      gl={{
                        antialias: true,
                        powerPreference: 'high-performance',
                        alpha: true,
                        toneMapping: THREE.ACESFilmicToneMapping,
                        toneMappingExposure: 1.15,
                      }}
                      dpr={[1, Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 2, 2)]}
                      className="w-full h-full block"
                      style={{ width: '100%', height: '100%', display: 'block' }}
                      onCreated={({ gl, camera, size }) => {
                        gl.setPixelRatio(Math.min(typeof window !== 'undefined' ? window.devicePixelRatio : 2, 2));
                        gl.setSize(size.width, size.height, false);
                        if (camera instanceof THREE.PerspectiveCamera) {
                          camera.aspect = size.width / size.height;
                          camera.updateProjectionMatrix();
                        }
                      }}
                    >
                      <CanvasResizeController containerRef={canvasContainerRef} />
                      <ambientLight intensity={theme === 'dark' ? 0.85 : 1.05} />
                      <directionalLight
                        position={[4, 6, 5]}
                        intensity={theme === 'dark' ? 1.6 : 1.8}
                        castShadow={false}
                      />
                      <pointLight
                        position={[-3, 2, 2]}
                        intensity={1.4}
                        color={theme === 'dark' ? '#3b82f6' : '#60a5fa'}
                      />
                      <pointLight
                        position={[3, -1, 2]}
                        intensity={1.2}
                        color={theme === 'dark' ? '#a855f7' : '#c084fc'}
                      />

                      <Suspense fallback={<AvatarFallback theme={theme} />}>
                        <ErrorBoundary fallback={<AvatarFallback theme={theme} />}>
                          <AvatarModel isSpeaking={isSpeaking} theme={theme} isMobile={isMobile} />
                          <OrbitControls
                            enablePan={false}
                            enableZoom={false}
                            minPolarAngle={Math.PI / 2.3}
                            maxPolarAngle={Math.PI / 1.8}
                            minAzimuthAngle={-Math.PI / 5}
                            maxAzimuthAngle={Math.PI / 5}
                            enableDamping
                            dampingFactor={0.08}
                          />
                          <Preload all />
                        </ErrorBoundary>
                      </Suspense>
                      </Canvas>
                    ) : (
                      <div className="flex h-full w-full flex-col items-center justify-center gap-3 bg-gradient-to-br from-blue-500/10 via-purple-500/5 to-cyan-500/10 px-4">
                        <div className="relative flex h-24 w-24 items-center justify-center rounded-full border border-blue-500/30 bg-white/70 shadow-lg dark:bg-gray-900/70">
                          <span aria-hidden className="absolute inset-0 rounded-full border border-blue-400/20" />
                          <Bot className="h-10 w-10 text-blue-500" />
                          <span className="absolute -bottom-1 rounded-full bg-blue-600 px-2 py-0.5 text-[8px] font-black uppercase tracking-wide text-white">
                            Lite
                          </span>
                        </div>
                        <p className="max-w-[260px] text-center text-[10px] font-semibold leading-relaxed text-gray-500 dark:text-gray-400">
                          Lightweight assistant view. The 3D avatar is disabled on this device to keep the chat fast.
                        </p>
                      </div>
                    )}

                    {/* Interactive Status Badge Overlay */}
                    <div className="absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-white/85 dark:bg-gray-900/85 backdrop-blur-md border border-gray-200/70 dark:border-gray-700/70 flex items-center gap-1.5 shadow-sm pointer-events-none select-none">
                      <span
                        className={`w-2 h-2 rounded-full ${isSpeaking ? 'bg-emerald-400 animate-pulse' : 'bg-blue-500'
                          }`}
                      />
                      <span className="text-[10px] font-semibold text-gray-700 dark:text-gray-300 whitespace-nowrap">
                        {enable3D
                          ? isSpeaking
                            ? 'Avatar is responding'
                            : 'Interactive 3D Avatar'
                          : 'Lite assistant'}
                      </span>
                    </div>

                    {/* Mobile View Toggle Button */}
                    {isMobile && (
                      <button
                        onClick={() =>
                          setMobileAvatarMode(
                            mobileAvatarMode === 'compact'
                              ? 'expanded'
                              : mobileAvatarMode === 'expanded'
                                ? 'hidden'
                                : 'compact'
                          )
                        }
                        type="button"
                        className="absolute top-2 right-2 px-2 py-1 rounded-lg bg-white/90 dark:bg-gray-800/90 backdrop-blur-md text-[10px] font-semibold text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 shadow-sm cursor-pointer touch-manipulation active:scale-95"
                      >
                        {mobileAvatarMode === 'compact'
                          ? '3D Full ⤢'
                          : mobileAvatarMode === 'expanded'
                            ? 'Hide 3D ✕'
                            : 'Show 3D ▾'}
                      </button>
                    )}
                  </div>

                  {/* Desktop Quick Action Buttons Panel Below Avatar */}
                  {!isMobile && (
                    <div className="w-full p-3 bg-white/60 dark:bg-gray-900/60 backdrop-blur-md border-t border-gray-200/60 dark:border-gray-800/60 shrink-0">
                      <div className="text-[11px] font-bold text-gray-500 dark:text-gray-400 uppercase tracking-wider mb-2 flex items-center gap-1">
                        <Sparkles className="w-3 h-3 text-blue-500" />
                        <span>Quick Inquiries</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5 w-full">
                        <button
                          onClick={() => {
                            setConversationState('collecting_client_type');
                            handleSendMessage('I want to start a project inquiry');
                          }}
                          type="button"
                          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-normal break-words text-left flex-1 min-w-[120px]"
                        >
                          <Briefcase className="w-3.5 h-3.5 shrink-0" />
                          <span>Start Inquiry</span>
                        </button>

                        {resumeUrl && (
                          <button
                            onClick={() => window.open(resumeUrl, '_blank', 'noopener,noreferrer')}
                            type="button"
                            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-800 dark:text-gray-200 border border-gray-200 dark:border-gray-700 shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-normal break-words text-left flex-1 min-w-[110px]"
                          >
                            <FileText className="w-3.5 h-3.5 shrink-0 text-blue-500" />
                            <span>Download CV</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Mobile Collapsed 3D Stage Bar */}
                {isMobile && mobileAvatarMode === 'hidden' && (
                  <button
                    onClick={() => setMobileAvatarMode('compact')}
                    type="button"
                    className="w-full py-1.5 bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-gray-900 dark:to-gray-900 text-blue-600 dark:text-blue-400 text-xs font-bold border-b border-gray-200 dark:border-gray-800 text-center flex items-center justify-center gap-1.5 cursor-pointer touch-manipulation"
                  >
                    <Bot className="w-3.5 h-3.5" />
                    <span>{enable3D ? 'Show 3D Avatar Stage ▾' : 'Show Assistant Panel ▾'}</span>
                  </button>
                )}

                {/* CONVERSATION STREAM */}
                <div className="flex-1 min-h-0 flex flex-col h-full overflow-hidden bg-gray-50/60 dark:bg-gray-950/60">
                  {stepProgress && (
                    <div className="px-3.5 py-2 bg-indigo-50/90 dark:bg-indigo-950/60 border-b border-indigo-100 dark:border-indigo-900/60 flex items-center justify-between text-xs shrink-0 gap-2 min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-5 h-5 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0">
                          {stepProgress.current}
                        </div>
                        <div className="truncate min-w-0">
                          <span className="font-bold text-indigo-900 dark:text-indigo-200 truncate">
                            Guided Inquiry: {stepProgress.label}
                          </span>
                          <span className="text-[10px] text-indigo-600/80 dark:text-indigo-400 ml-1.5 shrink-0">
                            (Step {stepProgress.current} of {stepProgress.total})
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={handleResetChat}
                        type="button"
                        className="text-[11px] font-semibold text-red-600 dark:text-red-400 hover:underline cursor-pointer shrink-0 touch-manipulation"
                      >
                        Cancel
                      </button>
                    </div>
                  )}

                  {/* Messages Feed */}
                  <div
                    ref={messagesFeedRef}
                    onScroll={handleFeedScroll}
                    role="log"
                    aria-label="Conversation messages"
                    aria-busy={isTyping}
                    aria-relevant="additions text"
                    className="custom-chat-scrollbar flex-1 min-h-0 space-y-3.5 overflow-x-hidden overflow-y-auto overscroll-contain p-3 sm:p-4"
                    style={{
                      WebkitOverflowScrolling: 'touch',
                      touchAction: 'pan-y',
                    }}
                  >
                    {hiddenMessageCount > 0 && (
                      <div className="flex justify-center">
                        <button
                          type="button"
                          onClick={() => setMessageWindow((count) => count + 40)}
                          className="rounded-full border border-gray-200 bg-white px-3 py-1 text-[10px] font-bold text-gray-500 shadow-sm transition-colors hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-400"
                        >
                          Show {Math.min(40, hiddenMessageCount)} earlier message
                          {Math.min(40, hiddenMessageCount) === 1 ? '' : 's'}
                        </button>
                      </div>
                    )}
                    {visibleMessages.map((msg) => (
                      <motion.div
                        key={msg.id}
                        variants={activeMessageVariants}
                        initial="initial"
                        animate="animate"
                        className={`group/msg flex items-start gap-2 sm:gap-2.5 w-full ${msg.isUser ? 'flex-row-reverse' : 'flex-row'
                          }`}
                      >
                        <div
                          className={`w-7 h-7 sm:w-8 sm:h-8 rounded-2xl flex items-center justify-center shrink-0 text-xs font-bold shadow-md select-none ${msg.isUser
                              ? 'bg-blue-600 text-white shadow-blue-500/25'
                              : 'bg-gradient-to-tr from-indigo-600 via-purple-600 to-pink-600 text-white shadow-indigo-500/25'
                            }`}
                        >
                          {msg.isUser ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
                        </div>

                        <div className="space-y-2 max-w-[85%] sm:max-w-[80%] min-w-0 break-words [overflow-wrap:anywhere]">
                          <div
                            className={`p-3 sm:p-3.5 rounded-2xl transition-all shadow-sm ${msg.isUser
                                ? 'bg-gradient-to-tr from-blue-600 to-indigo-600 text-white rounded-tr-none shadow-blue-500/20'
                                : msg.isError
                                  ? 'bg-red-50 dark:bg-red-950/60 text-red-700 dark:text-red-300 rounded-tl-none border border-red-200 dark:border-red-800/60'
                                  : 'bg-white dark:bg-gray-900 text-gray-800 dark:text-gray-100 rounded-tl-none border border-gray-200/80 dark:border-gray-800/80'
                              }`}
                            style={{ willChange: 'transform' }}
                          >
                            {msg.isError && (
                              <div className="mb-1.5 flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide text-red-500">
                                <AlertCircle className="h-3 w-3" /> Connection issue
                              </div>
                            )}

                            <RichMessageContent content={msg.text} isUser={msg.isUser} />

                            {!msg.isUser && msg.actions && msg.actions.length > 0 && (
                              <div className="mt-3 pt-2.5 border-t border-gray-200/60 dark:border-gray-800/80 flex flex-wrap gap-1.5 sm:gap-2 w-full max-w-full">
                                {msg.actions.map((act, i) => (
                                  <button
                                    key={i}
                                    onClick={() => handleActionClick(act)}
                                    type="button"
                                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-sm flex items-center gap-1.5 transition-all active:scale-95 cursor-pointer whitespace-normal break-words text-left max-w-full touch-manipulation"
                                  >
                                    <span className="break-words">{act.label}</span>
                                    <ArrowRight className="w-3.5 h-3.5 shrink-0" />
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>

                          {!msg.isUser && msg.suggestions && msg.suggestions.length > 0 && (
                            msg.id.startsWith('welcome-') ? (
                              <div className="grid w-full max-w-full grid-cols-1 gap-1.5 pt-1 min-[400px]:grid-cols-2">
                                {msg.suggestions.slice(0, 4).map((suggestion, index) => {
                                  const SuggestionIcon = getSuggestionIcon(suggestion);
                                  return (
                                    <motion.button
                                      key={`${suggestion}-${index}`}
                                      whileHover={isTyping || isSubmitting ? undefined : { y: -2 }}
                                      whileTap={isTyping || isSubmitting ? undefined : { scale: 0.98 }}
                                      onClick={() => handleSendMessage(suggestion)}
                                      type="button"
                                      disabled={isTyping || isSubmitting}
                                      className="group flex min-w-0 items-center gap-2 rounded-xl border border-blue-200/70 bg-blue-50/80 px-2.5 py-2 text-left shadow-sm transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-800/60 dark:bg-blue-950/60 dark:hover:bg-blue-900/70 touch-manipulation"
                                    >
                                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-300">
                                        <SuggestionIcon className="h-3.5 w-3.5" />
                                      </span>
                                      <span className="min-w-0 flex-1">
                                        <span className="block truncate text-[11px] font-bold text-blue-700 dark:text-blue-200">
                                          {suggestion}
                                        </span>
                                        <span className="block text-[9px] text-blue-500/70 dark:text-blue-300/60">
                                          Tap to ask instantly
                                        </span>
                                      </span>
                                      <ArrowRight className="h-3 w-3 shrink-0 opacity-0 transition-opacity group-hover:opacity-100" />
                                    </motion.button>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="flex w-full max-w-full flex-wrap gap-1.5 pt-1">
                                {msg.suggestions.map((suggestion, index) => {
                                  const SuggestionIcon = getSuggestionIcon(suggestion);
                                  return (
                                    <motion.button
                                      key={`${suggestion}-${index}`}
                                      whileHover={
                                        isTyping || isSubmitting
                                          ? undefined
                                          : { scale: 1.02, y: -1 }
                                      }
                                      whileTap={
                                        isTyping || isSubmitting ? undefined : { scale: 0.98 }
                                      }
                                      onClick={() => handleSendMessage(suggestion)}
                                      type="button"
                                      disabled={isTyping || isSubmitting}
                                      className="inline-flex max-w-full items-center gap-1.5 rounded-xl border border-blue-200/70 bg-blue-50/90 px-3 py-1.5 text-left text-xs font-medium text-blue-600 shadow-sm transition-colors hover:bg-blue-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-blue-800/60 dark:bg-blue-950/70 dark:text-blue-300 dark:hover:bg-blue-900/80 touch-manipulation"
                                    >
                                      <SuggestionIcon className="h-3.5 w-3.5 shrink-0 opacity-80" />
                                      <span className="break-words">{suggestion}</span>
                                    </motion.button>
                                  );
                                })}
                              </div>
                            )
                          )}

                          <div
                            className={cn(
                              'chat-meta-actions flex flex-wrap items-center gap-2 px-1 text-[10px] text-gray-400 select-none transition-opacity duration-200 dark:text-gray-500',
                              !isTouch &&
                                'md:opacity-0 md:group-focus-within/msg:opacity-100 md:group-hover/msg:opacity-100',
                            )}
                          >
                            <span>
                              {new Date(msg.timestamp).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>

                            {!msg.isUser && (
                              <>
                                <span>•</span>
                                <button
                                  onClick={() => handleCopyMessage(msg.id, msg.text)}
                                  type="button"
                                  className="flex items-center gap-0.5 transition-colors hover:text-blue-500 cursor-pointer touch-manipulation"
                                  title="Copy text"
                                >
                                  {copiedMessageId === msg.id ? (
                                    <>
                                      <Check className="h-3 w-3 text-emerald-500" />
                                      <span className="text-emerald-500">Copied</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="h-3 w-3" />
                                      <span>Copy</span>
                                    </>
                                  )}
                                </button>

                                {ttsSupported && (
                                  <>
                                    <span>•</span>
                                    <button
                                      onClick={() => speakMessage(msg.text, false)}
                                      type="button"
                                      className="flex items-center gap-0.5 transition-colors hover:text-blue-500 cursor-pointer touch-manipulation"
                                      title="Listen to message"
                                    >
                                      <Volume2 className="h-3 w-3" />
                                      <span>Listen</span>
                                    </button>
                                  </>
                                )}

                                {!msg.isError && (
                                  <>
                                    <span>•</span>
                                    <button
                                      onClick={() => handleFeedback(msg, 'up')}
                                      type="button"
                                      aria-label="Helpful reply"
                                      aria-pressed={msg.feedback === 'up'}
                                      className="transition-colors hover:text-emerald-500 cursor-pointer"
                                    >
                                      <ThumbsUp
                                        className={cn(
                                          'h-3 w-3',
                                          msg.feedback === 'up' && 'fill-current text-emerald-500',
                                        )}
                                      />
                                    </button>
                                    <button
                                      onClick={() => handleFeedback(msg, 'down')}
                                      type="button"
                                      aria-label="Not helpful reply"
                                      aria-pressed={msg.feedback === 'down'}
                                      className="transition-colors hover:text-rose-500 cursor-pointer"
                                    >
                                      <ThumbsDown
                                        className={cn(
                                          'h-3 w-3',
                                          msg.feedback === 'down' && 'fill-current text-rose-500',
                                        )}
                                      />
                                    </button>
                                    {lastBotMessage?.id === msg.id && (
                                      <>
                                        <span>•</span>
                                        <button
                                          onClick={handleRegenerate}
                                          type="button"
                                          className="flex items-center gap-0.5 transition-colors hover:text-blue-500 cursor-pointer touch-manipulation"
                                          title="Regenerate reply"
                                        >
                                          <RefreshCw className="h-3 w-3" />
                                          <span>Regenerate</span>
                                        </button>
                                      </>
                                    )}
                                  </>
                                )}

                                {msg.isError && msg.retryText && (
                                  <>
                                    <span>•</span>
                                    <button
                                      onClick={() => handleSendMessage(msg.retryText!)}
                                      type="button"
                                      className="flex items-center gap-0.5 font-semibold text-amber-600 transition-colors hover:text-amber-500 cursor-pointer dark:text-amber-400"
                                    >
                                      <RefreshCw className="h-3 w-3" />
                                      Retry
                                    </button>
                                  </>
                                )}
                              </>
                            )}
                          </div>
                        </div>
                      </motion.div>
                    ))}

                    {isTyping && (
                      <motion.div
                        variants={activeMessageVariants}
                        initial="initial"
                        animate="animate"
                        className="flex items-center gap-2.5 pl-1"
                      >
                        <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-md">
                          <Bot className="w-4 h-4" />
                        </div>
                        <div className="px-4 py-2.5 rounded-2xl bg-white dark:bg-gray-900 border border-gray-200/80 dark:border-gray-800/80 shadow-sm flex items-center gap-1.5">
                          <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce" />
                          <span className="w-1.5 h-1.5 rounded-full bg-indigo-500 animate-bounce [animation-delay:0.18s]" />
                          <span className="w-1.5 h-1.5 rounded-full bg-purple-500 animate-bounce [animation-delay:0.36s]" />
                          <span className="text-xs text-gray-500 dark:text-gray-400 ml-1.5 font-medium">
                            AI is formulating response...
                          </span>
                        </div>
                      </motion.div>
                    )}

                    {isSubmitting && (
                      <div className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs flex items-center gap-2">
                        <div className="w-4 h-4 border-2 border-blue-500 border-t-transparent rounded-full animate-spin" />
                        <span>Transmitting inquiry to Muhammad Ahmad's priority server...</span>
                      </div>
                    )}

                    {!isNearBottom && (
                      <div className="sticky bottom-0 z-10 flex justify-center pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            scrollToBottom();
                            setUnreadCount(0);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full border border-blue-500/30 bg-white/95 px-3 py-1.5 text-[10px] font-bold text-blue-600 shadow-lg backdrop-blur-sm transition-all hover:bg-blue-50 active:scale-95 dark:bg-gray-900/95 dark:text-blue-300"
                          aria-label={
                            unreadCount > 0
                              ? `${unreadCount} new messages - jump to latest`
                              : 'Jump to latest message'
                          }
                        >
                          <ChevronDown className="h-3.5 w-3.5" />
                          {unreadCount > 0 ? `${unreadCount} new` : 'Latest'}
                        </button>
                      </div>
                    )}

                    <div ref={messagesEndRef} />
                  </div>

                  {/* Offline notice: the draft is preserved, nothing is lost. */}
                  {!isNetworkOnline && (
                    <div className="flex shrink-0 items-center justify-center gap-1.5 border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[10px] font-bold text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300">
                      <WifiOff className="h-3 w-3" />
                      You are offline. Your draft is kept until the connection returns.
                    </div>
                  )}

                  {/* Contextual quick prompts */}
                  {!isTyping && !isSubmitting && quickPrompts.length > 0 && (
                    <div className="shrink-0 px-2 pb-1 pt-1.5">
                      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
                        <Sparkles
                          className="h-3 w-3 shrink-0 text-blue-500"
                          aria-hidden
                        />
                        {quickPrompts.map((prompt) => (
                          <button
                            key={prompt}
                            type="button"
                            onClick={() => handleSendMessage(prompt)}
                            className="shrink-0 rounded-full border border-gray-200 bg-white/90 px-2.5 py-1 text-[10px] font-semibold text-gray-600 transition-colors hover:border-blue-400/60 hover:text-blue-600 dark:border-gray-700 dark:bg-gray-900/90 dark:text-gray-300 dark:hover:text-blue-300"
                          >
                            {prompt}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Memoized Input Component */}
                  <ChatInputArea
                    onSendMessage={handleSendMessage}
                    isTyping={isTyping}
                    isSubmitting={isSubmitting}
                    conversationState={conversationState}
                    isOffline={!isNetworkOnline}
                    isMobile={isMobile}
                  />
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      <style>{`
        .custom-chat-scrollbar {
          scrollbar-width: thin;
          scrollbar-color: rgba(99, 102, 241, 0.3) transparent;
          scroll-behavior: smooth;
        }
        .custom-chat-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-chat-scrollbar::-webkit-scrollbar-track {
          background: transparent;
        }
        .custom-chat-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(99, 102, 241, 0.25);
          border-radius: 9999px;
        }
        .custom-chat-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(99, 102, 241, 0.5);
        }
        /*
         * The meta row (copy / listen / feedback / retry / regenerate) is
         * intentionally tiny. On touch screens the global 44px minimum would
         * turn it into several stacked rows, so keep the visual box and widen
         * only the invisible hit area.
         */
        @media (pointer: coarse) {
          .chat-meta-actions button {
            min-height: 0;
            min-width: 0;
            position: relative;
          }
          .chat-meta-actions button::after {
            content: '';
            position: absolute;
            top: 50%;
            left: 50%;
            width: 44px;
            height: 44px;
            transform: translate(-50%, -50%);
          }
        }
      `}</style>
    </>
  );
};

export default memo(ChatBot);