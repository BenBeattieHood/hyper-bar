import type { LucideIcon } from 'lucide-react';
import { useRef, type KeyboardEvent } from 'react';

export interface SwitchOption<T extends string> {
  value: T;
  label: string;
  title: string;
  Icon: LucideIcon;
}

/** A row of radio buttons, moved through with the arrow keys. */
export function SegmentedSwitch<T extends string>({ label: groupLabel, options, value, onChange, className }: {
  label: string;
  /** Classes besides `mode-switch`, such as one for a smaller size. */
  className?: string;
  options: SwitchOption<T>[];
  value: T;
  onChange(value: T): void;
}) {
  const optionRefs = useRef(new Map<T, HTMLButtonElement>());

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
    if (step === undefined) return;
    event.preventDefault();
    const index = options.findIndex((option) => option.value === value);
    const next = options[(index + step + options.length) % options.length]!.value;
    optionRefs.current.get(next)?.focus();
    onChange(next);
  };

  return (
    <div className={`mode-switch${className ? ` ${className}` : ''}`} role="radiogroup" aria-label={groupLabel} onKeyDown={onKeyDown}>
      {options.map(({ value: option, label, title, Icon }) => {
        const checked = option === value;
        return (
          <button
            key={option}
            ref={(element) => {
              if (element) optionRefs.current.set(option, element);
              else optionRefs.current.delete(option);
            }}
            className={`mode-option is-${option}`}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={checked ? 0 : -1}
            title={title}
            onClick={() => {
              if (!checked) onChange(option);
            }}
          >
            <Icon size={14} strokeWidth={2.2} aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}
