import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { groupDigits } from '../lib/format';
import { useStore } from '../lib/store';

// ---------------------------------------------------------------- icons

// Paths from the design where it has them; the rest keep the same 24px, round-cap style.
const paths: Record<string, ReactNode> = {
  home: <path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-9z" />,
  pledges: <path d="M12 20s-7.5-4.6-7.5-10A4.5 4.5 0 0 1 12 7.4 4.5 4.5 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" />,
  budget: <><circle cx="12" cy="12" r="9" /><path d="M12 3v9h9" /></>,
  checklist: <><path d="M9 6h11M9 12h11M9 18h11" /><path d="M3.5 6l1.5 1.5L7.5 5M3.5 12l1.5 1.5 2.5-2.5M3.5 18l1.5 1.5 2.5-2.5" /></>,
  guests: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.2a6.5 6.5 0 0 1 3.5 5.8" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></>,
  wallet: <><path d="M3 7h15a3 3 0 0 1 3 3v7a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V7z" /><path d="M3 7l3-3h11v3" /><circle cx="16.5" cy="13.5" r="1.2" /></>,
  receipt: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3z" /><path d="M9 8h6M9 12h6" /></>,
  whatsapp: <path d="M21 12a8.5 8.5 0 0 1-12.4 7.6L3 21l1.5-5.2A8.5 8.5 0 1 1 21 12z" />,
  download: <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />,
  search: <><circle cx="11" cy="11" r="6.5" /><path d="M20 20l-4.2-4.2" /></>,
  check: <path d="M5 12.5l4.5 4.5L19 7" />,
  chevron: <path d="M9 6l6 6-6 6" />,
  'chevron-down': <path d="M6 9l6 6 6-6" />,
  warning: <><path d="M12 3l10 18H2L12 3z" /><path d="M12 10v5M12 18v.01" /></>,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4z" />,
  signout: <><path d="M15 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4" /><path d="M10 16l-4-4 4-4M6 12h10" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  lock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 8 0v4" /></>,
  unlock: <><rect x="4" y="11" width="16" height="10" rx="2" /><path d="M8 11V7a4 4 0 0 1 7.5-2" /></>,
  close: <path d="M6 6l12 12M18 6L6 18" />,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 13h10l1-13M9 7V4h6v3" /></>,
  calendar: <><rect x="3" y="5" width="18" height="16" rx="2" /><path d="M16 3v4M8 3v4M3 10h18" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z" />,
  offline: <><path d="M2 8.8a15 15 0 0 1 4.2-2.6M10 5.1A15 15 0 0 1 22 8.8M5 12.6a10 10 0 0 1 3.6-2.1M13.6 10a10 10 0 0 1 5.4 2.6M8.5 16.4a5 5 0 0 1 5.6-1.1" /><circle cx="12" cy="20" r="1" /><path d="M3 3l18 18" /></>,
  restore: <><path d="M3 12a9 9 0 1 0 3-6.7L3 8" /><path d="M3 3v5h5" /></>,
  'ios-share': <><path d="M12 3v12M8 7l4-4 4 4" /><path d="M7 10H6a1 1 0 0 0-1 1v9a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-9a1 1 0 0 0-1-1h-1" /></>,
  phone: <><rect x="7" y="2.5" width="10" height="19" rx="2.2" /><path d="M11 18.5h2" /></>,
};

export type IconName = keyof typeof paths;

export function Icon({ name, size = 18, stroke = 1.8 }: { name: IconName; size?: number; stroke?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="icon">
      {paths[name]}
    </svg>
  );
}

// ---------------------------------------------------------------- layout pieces

/** Eyebrow, page title and the page's main buttons, on the night sky. */
export function PageHead({ eyebrow, title, children }: { eyebrow: ReactNode; title: ReactNode; children?: ReactNode }) {
  return (
    <div className="phead">
      <div className="phead-text">
        <p className="eyebrow">{eyebrow}</p>
        <h1 className="h1">{title}</h1>
      </div>
      {children && <div className="phead-actions">{children}</div>}
    </div>
  );
}

export function Card({ children, className = '', as: As = 'section', ...rest }:
  { children: ReactNode; className?: string; as?: 'section' | 'div' | 'article' | 'form' | 'aside' } & Record<string, unknown>) {
  return <As className={`card ${className}`} {...rest}>{children}</As>;
}

/** The small gold capitals that name a card. */
export function Kicker({ children, as: As = 'h2', id }: { children: ReactNode; as?: 'h2' | 'h3' | 'p'; id?: string }) {
  return <As className="kicker" id={id}>{children}</As>;
}

/** A link in gold text with a small chevron, such as "Open budget ›". */
export function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return <a className="more-link" href={href}>{children}<Icon name="chevron" size={14} stroke={2} /></a>;
}

