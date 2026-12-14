import { useRef, useState, type ReactNode, type ButtonHTMLAttributes, type CSSProperties } from 'react';
import '../styles/segmented.css';
import { Icon, type IconName } from './Icon';
import { EmojiText } from './EmojiIcon';
import { back } from '../lib/ui';
import { getState } from '../lib/store';
import { haptic } from '../lib/native';
import { playSound } from '../lib/fx';
import { t } from '../lib/i18n';

export const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');

export function tap(kind: 'light' | 'medium' = 'light') {
  const s = getState().settings;
  void haptic(kind, s.haptics);
  playSound('tap', s.sound && kind === 'medium');
}

/**
 * Buttons are full pills. `primary` is the black pill used for most actions, `honey` is reserved
 * for the single "save" call to action on a screen, `outline` is the white bordered pill.
 */
type BtnVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger' | 'accent' | 'dark' | 'honey';
export function Button({ variant = 'primary', size = 'md', icon, children, className, block, onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; icon?: IconName; block?: boolean }) {
  const v: Record<BtnVariant, string> = {
    primary: 'bg-primary text-primary-foreground hover:bg-primary/90',
    secondary: 'bg-muted text-foreground hover:bg-accent',
    outline: 'border border-input bg-card text-foreground hover:bg-muted',
    ghost: 'bg-transparent text-foreground hover:bg-muted',
    danger: 'bg-destructive text-white hover:bg-destructive/90',
    accent: 'bg-primary text-primary-foreground hover:bg-primary/90',
    dark: 'bg-primary text-primary-foreground hover:bg-primary/90',
    honey: 'bg-honey text-honey-foreground hover:bg-honey/90',
  };
  const s = { sm: 'h-11 px-4 text-[14px] gap-1.5', md: 'h-11 px-5 text-[15px] gap-2', lg: 'h-[52px] px-6 text-[15px] gap-2' }[size];
  return (
    <button
      {...rest}
      onClick={(e) => {
        tap();
        onClick?.(e);
      }}
      className={cx('press inline-flex items-center justify-center rounded-full font-semibold whitespace-nowrap disabled:opacity-45 disabled:pointer-events-none', v[variant], s, block && 'w-full', className)}
    >
      {icon && <Icon name={icon} size={18} />}
      {children}
    </button>
  );
}

/** Round icon button (back, edit, share, add): the app's one 36px disc with a 44px hit area. */
// `size` is accepted for older callers and ignored, so every round button matches
export function IconButton({ icon, onClick, className, label }: { icon: IconName; onClick?: () => void; className?: string; label: string; size?: number }) {
  return (
    <button
      aria-label={label}
      onClick={() => {
        tap();
        onClick?.();
      }}
      className={cx('press icon-btn', className)}
    >
      <Icon name={icon} size={18} />
    </button>
  );
}

/**
 * Segmented control: a soft track with one white thumb that slides under the selected label
 * (styles in src/styles/segmented.css). Pass a `bg-*` class to change the track. `tone="dark"` is
 * the variant for the dark hero: a glass track with a white pill thumb.
 */
export function Segmented<T extends string>({ value, options, onChange, className, tone = 'light' }: { value: T; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; className?: string; tone?: 'light' | 'dark' }) {
  const [pressed, setPressed] = useState(false);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);
  const n = options.length;
  const sel = Math.max(0, options.findIndex((o) => o.value === value));
  const choose = (k: number) => {
    tap();
    onChange(options[k].value);
  };
  return (
    <div
      role="tablist"
      className={cx('seg', tone === 'dark' ? 'seg-dark' : !className?.includes('bg-') && 'bg-accent', className)}
      style={{ '--seg-n': n, '--seg-i': sel } as CSSProperties}
      data-pressed={pressed || undefined}
      onPointerDown={() => setPressed(true)}
      onPointerUp={() => setPressed(false)}
      onPointerCancel={() => setPressed(false)}
      onPointerLeave={() => setPressed(false)}
      onKeyDown={(e) => {
        if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
        e.preventDefault();
        const k = (sel + (e.key === 'ArrowRight' ? 1 : -1) + n) % n;
        choose(k);
        tabs.current[k]?.focus();
      }}
    >
      <span className="seg-thumb" aria-hidden="true" />
      {options.map((o, k) => (
        <button
          key={o.value}
          ref={(el) => {
            tabs.current[k] = el;
          }}
          type="button"
          role="tab"
          aria-selected={k === sel}
          tabIndex={k === sel ? 0 : -1}
          onClick={() => choose(k)}
          className="seg-tab"
        >
          {/* the hidden bold copy reserves the selected width, so labels never shift */}
          <span className="seg-label">
            <span className="seg-text">{o.label}</span>
            <span className="seg-bold" aria-hidden="true">
              {o.label}
            </span>
          </span>
        </button>
      ))}
    </div>
  );
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={() => {
        tap();
        onChange(!on);
      }}
      className={cx('relative h-7 w-12 shrink-0 rounded-full transition-colors', on ? 'bg-primary' : 'bg-input')}
    >
      <span className={cx('absolute top-[2px] left-[2px] h-6 w-6 rounded-full bg-card transition-transform', on && 'translate-x-5')} />
    </button>
  );
}

