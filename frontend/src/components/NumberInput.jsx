import { ChevronDown, ChevronUp } from 'lucide-react';

export function NumberInput({
  value,
  onChange,
  min,
  max,
  step = 1,
  className = '',
  wrapperClassName = '',
  disabled = false,
  ...props
}) {
  const handleStep = (direction) => {
    if (disabled) return;
    const numericStep = Number(step) || 1;
    const parsed = Number(value);
    const current = Number.isFinite(parsed) && value !== '' ? parsed : Number(min ?? 0);
    let next = current + direction * numericStep;

    if (min !== undefined && min !== null && next < Number(min)) {
      next = Number(min);
    }
    if (max !== undefined && max !== null && next > Number(max)) {
      next = Number(max);
    }

    onChange?.({ target: { value: String(next) } });
  };

  return (
    <div className={`relative inline-flex items-center ${wrapperClassName}`}>
      <input
        type="number"
        value={value}
        onChange={onChange}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className={`${className} pr-7`}
        {...props}
      />
      <div className="absolute right-1.5 inset-y-0 flex flex-col justify-center">
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Aumentar"
          onClick={() => handleStep(1)}
          className="h-3.5 -mb-0.5 flex items-center justify-center bg-transparent border-0 p-0 text-on-surface-variant hover:text-on-surface disabled:opacity-40 leading-none cursor-pointer transition-colors"
        >
          <ChevronUp className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          aria-label="Diminuir"
          onClick={() => handleStep(-1)}
          className="h-3.5 -mt-0.5 flex items-center justify-center bg-transparent border-0 p-0 text-on-surface-variant hover:text-on-surface disabled:opacity-40 leading-none cursor-pointer transition-colors"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

