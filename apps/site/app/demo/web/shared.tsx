import type { CSSProperties, ReactNode } from 'react';

/** A stable number from `text`, so the same name always draws the same colours. */
export function seed(text: string): number {
  let hash = 2166136261;
  for (const character of text) hash = Math.imul(hash ^ character.codePointAt(0)!, 16777619);
  return hash >>> 0;
}

/** A hue from 0 to 359 picked by `text`. */
export const hueFor = (text: string) => seed(text) % 360;

interface ArtProps {
  /** Rounds the corners by this many pixels. */
  radius?: number;
  /** Picks the colours; the same seed always paints the same picture. */
  seed: string;
  style?: CSSProperties;
  className?: string;
  children?: ReactNode;
}

/**
 * A picture painted with gradients alone, as demo sites load no images: a
 * sky-to-ground wash with a sun or two soft shapes, coloured by `seed`.
 */
export function Art({ children, className, radius = 0, seed: text, style }: ArtProps) {
  const hue = hueFor(text);
  const second = (hue + 40 + (seed(text) % 80)) % 360;
  const x = 20 + (seed(`${text}x`) % 60);
  const y = 20 + (seed(`${text}y`) % 40);
  return (
    <div
      aria-hidden="true"
      className={className}
      data-demo-art=""
      style={{
        background: [
          `radial-gradient(circle at ${x}% ${y}%, hsl(${(hue + 30) % 360} 90% 85% / .95) 0 9%, transparent 10%)`,
          `radial-gradient(ellipse at 30% 110%, hsl(${second} 45% 38% / .85) 0 35%, transparent 36%)`,
          `radial-gradient(ellipse at 85% 115%, hsl(${second} 40% 30% / .9) 0 40%, transparent 41%)`,
          `linear-gradient(180deg, hsl(${hue} 70% 72%), hsl(${second} 60% 55%))`,
        ].join(', '),
        borderRadius: radius,
        ...style,
      }}
    >{children}</div>
  );
}

/** A round badge with a person's initials, coloured by their name. */
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0]!.toUpperCase()).join('');
  return (
    <span
      aria-hidden="true"
      data-demo-avatar=""
      style={{
        alignItems: 'center',
        background: `hsl(${hueFor(name)} 55% 45%)`,
        borderRadius: '50%',
        color: '#fff',
        display: 'inline-flex',
        flex: 'none',
        fontSize: size * 0.4,
        fontWeight: 600,
        height: size,
        justifyContent: 'center',
        width: size,
      }}
    >{initials}</span>
  );
}
