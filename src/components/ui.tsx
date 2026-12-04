import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { groupDigits } from '../lib/format';
import { useStore } from '../lib/store';

// ---------------------------------------------------------------- icons

const paths: Record<string, ReactNode> = {
  home: <path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z" />,
  checklist: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M3.5 6l1.2 1.2L6.5 5M3.5 12l1.2 1.2L6.5 11M3.5 18l1.2 1.2L6.5 17" /></>,
  budget: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 14.5h2" /></>,
  pledges: <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />,
  guests: <><circle cx="9" cy="8" r="3" /><path d="M3 20a6 6 0 0 1 12 0" /><circle cx="17" cy="9" r="2.5" /><path d="M16 14.6a5 5 0 0 1 5 5.4" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  unlock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  edit: <><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  search: <><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></>,
  check: <path d="M5 12l5 5L20 7" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  offline: <><path d="M2 8.8a15 15 0 0 1 4.2-2.6M10 5.1A15 15 0 0 1 22 8.8M5 12.6a10 10 0 0 1 3.6-2.1M13.6 10a10 10 0 0 1 5.4 2.6M8.5 16.4a5 5 0 0 1 5.6-1.1" /><circle cx="12" cy="20" r="1" /><path d="M3 3l18 18" /></>,
  whatsapp: <path d="M20 11.6a8.2 8.2 0 0 1-12.1 7.2L3.5 20l1.2-4.3A8.2 8.2 0 1 1 20 11.6zM9 8.2c.2-.4.4-.4.7-.4h.5c.2 0 .4 0 .5.4l.7 1.7c.1.2.1.4 0 .5l-.4.6c-.1.2-.2.3 0 .6a6 6 0 0 0 2.8 2.4c.3.1.4.1.6-.1l.6-.7c.2-.2.3-.2.5-.1l1.7.8c.2.1.4.2.4.3 0 .5-.1 1.2-.6 1.6-.5.4-1.2.6-2 .4a8.8 8.8 0 0 1-5.3-4.4c-.6-1-.8-2.4-.2-3.6z" />,
  share: <><circle cx="18" cy="5" r="2.5" /><circle cx="6" cy="12" r="2.5" /><circle cx="18" cy="19" r="2.5" /><path d="M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4" /></>,
  restore: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  list: <path d="M4 6h16M4 12h16M4 18h10" />,
  'ios-share': <><path d="M12 3v12M8 7l4-4 4 4" /><path d="M7 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-1" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M11 18.5h2" /></>,
  download: <><path d="M12 4v11M7 10.5l5 5 5-5" /><path d="M4 19h16" /></>,
};

export function Icon({ name, size = 18 }: { name: keyof typeof paths; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="icon">
      {paths[name]}
    </svg>
  );
}

export type IconName = keyof typeof paths;

// ---------------------------------------------------------------- ornaments (from the design)

// Fixed positions so the sparkles never jump between renders: [left %, size px, delay s, duration s].
const sparkles: [number, number, number, number][] = [
  [6, 3, 0, 19], [14, 2, 7, 23], [23, 4, 3, 21], [31, 2, 12, 26], [39, 3, 5, 20],
  [47, 2, 15, 24], [55, 4, 1, 22], [63, 2, 9, 27], [71, 3, 4, 19], [79, 2, 13, 25],
  [87, 4, 6, 21], [94, 2, 10, 23], [18, 3, 17, 28], [68, 3, 18, 24],
];

// [top %, size px, delay s, duration s, colour]
const petals: [number, number, number, number, 'blush' | 'ivory' | 'gold'][] = [
  // Delays are spread across each petal's own cycle so they never bunch on one side.
  [4, 12, 0, 11, 'blush'], [18, 10, 7, 13, 'ivory'], [32, 13, 2.6, 12, 'blush'], [10, 9, 10.8, 14, 'gold'],
  [46, 11, 1.1, 10, 'blush'], [24, 10, 5.7, 13, 'ivory'], [56, 12, 10.6, 12, 'gold'], [38, 9, 5, 15, 'blush'],
  [14, 11, 7.3, 11, 'blush'],
];
// [left %, top %, delay s, wander s, blink s]
const fireflies: [number, number, number, number, number][] = [
  [8, 62, 0, 7, 3.1], [17, 34, 2, 9, 2.6], [27, 80, 1, 8, 3.8], [40, 70, 3, 10, 2.9], [63, 76, 0.5, 9, 3.4],
  [74, 40, 2.5, 7.5, 2.7], [84, 66, 1.5, 8.5, 4.2], [92, 28, 3.5, 9.5, 3.0], [52, 88, 1, 7, 3.6], [33, 18, 4, 10.5, 2.8],
];

