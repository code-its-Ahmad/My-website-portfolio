import React, { memo } from 'react';
import type { IconType } from 'react-icons';
import {
  SiHuggingface,
  SiFastapi,
  SiPython,
  SiPytorch,
  SiTensorflow,
  SiLangchain,
  SiOpencv,
  SiScikitlearn,
  SiReact,
  SiNextdotjs,
  SiTypescript,
  SiJavascript,
  SiNodedotjs,
  SiTailwindcss,
  SiThreedotjs,
  SiPostgresql,
  SiMongodb,
  SiRedis,
  SiDocker,
  SiKubernetes,
  SiFirebase,
  SiSupabase,
  SiFlutter,
  SiDart,
  SiGraphql,
  SiExpress,
  SiDjango,
  SiLaravel,
  SiHtml5,
  SiGit,
  SiGithub,
  SiVite,
  SiRedux,
  SiPrisma,
  SiLinux,
  SiFlask,
  SiPandas,
  SiNumpy,
  SiJupyter,
  SiPostman,
  SiNginx,
  SiVercel,
  SiAnthropic,
  SiAppium,
  SiCypress,
  SiJest,
  SiK6,
  SiPytest,
  SiSelenium,
} from 'react-icons/si';
import { FaAws, FaCss3Alt } from 'react-icons/fa6';
import { Code2, Cpu, Sparkles, Database, Layers, Globe, Terminal } from 'lucide-react';

export interface TechIconProps {
  name?: string;
  icon?: string;
  className?: string;
  size?: number | string;
  colored?: boolean;
  color?: string;
  fallbackEmoji?: string;
}

interface TechDescriptor {
  Icon: IconType | React.ComponentType<{ className?: string; size?: number | string; style?: React.CSSProperties }>;
  color: string;
}

