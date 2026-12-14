import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import type { TKey } from '../lib/i18n';
import type { OperatorState } from '../lib/types';
import { ExpenseForm } from '../pages/Budget';
import { ContributorForm, groupsOf, PaymentForm } from '../pages/Pledges';
import { Icon, type IconName } from './ui';

export type QuickAction = 'pledge' | 'payment' | 'expense';

export const QUICK: { action: QuickAction; icon: IconName; label: TKey }[] = [
  { action: 'payment', icon: 'wallet', label: 'pledges.add_payment' },
  { action: 'pledge', icon: 'pledges', label: 'quick.new_pledge' },
  { action: 'expense', icon: 'receipt', label: 'budget.add_expense' },
];

/** The form for one of the three common entries, the same one each page uses. */
export function QuickForm({ op, action, onClose }: { op: OperatorState; action: QuickAction; onClose: () => void }) {
  if (action === 'pledge') {
    return <ContributorForm contributor={null} groups={groupsOf(op.contributors)} onClose={onClose} onCreated={() => {}} />;
  }
  if (action === 'payment') return <PaymentForm op={op} payment={null} onClose={onClose} />;
  return <ExpenseForm categories={op.categories} expense={null} onClose={onClose} />;
}

/**
 * The gold round button on phones, for unlocked phones only. It opens a short
 * menu of the three most common entries. Wide screens have these as page buttons.
 */
export function QuickActions({ op }: { op: OperatorState }) {
  const { t } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<QuickAction | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const items = [...QUICK].reverse();

  return (
    <>
      {open && <div className="fab-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className={`fab-wrap ${open ? 'open' : ''}`}>
        {open && (
          <ul className="fab-menu" id="quick-menu">
            {items.map((x, i) => (
              <li key={x.action} style={{ animationDelay: `${(items.length - 1 - i) * 40}ms` }}>
                <button type="button" className="fab-item" onClick={() => { setOpen(false); setForm(x.action); }}
                  autoFocus={i === items.length - 1}>
                  <span>{t(x.label)}</span>
                  <span className="fab-item-icon"><Icon name={x.icon} /></span>
                </button>
              </li>
            ))}
          </ul>
        )}
        <button type="button" className="fab" aria-expanded={open} aria-controls="quick-menu"
          aria-label={open ? t('common.close') : t('quick.open')} title={open ? t('common.close') : t('quick.open')}
          onClick={() => setOpen((v) => !v)}>
          <Icon name="plus" size={26} stroke={2} />
        </button>
      </div>
      {form && <QuickForm op={op} action={form} onClose={() => setForm(null)} />}
    </>
  );
}
