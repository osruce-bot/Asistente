import React from 'react';
import { ChevronRight, ArrowUpRight, ArrowDownRight } from 'lucide-react';

export interface KpiDelta {
  pct: number; // e.g., 14.5 or -8.2
  previousValue: number;
  label?: string;
}

export interface KpiGoalProgress {
  target: number;
  achieved: number;
  label?: string;
}

export interface KpiCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  accent?: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'slate';
  delta?: KpiDelta | null;
  goal?: KpiGoalProgress | null;
  onClick?: () => void;
  clickableHint?: string;
  icon?: React.ReactNode;
  compact?: boolean;
}

const ACCENT_VALUE_CLASS: Record<NonNullable<KpiCardProps['accent']>, string> = {
  blue: 'text-sky-400',
  emerald: 'text-emerald-400',
  amber: 'text-amber-400',
  rose: 'text-rose-400',
  violet: 'text-violet-300',
  slate: 'text-white',
};

const ACCENT_TOP_RULE: Record<NonNullable<KpiCardProps['accent']>, string> = {
  blue: 'bg-[#004CE6]',
  emerald: 'bg-emerald-500',
  amber: 'bg-amber-500',
  rose: 'bg-rose-500',
  violet: 'bg-violet-500',
  slate: 'bg-slate-600',
};

export default function KpiCard({
  title,
  value,
  subtitle,
  accent = 'slate',
  delta,
  goal,
  onClick,
  clickableHint,
  icon,
  compact = false,
}: KpiCardProps) {
  const isClickable = typeof onClick === 'function';
  const hasValidGoal = Boolean(goal && goal.target > 0);
  const goalPct = hasValidGoal && goal ? Math.round((goal.achieved / goal.target) * 1000) / 10 : 0;
  const barWidth = Math.min(100, Math.max(0, goalPct));
  const goalBarColor =
    goalPct >= 100 ? 'bg-emerald-500' : goalPct >= 60 ? 'bg-amber-400' : 'bg-rose-500';
  const goalTextColor =
    goalPct >= 100 ? 'text-emerald-400' : goalPct >= 60 ? 'text-amber-300' : 'text-rose-400';

  const WrapperTag = isClickable ? 'button' : 'div';

  return (
    <WrapperTag
      type={isClickable ? 'button' : undefined}
      onClick={onClick}
      className={`group relative w-full text-left bg-[#111A2E] border border-[#1E2D4A] rounded-xl overflow-hidden transition-colors ${
        compact ? 'p-3.5' : 'p-4'
      } ${
        isClickable
          ? 'hover:border-[#004CE6]/70 hover:bg-[#142038] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#004CE6]/50'
          : ''
      }`}
    >
      {/* Subtle 2px top indicator bar (Kommo-style category cue, avoids thick left border) */}
      <div className={`absolute top-0 left-0 right-0 h-[2px] ${ACCENT_TOP_RULE[accent]} opacity-80`} />

      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-400 leading-snug">
          {title}
        </span>
        <div className="flex items-center gap-1 shrink-0 text-slate-500">
          {icon}
          {isClickable && (
            <ChevronRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-sky-400 transition-colors" />
          )}
        </div>
      </div>

      <div className={`mt-2 flex items-baseline justify-between gap-2 flex-wrap`}>
        <span
          className={`${
            compact ? 'text-xl' : 'text-2xl'
          } font-bold tabular-nums tracking-tight ${ACCENT_VALUE_CLASS[accent]}`}
        >
          {value}
        </span>

        {delta && Number.isFinite(delta.pct) && (
          <span
            className={`inline-flex items-center gap-0.5 text-[11px] font-bold tabular-nums ${
              delta.pct > 0
                ? 'text-emerald-400'
                : delta.pct < 0
                ? 'text-rose-400'
                : 'text-slate-400'
            }`}
            title={`Periodo anterior: ${delta.previousValue}`}
          >
            {delta.pct > 0 ? (
              <ArrowUpRight className="w-3.5 h-3.5" />
            ) : delta.pct < 0 ? (
              <ArrowDownRight className="w-3.5 h-3.5" />
            ) : null}
            {delta.pct > 0 ? '+' : ''}
            {delta.pct.toFixed(1)}%
          </span>
        )}
      </div>

      {subtitle && (
        <p className="mt-1.5 text-[11px] text-slate-400 leading-snug tabular-nums">{subtitle}</p>
      )}

      {hasValidGoal && goal && (
        <div className="mt-3 pt-2.5 border-t border-[#1E2D4A]/80 space-y-1">
          <div className="flex items-center justify-between text-[11px] tabular-nums">
            <span className="text-slate-400">
              {goal.label || 'Meta'}: <strong className="text-slate-200">{goal.target}</strong>
            </span>
            <span className={`font-bold ${goalTextColor}`}>{goalPct.toFixed(1)}%</span>
          </div>
          <div className="w-full h-1.5 bg-[#0B1120] rounded-full overflow-hidden">
            <div
              className={`h-full ${goalBarColor} rounded-full transition-all`}
              style={{ width: `${barWidth}%` }}
            />
          </div>
        </div>
      )}

      {isClickable && clickableHint && !hasValidGoal && (
        <p className="mt-2 text-[10px] font-medium text-slate-500 group-hover:text-sky-400 transition-colors">
          {clickableHint}
        </p>
      )}
    </WrapperTag>
  );
}