const BRAND_MAP: Record<string, TechDescriptor> = {
  // AI, Machine Learning & NLP
  'hugging face': { Icon: SiHuggingface, color: '#FFD21E' },
  'huggingface': { Icon: SiHuggingface, color: '#FFD21E' },
  'fastapi': { Icon: SiFastapi, color: '#009688' },
  'python / fastapi': { Icon: SiFastapi, color: '#009688' },
  'python fastapi': { Icon: SiFastapi, color: '#009688' },
  'python': { Icon: SiPython, color: '#38bdf8' },
  'pytorch': { Icon: SiPytorch, color: '#EE4C2C' },
  'tensorflow': { Icon: SiTensorflow, color: '#FF6F00' },
  'langchain': { Icon: SiLangchain, color: '#22c55e' },
  'langchain / llamaindex': { Icon: SiLangchain, color: '#22c55e' },
  'opencv': { Icon: SiOpencv, color: '#5C3EE8' },
  'scikit-learn': { Icon: SiScikitlearn, color: '#F7931E' },
  'scikitlearn': { Icon: SiScikitlearn, color: '#F7931E' },
  'pandas': { Icon: SiPandas, color: '#38bdf8' },
  'numpy': { Icon: SiNumpy, color: '#4dabcf' },
  'jupyter': { Icon: SiJupyter, color: '#F37626' },
  'anthropic': { Icon: SiAnthropic, color: '#D97706' },
  'claude': { Icon: SiAnthropic, color: '#D97706' },

  // Frontend & UI
  'react': { Icon: SiReact, color: '#61DAFB' },
  'react.js': { Icon: SiReact, color: '#61DAFB' },
  'react / next.js': { Icon: SiReact, color: '#61DAFB' },
  'next.js': { Icon: SiNextdotjs, color: '#ffffff' },
  'nextjs': { Icon: SiNextdotjs, color: '#ffffff' },
  'typescript': { Icon: SiTypescript, color: '#3178C6' },
  'javascript': { Icon: SiJavascript, color: '#F7DF1E' },
  'tailwind css': { Icon: SiTailwindcss, color: '#06B6D4' },
  'tailwindcss': { Icon: SiTailwindcss, color: '#06B6D4' },
  'three.js': { Icon: SiThreedotjs, color: '#38bdf8' },
  'three.js / webgl': { Icon: SiThreedotjs, color: '#38bdf8' },
  'threejs': { Icon: SiThreedotjs, color: '#38bdf8' },
  'html': { Icon: SiHtml5, color: '#E34F26' },
  'html5': { Icon: SiHtml5, color: '#E34F26' },
  'css': { Icon: FaCss3Alt, color: '#1572B6' },
  'css3': { Icon: FaCss3Alt, color: '#1572B6' },
  'redux': { Icon: SiRedux, color: '#764ABC' },
  'vite': { Icon: SiVite, color: '#646CFF' },

  // Backend & APIs
  'node.js': { Icon: SiNodedotjs, color: '#5FA04E' },
  'nodejs': { Icon: SiNodedotjs, color: '#5FA04E' },
  'express': { Icon: SiExpress, color: '#ffffff' },
  'express.js': { Icon: SiExpress, color: '#ffffff' },
  'django': { Icon: SiDjango, color: '#2ba977' },
  'flask': { Icon: SiFlask, color: '#ffffff' },
  'laravel': { Icon: SiLaravel, color: '#FF2D20' },
  'graphql': { Icon: SiGraphql, color: '#E10098' },

  // Mobile
  'flutter': { Icon: SiFlutter, color: '#02569B' },
  'flutter & dart': { Icon: SiFlutter, color: '#02569B' },
  'dart': { Icon: SiDart, color: '#0175C2' },
  'react native': { Icon: SiReact, color: '#61DAFB' },

  // Databases & Storage
  'postgresql': { Icon: SiPostgresql, color: '#4169E1' },
  'postgres': { Icon: SiPostgresql, color: '#4169E1' },
  'mongodb': { Icon: SiMongodb, color: '#47A248' },
  'redis': { Icon: SiRedis, color: '#DC382D' },
  'supabase': { Icon: SiSupabase, color: '#3ECF8E' },
  'firebase': { Icon: SiFirebase, color: '#FFCA28' },
  'prisma': { Icon: SiPrisma, color: '#a5b4fc' },
  'vector db': { Icon: Database, color: '#c084fc' },

  // DevOps, Cloud & Tools
  'docker': { Icon: SiDocker, color: '#2496ED' },
  'kubernetes': { Icon: SiKubernetes, color: '#326CE5' },
  'aws': { Icon: FaAws, color: '#FF9900' },
  'amazon web services': { Icon: FaAws, color: '#FF9900' },
  'git': { Icon: SiGit, color: '#F05032' },
  'github': { Icon: SiGithub, color: '#ffffff' },
  'linux': { Icon: SiLinux, color: '#FCC624' },
  'postman': { Icon: SiPostman, color: '#FF6C37' },
  'nginx': { Icon: SiNginx, color: '#009639' },
  'vercel': { Icon: SiVercel, color: '#ffffff' },

  // QA & Testing
  'cypress': { Icon: SiCypress, color: '#69D3A7' },
  'selenium': { Icon: SiSelenium, color: '#43B02A' },
  'appium': { Icon: SiAppium, color: '#EE376D' },
  'pytest': { Icon: SiPytest, color: '#0A9EDC' },
  'jest': { Icon: SiJest, color: '#C21325' },
  'k6': { Icon: SiK6, color: '#7D64FF' },
};

/**
 * Emoji-aware check for the stored `icon` value.
 *
 * The old `icon.length <= 4` test rejected valid ZWJ sequences such as "👨‍💻"
 * or "🏳️‍🌈" (more than four UTF-16 units but a single visible glyph), which
 * made a manually chosen emoji silently fall back to a generic icon.
 */
const isEmojiLike = (value: string): boolean => {
  if (!value) return false;
  if (value.length <= 4) return true;
  return /\p{Extended_Pictographic}/u.test(value);
};

/**
 * Intelligent helper to resolve the exact tech vector icon based on name, icon, or category.
 */
