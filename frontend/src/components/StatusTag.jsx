const TONE_STYLES = {
  success: { dot: 'bg-success', text: 'text-success' },
  warning: { dot: 'bg-warning', text: 'text-warning' },
  error: { dot: 'bg-error', text: 'text-error' },
  brand: { dot: 'bg-brand-terracotta', text: 'text-brand-terracotta' },
  neutral: { dot: 'bg-on-surface-variant', text: 'text-on-surface-variant' },
};

export function StatusTag({ tone = 'neutral', label }) {
  const style = TONE_STYLES[tone] ?? TONE_STYLES.neutral;

  return (
    <span className={`inline-flex items-center gap-2 text-[12px] font-medium whitespace-nowrap ${style.text}`}>
      <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} aria-hidden="true" />
      {label}
    </span>
  );
}

