export function BrandMark({
  size = 'md',
  showWordmark = true,
  stacked = false,
  className = '',
}) {
  const iconSize = size === 'lg' ? 'w-11 h-11' : size === 'sm' ? 'w-8 h-8' : 'w-9 h-9';
  const textSize =
    size === 'lg' ? 'text-[36px] leading-[44px] tracking-[-0.5px]' : 'text-[18px] leading-[24px]';

  return (
    <div
      className={`inline-flex items-center ${
        stacked ? 'flex-col gap-1.5' : 'gap-2.5'
      } shrink-0 ${className}`}
    >
      <svg
        className={`${iconSize} text-brand-terracotta shrink-0`}
        viewBox="0 0 44 44"
        fill="none"
        aria-hidden="true"
      >
        <rect x="4" y="28" width="7" height="11" rx="2" fill="currentColor" opacity="0.75" />
        <rect x="14" y="22" width="7" height="17" rx="2" fill="currentColor" opacity="0.9" />
        <rect x="24" y="15" width="7" height="24" rx="2" fill="currentColor" />
        <path
          d="M5 23 C14 21, 22 15, 31 6 M31 6 L24 7 M31 6 L30 13"
          stroke="currentColor"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {showWordmark && (
        <span className={`font-headline ${textSize} text-on-surface whitespace-nowrap`}>
          Stock<span className="text-brand-terracotta">Flow</span>
        </span>
      )}
    </div>
  );
}