/** A number, shown as is (no count-up). `duration` is accepted for compatibility and ignored. */
export function AnimatedNumber({ value, format, className, render }: { value: number; format: (n: number) => string; duration?: number; className?: string; render?: (text: string) => ReactNode }) {
  const text = format(value);
  return <span className={cx('num', className)}>{render ? render(text) : text}</span>;
}

/** Circular progress (static). `delay` is accepted for compatibility and ignored. */
export function Ring({ pct, size = 64, stroke = 6, color = 'var(--honey)', track = 'var(--track)', children }: { pct: number; size?: number; stroke?: number; color?: string; track?: string; children?: ReactNode; delay?: number }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke={track} strokeWidth={stroke} fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={color} strokeWidth={stroke} fill="none" strokeLinecap="round" className={color.includes('honey') ? 'glow-mark' : undefined} strokeDasharray={c} strokeDashoffset={c * (1 - Math.min(100, Math.max(0, pct)) / 100)} />
      </svg>
      {children && <div className="absolute inset-0 grid place-items-center">{children}</div>}
    </div>
  );
}

/** Linear progress (static): a thin honey bar on the neutral track, at most 8px tall. */
export function Bar({ pct, color = 'var(--honey)', height = 6, track = 'var(--track)', className, label }: { pct: number; color?: string; height?: number; track?: string; delay?: number; className?: string; label?: string }) {
  const h = Math.min(height, 8);
  return (
    <div className={cx('w-full overflow-hidden rounded-full', className)} style={{ height: h, background: track }} role={label ? 'img' : undefined} aria-label={label}>
      <div className="h-full rounded-full" style={{ width: `${Math.min(100, Math.max(pct > 0 ? 2 : 0, pct))}%`, background: color }} />
    </div>
  );
}

/** Section: a 16/22 title with an optional quiet action ("See all") on the right. */
export function Section({ title, action, onAction, children, className }: { title: string; action?: string; onAction?: () => void; children: ReactNode; className?: string }) {
  return (
    <section className={cx('flex flex-col gap-2.5', className)}>
      <div className="flex min-h-[22px] items-center justify-between">
        <h2 className="section-title">{title}</h2>
        {action && (
          <button
            onClick={() => {
              tap();
              onAction?.();
            }}
            className="press -my-[11px] flex h-11 items-center px-0.5 text-[15px] font-normal text-muted-foreground hover:text-foreground"
          >
            {action}
          </button>
        )}
      </div>
      {children}
    </section>
  );
}

export function Pill({ children, tone = 'neutral', className, style }: { children: ReactNode; tone?: 'neutral' | 'brand' | 'success' | 'accent' | 'danger' | 'glass'; className?: string; style?: CSSProperties }) {
  const t = {
    neutral: 'bg-muted text-muted-foreground',
    brand: 'bg-muted text-foreground',
    success: 'bg-honey-tint text-honey-ink',
    accent: 'bg-honey-tint text-honey-ink',
    danger: 'bg-destructive/12 text-destructive',
    glass: 'bg-muted text-foreground',
  }[tone];
  return (
    <span style={style} className={cx('inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[12px] leading-4 font-semibold whitespace-nowrap', t, className)}>
      {children}
    </span>
  );
}

/** Header for pushed pages: a 44px round bordered back button, a centred title, an optional action. */
export function PageHeader({ title, right, sub, muted }: { title: string; right?: ReactNode; sub?: string; muted?: boolean }) {
  return (
    <div className="pt-safe sticky top-0 z-20 bg-background px-5 pb-3">
      <div className="grid min-h-11 grid-cols-[36px_1fr_36px] items-center gap-3 pt-1.5">
        <button
          aria-label={t('common.back')}
          onClick={() => {
            tap();
            back();
          }}
          className="press icon-btn"
        >
          <Icon name="left" size={18} />
        </button>
        <div className="min-w-0 text-center">
          <h1 className={cx('truncate', muted ? 'text-[15px] font-semibold text-muted-foreground' : 'text-[16px] leading-[22px] font-bold tracking-tight')}>
            <EmojiText text={title} />
          </h1>
          {sub && <p className="truncate text-[12px] text-muted-foreground">{sub}</p>}
        </div>
        <div className="flex justify-end">{right}</div>
      </div>
    </div>
  );
}

/** Title row for the top-level tab screens: 26/32 title, optional caption, actions on the right. */
export function ScreenTitle({ title, sub, right, className }: { title: string; sub?: ReactNode; right?: ReactNode; className?: string }) {
  return (
    <header className={cx('flex min-h-11 items-center justify-between gap-3 pt-2', className)}>
      <div className="min-w-0">
        <h1 className="text-[28px] leading-[34px] font-extrabold tracking-[-0.02em]">{title}</h1>
        {sub && <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{sub}</p>}
      </div>
      {right && <div className="flex shrink-0 items-center gap-2">{right}</div>}
    </header>
  );
}

