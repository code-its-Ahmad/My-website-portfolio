import { memo, useMemo } from 'react';
import { Sparkles } from 'lucide-react';
import SmartMarquee from './SmartMarquee';
import TechIcon from './TechIcon';
import type { Skill } from '../../api/services';

interface TechMarqueeProps {
  skills: Skill[];
  edgeClassName?: string;
  className?: string;
}

const accentFor = (category: string) => {
  const norm = (category || '').toLowerCase();
  if (norm.includes('front')) return 'text-cyan-300 border-cyan-500/30 bg-cyan-500/10 hover:border-cyan-400/60 shadow-cyan-500/10';
  if (norm.includes('back')) return 'text-emerald-300 border-emerald-500/30 bg-emerald-500/10 hover:border-emerald-400/60 shadow-emerald-500/10';
  if (norm.includes('ai') || norm.includes('ml') || norm.includes('data science')) {
    return 'text-purple-300 border-purple-500/30 bg-purple-500/10 hover:border-purple-400/60 shadow-purple-500/10';
  }
  if (norm.includes('mobile')) return 'text-sky-300 border-sky-500/30 bg-sky-500/10 hover:border-sky-400/60 shadow-sky-500/10';
  if (norm.includes('data') || norm.includes('database')) {
    return 'text-amber-300 border-amber-500/30 bg-amber-500/10 hover:border-amber-400/60 shadow-amber-500/10';
  }
  if (norm.includes('devops') || norm.includes('cloud')) {
    return 'text-rose-300 border-rose-500/30 bg-rose-500/10 hover:border-rose-400/60 shadow-rose-500/10';
  }
  return 'text-indigo-300 border-indigo-500/30 bg-indigo-500/10 hover:border-indigo-400/60 shadow-indigo-500/10';
};

const Pill = memo(({ skill }: { skill: Skill }) => (
  <div
    className={`mx-1 sm:mx-2 flex shrink-0 items-center gap-1.5 sm:gap-2.5 rounded-2xl border px-2.5 py-1.5 sm:px-4 sm:py-2.5 backdrop-blur-md transition-all duration-300 hover:scale-105 hover:shadow-lg select-none ${accentFor(
      skill.category
    )}`}
  >
    <div className="grid h-6 w-6 place-items-center rounded-xl bg-white/10 shrink-0 shadow-inner">
      <TechIcon name={skill.name} icon={skill.icon} size={15} colored={true} />
    </div>

    <span className="whitespace-nowrap text-xs font-bold tracking-wide text-white sm:text-sm">
      {skill.name}
    </span>

    {typeof skill.percentage === 'number' && skill.percentage > 0 && (
      <span className="whitespace-nowrap rounded-md bg-white/10 px-1.5 py-0.5 text-[9px] font-black text-gray-200 opacity-90 sm:text-[10px]">
        {skill.percentage}%
      </span>
    )}
  </div>
));

Pill.displayName = 'Pill';

/**
 * Two counter-scrolling continuous tech strips.
 * Skills are distributed evenly so each row is balanced.
 * Works seamlessly from 320px mobile (Infinix Hot 10) up to 4K displays.
 */
const TechMarquee = ({
  skills,
  edgeClassName = 'from-[#030712]',
  className = '',
}: TechMarqueeProps) => {
  const [rowA, rowB] = useMemo(() => {
    if (!skills || !skills.length) return [[], []];
    const ordered = skills
      .slice()
      .sort((a, b) => (b.percentage || 0) - (a.percentage || 0));
    const a: Skill[] = [];
    const b: Skill[] = [];
    ordered.forEach((s, i) => (i % 2 === 0 ? a : b).push(s));
    return [a, b];
  }, [skills]);

  if (!skills || !skills.length) return null;

  return (
    <div className={`space-y-2.5 sm:space-y-3.5 ${className}`}>
      <div className="flex items-center justify-center gap-2 text-[10px] font-black uppercase tracking-[0.25em] text-gray-500 sm:text-xs">
        <Sparkles className="h-3 w-3 text-cyan-400 animate-pulse" />
        <span>Live Tech Stack Stream</span>
      </div>

      <SmartMarquee direction="left" speed={45} edgeClassName={edgeClassName} ariaLabel="Technologies used row 1">
        {rowA.map((skill) => (
          <Pill key={`a-${skill.id || skill.name}`} skill={skill} />
        ))}
      </SmartMarquee>

      {rowB.length > 0 && (
        <SmartMarquee direction="right" speed={38} edgeClassName={edgeClassName} ariaLabel="Technologies used row 2">
          {rowB.map((skill) => (
            <Pill key={`b-${skill.id || skill.name}`} skill={skill} />
          ))}
        </SmartMarquee>
      )}
    </div>
  );
};

export default memo(TechMarquee);