/** Petals blowing across the home hero card, with fireflies blinking among them. Sits behind the text. */
export function HeroFx() {
  return (
    <div className="hero-fx" aria-hidden="true">
      {petals.map(([top, size, delay, dur, tone], i) => (
        <span key={`p${i}`} className="petal-path" style={{ top: `${top}%`, animationDelay: `-${delay}s`, animationDuration: `${dur}s` }}>
          <span className={`petal petal-${tone}`} style={{ width: size, height: size * 1.35, animationDuration: `${dur / 3.5}s` }} />
        </span>
      ))}
      {fireflies.map(([left, top, delay, wander, blink], i) => (
        <span
          key={`f${i}`}
          className={`firefly ${i % 2 ? 'firefly-b' : ''}`}
          style={{ left: `${left}%`, top: `${top}%`, animationDuration: `${wander}s, ${blink}s`, animationDelay: `-${delay}s, -${delay * 0.7}s` }}
        />
      ))}
    </div>
  );
}

/** Slow-moving glows and rising gold sparkles behind the app. Still when reduced motion is asked for. */
export function Backdrop() {
  return (
    <div className="backdrop" aria-hidden="true">
      <div className="glow glow-gold" />
      <div className="glow glow-blue" />
      <div className="glow glow-cream" />
      {sparkles.map(([left, size, delay, dur], i) => (
        <span
          key={i}
          className="sparkle"
          style={{ left: `${left}%`, width: size, height: size, animationDelay: `-${delay}s`, animationDuration: `${dur}s` }}
        />
      ))}
    </div>
  );
}

export function Floral({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 420 420" aria-hidden="true" className={className}>
      <g fill="#D8C29B">
        <path d="M310 210 C 250 180 170 120 120 30 C 190 80 260 140 310 210 Z" />
        <path d="M315 205 C 290 150 260 80 250 0 C 285 70 305 140 315 205 Z" />
        <path d="M305 215 C 230 210 140 190 60 140 C 150 170 230 190 305 215 Z" />
        <path d="M320 200 C 330 140 350 80 390 20 C 365 90 345 150 320 200 Z" />
      </g>
      <g fill="none" stroke="#B89B6E" strokeWidth="1">
        <path d="M310 210 C 240 150 180 100 120 30" />
        <path d="M315 205 C 290 130 265 70 250 0" />
        <path d="M305 215 C 220 195 140 170 60 140" />
      </g>
      <g transform="translate(330 140)">
        <path d="M0 0 L -93.5 -54 A108 108 0 0 1 36.9 -101.5 Z" fill="#E8D6B6" />
        <g stroke="#C9AE84" strokeWidth="1.4">
          <path d="M0 0L-93.5 -54M0 0L-82.7 -69.4M0 0L-69.4 -82.7M0 0L-54 -93.5M0 0L-36.9 -101.5M0 0L-18.8 -106.4M0 0L0 -108M0 0L18.8 -106.4M0 0L36.9 -101.5" />
        </g>
      </g>
      <path d="M300 220 Q 200 230 120 300" fill="none" stroke="#7E948C" strokeWidth="2" />
      <g fill="#9AAFA6">
        <ellipse cx="262" cy="216" rx="10" ry="5" transform="rotate(-20 262 216)" />
        <ellipse cx="262" cy="234" rx="10" ry="5" transform="rotate(20 262 234)" />
        <ellipse cx="226" cy="227" rx="10" ry="5" transform="rotate(-25 226 227)" />
        <ellipse cx="226" cy="246" rx="10" ry="5" transform="rotate(25 226 246)" />
        <ellipse cx="192" cy="243" rx="10" ry="5" transform="rotate(-30 192 243)" />
        <ellipse cx="192" cy="262" rx="10" ry="5" transform="rotate(30 192 262)" />
        <ellipse cx="160" cy="263" rx="9" ry="5" transform="rotate(-35 160 263)" />
        <ellipse cx="160" cy="282" rx="9" ry="5" transform="rotate(35 160 282)" />
      </g>
      <g transform="translate(330 235)">
        <circle r="42" fill="#F1E8D8" />
        <path d="M0 -8 a8 8 0 1 1 -8 8 a19 19 0 1 1 19 -19 a29 29 0 1 1 -29 29" fill="none" stroke="#D3C3A6" strokeWidth="2" />
      </g>
      <g transform="translate(262 262)">
        <circle r="32" fill="#3B5C88" />
        <path d="M0 -6 a6 6 0 1 1 -6 6 a14 14 0 1 1 14 -14 a22 22 0 1 1 -22 22" fill="none" stroke="#27466F" strokeWidth="2" />
      </g>
      <g transform="translate(362 312)">
        <circle r="30" fill="#6E87A8" />
        <g stroke="#4F6A8E" strokeWidth="2">
          <path d="M0 0L30 0M0 0L26 15M0 0L15 26M0 0L0 30M0 0L-15 26M0 0L-26 15M0 0L-30 0M0 0L-26 -15M0 0L-15 -26M0 0L0 -30M0 0L15 -26M0 0L26 -15" />
        </g>
        <circle r="9" fill="#4F6A8E" />
      </g>
      <g transform="translate(300 305)">
        <circle r="17" fill="#EDE3D2" />
        <path d="M0 -3 a3 3 0 1 1 -3 3 a8 8 0 1 1 8 -8" fill="none" stroke="#D3C3A6" strokeWidth="1.5" />
      </g>
    </svg>
  );
}