export type Tint = 'honey' | 'mint' | 'lilac' | 'sky' | 'rose' | 'card';
export const tintBg = (tint: Tint) => (tint === 'card' ? 'var(--card)' : `var(--tint-${tint})`);

/** Stat tile: a label, one big number and a caption. Renders as a button when it has an onClick. */
export function StatTile({ icon, iconClass, label, value, sub, tint = 'card', onClick, children, className }: { icon: IconName; iconClass?: string; label: string; value: ReactNode; sub?: ReactNode; tint?: Tint; onClick?: () => void; children?: ReactNode; className?: string }) {
  const body = (
    <>
      <span className="flex items-center gap-2.5">
        <span className={cx('chip h-10 w-10', iconClass ?? 'text-foreground')}>
          <Icon name={icon} size={20} />
        </span>
        <span className="min-w-0 truncate text-[13px] font-medium text-muted-foreground">{label}</span>
      </span>
      <span className="num mt-3 block truncate text-[22px] leading-tight font-bold tracking-[-0.03em]">{value}</span>
      {sub && <span className="mt-0.5 block truncate text-[12px] text-muted-foreground">{sub}</span>}
      {children}
    </>
  );
  const cls = cx('card block p-4 text-left', className);
  const style = { background: tintBg(tint) };
  return onClick ? (
    <button
      onClick={() => {
        tap();
        onClick();
      }}
      className={cx('press w-full', cls)}
      style={style}
    >
      {body}
    </button>
  ) : (
    <div className={cls} style={style}>
      {body}
    </div>
  );
}

/** 7-day strip: one pill per day with the weekday and date. Saved days are honey, today is ringed in ink. */
export function WeekStrip({ days, onDay, size = 'md' }: { days: { key: string; label: string; date: number; on: boolean; today: boolean }[]; onDay?: (key: string) => void; size?: 'sm' | 'md' }) {
  const sm = size === 'sm';
  return (
    <div className="grid grid-cols-7 gap-1.5">
      {days.map((d) => {
        const Tag = onDay ? 'button' : 'div';
        return (
          <Tag
            key={d.key}
            {...(onDay ? { onClick: () => (tap(), onDay(d.key)), 'aria-label': `${d.label} ${d.date}` } : {})}
            className={cx(
              'flex flex-col items-center rounded-full transition-colors',
              sm ? 'gap-1 py-1.5' : 'gap-1.5 pt-2 pb-2.5',
              onDay && 'press',
              d.on ? 'bg-honey text-honey-foreground' : d.today ? 'bg-card text-foreground shadow-[inset_0_0_0_2px_var(--foreground)]' : 'bg-muted text-muted-foreground',
            )}
          >
            <span className="text-[12px] font-medium">{d.label}</span>
            <span className={cx('grid place-items-center', sm ? 'h-5 w-5' : 'h-6 w-6')}>
              {d.on ? <Icon name="check" size={sm ? 12 : 14} stroke={2.4} /> : <span className="num text-[13px] font-semibold">{d.date}</span>}
            </span>
          </Tag>
        );
      })}
    </div>
  );
}

export function Stat({ label, value, sub, accent }: { label: string; value: ReactNode; sub?: ReactNode; accent?: string }) {
  return (
    <div className="card p-4">
      <p className="text-[12px] font-medium text-muted-foreground">{label}</p>
      <p className="num mt-1 text-[20px] font-bold tracking-tight" style={{ color: accent }}>
        {value}
      </p>
      {sub && <p className="mt-0.5 text-[12px] text-muted-foreground">{sub}</p>}
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow mb-2 block">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[12px] text-muted-foreground">{hint}</span>}
    </label>
  );
}

/** Rich text: **bold**, *italic*, newlines; emoji and [[icon]] tokens become outline icons */
export function Rich({ text }: { text: string }) {
  return (
    <>
      {text.split('\n').map((line, i) => (
        <span key={i} className="block min-h-[0.6em]">
          {line.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, j) =>
            part.startsWith('**') ? (
              <strong key={j} className="font-bold">
                <EmojiText text={part.slice(2, -2)} />
              </strong>
            ) : part.startsWith('*') && part.length > 2 ? (
              <em key={j}>
                <EmojiText text={part.slice(1, -1)} />
              </em>
            ) : (
              <span key={j}>
                <EmojiText text={part} />
              </span>
            ),
          )}
        </span>
      ))}
    </>
  );
}

/**
 * Round profile avatar: the uploaded photo (cropped to fill) or, without one, the first letter of
 * the name on a soft grey disc. Decorative by default (`alt=""`), since the name is always nearby.
 */
export function Avatar({ src, name, size = 44, className }: { src?: string; name: string; size?: number; className?: string }) {
  return (
    <span
      className={cx('grid shrink-0 place-items-center overflow-hidden rounded-full bg-muted font-bold text-foreground', className)}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
      aria-hidden={src ? undefined : true}
    >
      {src ? <img src={src} alt="" className="h-full w-full object-cover" draggable={false} /> : (name.trim()[0] ?? '•').toUpperCase()}
    </span>
  );
}
