import React from 'react';
import { Sparkles, CheckCircle2 } from 'lucide-react';

export const PremiumBadge: React.FC<{ label?: string }> = ({ label = 'Avancé' }) => (
  <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded border border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text-muted)] font-mono text-[10px] font-semibold uppercase tracking-wide shrink-0">
    <Sparkles size={10} />
    {label}
  </span>
);

interface PremiumGateCardProps {
  title: string;
  description: string;
  highlights?: string[];
  compact?: boolean;
  onUpgradeBilling?: () => void;
  onRequestDemo?: () => void;
  onActivateCode?: () => void;
}

export const PremiumGateCard: React.FC<PremiumGateCardProps> = ({
  title,
  description,
  highlights,
  compact = false,
}) => {
  return (
    <div className={`rounded-lg border border-[var(--border)] bg-[var(--surface)] ${compact ? 'p-4 sm:p-5 space-y-3' : 'p-6 sm:p-8 space-y-5'}`}>
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent-border)] flex items-center justify-center text-[var(--accent-ink)] shrink-0">
            <CheckCircle2 size={18} />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-display text-base sm:text-lg font-bold text-[var(--text)]">
                {title}
              </h2>
              <PremiumBadge label="Inclus gratuitement" />
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1 max-w-2xl leading-relaxed">
              {description}
            </p>
          </div>
        </div>
      </div>

      {highlights && highlights.length > 0 && (
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-[var(--text)]">
          {highlights.map((item) => (
            <li
              key={item}
              className="flex items-start gap-2 px-3 py-2 rounded-md border border-[var(--border)] bg-[var(--surface-muted)]"
            >
              <Sparkles size={13} className="text-[var(--accent)] shrink-0 mt-0.5" />
              <span>{item}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