export function Divider() {
  return (
    <svg width="200" height="14" viewBox="0 0 220 14" aria-hidden="true" className="divider">
      <path d="M0 7H96M124 7H220" stroke="#B8945A" strokeWidth="1" />
      <path d="M110 0L117 7L110 14L103 7Z" fill="#B8945A" />
      <circle cx="92" cy="7" r="2" fill="#B8945A" />
      <circle cx="128" cy="7" r="2" fill="#B8945A" />
    </svg>
  );
}

// ---------------------------------------------------------------- layout pieces

export function Card({ children, className = '', as: As = 'section', ...rest }:
  { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'form' } & Record<string, unknown>) {
  return <As className={`card ${className}`} {...rest}>{children}</As>;
}

export function Kicker({ children }: { children: ReactNode }) {
  return <p className="kicker">{children}</p>;
}

export function Bar({ value, color, thick }: { value: number; color?: string; thick?: boolean }) {
  return (
    <div className={`bar ${thick ? 'bar-thick' : ''}`} aria-hidden="true">
      <div style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
    </div>
  );
}

export function Stat({ label, value, sub, dark }: { label: string; value: ReactNode; sub?: ReactNode; dark?: boolean }) {
  return (
    <div className={`stat ${dark ? 'stat-dark' : 'card'}`}>
      <span className="stat-label">{label}</span>
      <span className="stat-value">{value}{sub && <span className="stat-sub"> {sub}</span>}</span>
    </div>
  );
}