export function getTechDescriptor(name = '', icon = ''): TechDescriptor | null {
  const cleanName = (name || '').toLowerCase().trim();
  const cleanIcon = (icon || '').toLowerCase().trim();

  // 1. Direct match by clean name
  if (BRAND_MAP[cleanName]) return BRAND_MAP[cleanName];

  // 2. Direct match by clean icon string (if it matches a tech keyword)
  if (BRAND_MAP[cleanIcon]) return BRAND_MAP[cleanIcon];

  // 3. Substring matching for compound labels (e.g. "Python / FastAPI", "LangChain / LlamaIndex")
  if (cleanName.includes('fastapi') || cleanName.includes('fast api')) return BRAND_MAP['fastapi'];
  if (cleanName.includes('hugging') || cleanName.includes('huggingface')) return BRAND_MAP['hugging face'];
  if (cleanName.includes('pytorch') || cleanName.includes('torch')) return BRAND_MAP['pytorch'];
  if (cleanName.includes('tensorflow') || cleanName.includes('keras')) return BRAND_MAP['tensorflow'];
  if (cleanName.includes('langchain') || cleanName.includes('llama')) return BRAND_MAP['langchain'];
  if (cleanName.includes('opencv') || cleanName.includes('vision')) return BRAND_MAP['opencv'];
  if (cleanName.includes('scikit') || cleanName.includes('sklearn')) return BRAND_MAP['scikit-learn'];
  if (cleanName.includes('next.js') || cleanName.includes('nextjs')) return BRAND_MAP['next.js'];
  if (cleanName.includes('react')) return BRAND_MAP['react'];
  if (cleanName.includes('flutter')) return BRAND_MAP['flutter'];
  if (cleanName.includes('dart')) return BRAND_MAP['dart'];
  if (cleanName.includes('python')) return BRAND_MAP['python'];
  if (cleanName.includes('node')) return BRAND_MAP['node.js'];
  if (cleanName.includes('tailwind')) return BRAND_MAP['tailwind css'];
  if (cleanName.includes('three') || cleanName.includes('webgl')) return BRAND_MAP['three.js'];
  if (cleanName.includes('postgres')) return BRAND_MAP['postgresql'];
  if (cleanName.includes('mongo')) return BRAND_MAP['mongodb'];
  if (cleanName.includes('redis')) return BRAND_MAP['redis'];
  if (cleanName.includes('docker')) return BRAND_MAP['docker'];
  if (cleanName.includes('k8s') || cleanName.includes('kubernetes')) return BRAND_MAP['kubernetes'];
  if (cleanName.includes('aws') || cleanName.includes('amazon')) return BRAND_MAP['aws'];
  if (cleanName.includes('supabase')) return BRAND_MAP['supabase'];
  if (cleanName.includes('firebase')) return BRAND_MAP['firebase'];
  if (cleanName.includes('graphql')) return BRAND_MAP['graphql'];
  if (cleanName.includes('django')) return BRAND_MAP['django'];
  if (cleanName.includes('laravel')) return BRAND_MAP['laravel'];
  if (cleanName.includes('appium')) return BRAND_MAP['appium'];
  if (cleanName.includes('postman')) return BRAND_MAP['postman'];
  if (cleanName.includes('pytest')) return BRAND_MAP['pytest'];
  if (cleanName.includes('selenium')) return BRAND_MAP['selenium'];
  if (cleanName.includes('jest')) return BRAND_MAP['jest'];
  if (cleanName.includes('k6')) return BRAND_MAP['k6'];
  // Combined "Playwright & Cypress" keeps the chosen mask emoji instead of
  // arbitrarily claiming one of the two brands.
  if (cleanName.includes('cypress') && !cleanName.includes('playwright')) return BRAND_MAP['cypress'];
  if (cleanName.includes('git')) return BRAND_MAP['git'];

  return null;
}

export const TechIcon: React.FC<TechIconProps> = ({
  name = '',
  icon,
  className = '',
  size = 18,
  colored = true,
  color,
  fallbackEmoji,
}) => {
  const descriptor = getTechDescriptor(name, icon);

  // If we found a vector brand descriptor
  if (descriptor) {
    const { Icon, color: brandColor } = descriptor;
    const resolvedColor = color || (colored ? brandColor : undefined);

    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center ${className}`}
        style={{
          width: typeof size === 'number' ? `${size}px` : size,
          height: typeof size === 'number' ? `${size}px` : size,
          color: resolvedColor,
        }}
        aria-hidden="true"
      >
        <Icon size={size} style={resolvedColor ? { color: resolvedColor } : undefined} />
      </span>
    );
  }

  // If a custom emoji / text icon was explicitly provided (e.g. ⚡, ⚛️, 🤖)
  if (icon && isEmojiLike(icon)) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center select-none ${className}`}
        style={{ fontSize: typeof size === 'number' ? `${size * 0.9}px` : size }}
        aria-hidden="true"
      >
        {icon}
      </span>
    );
  }

  if (fallbackEmoji) {
    return (
      <span
        className={`inline-flex shrink-0 items-center justify-center select-none ${className}`}
        style={{ fontSize: typeof size === 'number' ? `${size * 0.9}px` : size }}
        aria-hidden="true"
      >
        {fallbackEmoji}
      </span>
    );
  }

  // Graceful fallback Lucide icon
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center text-cyan-400 ${className}`}
      style={{
        width: typeof size === 'number' ? `${size}px` : size,
        height: typeof size === 'number' ? `${size}px` : size,
      }}
      aria-hidden="true"
    >
      <Code2 size={size} />
    </span>
  );
};

export default memo(TechIcon);