export function Bar({ value, color, size = 8, min }: { value: number; color?: string; size?: number; min?: number }) {
  const w = Math.max(0, Math.min(100, value));
  return (
    <div className="bar" style={{ height: size }} aria-hidden="true">
      {w > 0 && <div style={{ width: `${w}%`, minWidth: min ?? size, background: color }} />}
    </div>
  );
}

/** A big number with its label above and a note under it. */
export function Stat({ label, value, unit, note, tone }:
  { label: ReactNode; value: ReactNode; unit?: ReactNode; note?: ReactNode; tone?: 'danger' | 'good' | 'amber' }) {
  return (
    <div className={`stat ${tone ? `stat-${tone}` : ''}`}>
      <span className="stat-l">{label}</span>
      <span className="stat-v num">{value}{unit && <span className="stat-u"> {unit}</span>}</span>
      {note && <span className="stat-n">{note}</span>}
    </div>
  );
}

export type Tone = 'red' | 'amber' | 'green' | 'blue' | 'tan' | 'grey';

/** A status chip, in one of the design's text and background pairs. */
export function Pill({ children, tone, small }: { children: ReactNode; tone: Tone; small?: boolean }) {
  return <span className={`pill pill-${tone} ${small ? 'pill-sm' : ''}`}>{children}</span>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="empty">{children}</p>;
}

/** Initials in a round chip. */
export function Avatar({ name, tone = 'blue', size }: { name: string; tone?: 'blue' | 'tan'; size?: number }) {
  const letters = name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  return (
    <span className={`avatar avatar-${tone}`} style={size ? { width: size, height: size } : undefined} aria-hidden="true">
      {letters || '?'}
    </span>
  );
}

/** Swatches that name the colours of a bar. */
export function Legend({ items }: { items: { color: string; label: ReactNode; border?: boolean }[] }) {
  return (
    <div className="legend">
      {items.map((x, i) => (
        <span key={i}><i style={{ background: x.color }} className={x.border ? 'with-border' : ''} />{x.label}</span>
      ))}
    </div>
  );
}

export type ButtonVariant = 'primary' | 'gold' | 'outline' | 'light' | 'ghost' | 'danger';

/**
 * primary: ink pill. gold: the main action. outline: gold outline on the night sky.
 * light: ivory field pill on cards. ghost: text only. danger: red text on ivory.
 * `caps` uses the Cinzel capitals of the page buttons.
 */
export function Button({ children, icon, variant = 'primary', small, caps, block, className = '', ...rest }:
  { children?: ReactNode; icon?: IconName; variant?: ButtonVariant; small?: boolean; caps?: boolean; block?: boolean }
  & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" {...rest}
      className={`btn btn-${variant} ${small ? 'btn-small' : ''} ${caps ? 'btn-caps' : ''} ${block ? 'btn-block' : ''} ${className}`}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}

/** A round icon-only button. `solid` is the ink version. */
export function IconButton({ icon, label, solid, plain, ...rest }:
  { icon: IconName; label: string; solid?: boolean; plain?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} title={label} {...rest}
      className={`icon-btn ${solid ? 'icon-btn-solid' : ''} ${plain ? 'icon-btn-plain' : ''} ${rest.className ?? ''}`}>
      <Icon name={icon} />
    </button>
  );
}

/** An on/off switch, drawn from a checkbox. */
/** The gold round add button on phones, for a page with one thing to add. */
export function Fab({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="fab-wrap">
      <button type="button" className="fab" aria-label={label} title={label} onClick={onClick}>
        <Icon name="plus" size={26} stroke={2} />
      </button>
    </div>
  );
}

export function Switch({ id, checked, onChange }: { id?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return <input id={id} className="sw" type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} />;
}

export function SearchBox({ value, onChange, placeholder, label }:
  { value: string; onChange: (v: string) => void; placeholder: string; label: string }) {
  return (
    <label className="search">
      <span className="sr">{label}</span>
      <Icon name="search" />
      <input type="search" placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </label>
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

/** Filter pills: the chosen one is ink. A count shows after the label. */
export function Chips<V extends string>({ options, value, onChange, label, fill }:
  { options: { value: V; label: string; count?: number }[]; value: V; onChange: (v: V) => void; label: string; fill?: boolean }) {
  return (
    <div className={`chips ${fill ? 'chips-fill' : ''}`} role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value}
          className={`chip ${value === o.value ? 'chip-on' : ''}`} onClick={() => onChange(o.value)}>
          {o.label}{typeof o.count === 'number' && <span className="chip-count num">{o.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Two or three choices in one pill; `dark` sits on the night sky. */
export function Segmented<V extends string>({ options, value, onChange, label, dark, fill }:
  { options: { value: V; label: string }[]; value: V; onChange: (v: V) => void; label: string; dark?: boolean; fill?: boolean }) {
  return (
    <div className={`segmented ${dark ? 'segmented-dark' : ''} ${fill ? 'segmented-fill' : ''}`} role="tablist" aria-label={label}>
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
          <IconButton icon="close" label="Close" plain onClick={() => closeRef.current()} />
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