export function Pill({ children, tone }: { children: ReactNode; tone: string }) {
  return <span className={`pill ${tone}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

export function Button({ children, icon, variant = 'primary', small, ...rest }:
  { children?: ReactNode; icon?: IconName; variant?: 'primary' | 'ghost' | 'light' | 'danger' | 'gold'; small?: boolean }
  & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className={`btn btn-${variant} ${small ? 'btn-small' : ''}`} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

export function IconButton({ icon, label, ...rest }: { icon: IconName; label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" className="icon-btn" aria-label={label} title={label} {...rest}>
      <Icon name={icon} />
    </button>
  );
}

// ---------------------------------------------------------------- form fields

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: (id: string) => ReactNode; wide?: boolean }) {
  const id = useId();
  return (
    <div className={`field ${wide ? 'field-wide' : ''}`}>
      <label htmlFor={id}>{label}</label>
      {children(id)}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

export function AmountInput({ id, value, onChange, required, autoFocus }:
  { id?: string; value: string; onChange: (v: string) => void; required?: boolean; autoFocus?: boolean }) {
  return (
    <input id={id} type="text" inputMode="numeric" autoComplete="off" placeholder="0" value={value} required={required}
      autoFocus={autoFocus} onChange={(e) => onChange(groupDigits(e.target.value))} />
  );
}

export function Chips<V extends string>({ options, value, onChange, label }:
  { options: { value: V; label: string; count?: number }[]; value: V; onChange: (v: V) => void; label: string }) {
  return (
    <div className="chips" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={`chip ${value === o.value ? 'chip-on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}{typeof o.count === 'number' && <span className="chip-count">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

export function Segmented<V extends string>({ options, value, onChange, label }:
  { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; label: string }) {
  return (
    <div className="segmented" role="tablist" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="tab" aria-selected={value === o.value}
          className={value === o.value ? 'on' : ''} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------- dialogs

/** A modal sheet: slides up on phones, centred on wide screens. Mount it to open it. */
export function Sheet({ title, onClose, children, footer }:
  { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    document.body.classList.add('sheet-open');
    return () => document.body.classList.remove('sheet-open');
  }, []);
  return (
    <dialog ref={ref} className="sheet" aria-label={title}
      onCancel={(e) => { e.preventDefault(); closeRef.current(); }}
      onClick={(e) => { if (e.target === ref.current) closeRef.current(); }}>
      <div className="sheet-inner">
        <header className="sheet-head">
          <h2>{title}</h2>
          <IconButton icon="close" label="Close" onClick={() => closeRef.current()} />
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** A form inside a sheet with Save and Cancel; disables Save while saving. */
export function FormSheet({ title, onClose, onSubmit, children, extra, saveLabel }:
  { title: string; onClose: () => void; onSubmit: () => Promise<boolean | void>; children: ReactNode; extra?: ReactNode; saveLabel?: string }) {
  const { t } = useStore();
  const [busy, setBusy] = useState(false);
  const formId = useId();
  return (
    <Sheet title={title} onClose={onClose} footer={
      <>
        {extra}
        <span className="grow" />
        <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <button type="submit" form={formId} className="btn btn-primary" disabled={busy}>
          {busy ? t('common.saving') : (saveLabel ?? t('common.save'))}
        </button>
      </>
    }>
      <form id={formId} className="form" onSubmit={async (e) => {
        e.preventDefault();
        if (busy) return;
        setBusy(true);
        try {
          const ok = await onSubmit();
          if (ok !== false) onClose();
        } finally {
          setBusy(false);
        }
      }}>
        {children}
      </form>
    </Sheet>
  );
}

/** Ask before something destructive. Returns [dialog element, ask()]. */
export function useConfirm(): [ReactNode, (message: string, confirmLabel?: string) => Promise<boolean>] {
  const { t } = useStore();
  const [state, setState] = useState<{ message: string; label?: string; resolve: (v: boolean) => void } | null>(null);
  const ask = (message: string, label?: string) => new Promise<boolean>((resolve) => setState({ message, label, resolve }));
  const done = (v: boolean) => { state?.resolve(v); setState(null); };
  const node = state ? (
    <Sheet title={t('common.delete')} onClose={() => done(false)} footer={
      <>
        <span className="grow" />
        <Button variant="ghost" onClick={() => done(false)}>{t('common.cancel')}</Button>
        <Button variant="danger" autoFocus onClick={() => done(true)}>{state.label ?? t('common.yes_delete')}</Button>
      </>
    }>
      <p className="confirm-text">{state.message}</p>
    </Sheet>
  ) : null;
  return [node, ask];
}

export function Toasts() {
  const { toasts } = useStore();
  return (
    <div className="toasts" role="status" aria-live="polite">
      {toasts.map((x) => <div key={x.id} className={`toast toast-${x.kind}`}>{x.text}</div>)}
    </div>
  );
}
