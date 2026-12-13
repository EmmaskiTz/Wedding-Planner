import { useEffect, useState } from 'react';
import { useStore } from '../lib/store';
import type { TKey } from '../lib/i18n';
import type { OperatorState } from '../lib/types';
import { ExpenseForm } from '../pages/Budget';
import { ContributorForm, groupsOf, PaymentForm } from '../pages/Pledges';
import { Icon, type IconName } from './ui';

type Action = 'pledge' | 'payment' | 'expense';

const ACTIONS: { action: Action; icon: IconName; label: TKey }[] = [
  { action: 'pledge', icon: 'pledges', label: 'quick.new_pledge' },
  { action: 'payment', icon: 'plus', label: 'pledges.add_payment' },
  { action: 'expense', icon: 'budget', label: 'budget.add_expense' },
];

/**
 * A floating button on every page, for unlocked phones only. It opens a short
 * menu of the three most common entries, each using the same form as its page.
 */
export function QuickActions({ op }: { op: OperatorState }) {
  const { t } = useStore();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Action | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const pick = (a: Action) => { setOpen(false); setForm(a); };
  const close = () => setForm(null);

  return (
    <>
      {open && <div className="fab-scrim" onClick={() => setOpen(false)} aria-hidden="true" />}
      <div className={`fab-wrap ${open ? 'open' : ''}`}>
        {open && (
          <ul className="fab-menu" id="quick-menu">
            {ACTIONS.map((x, i) => (
              <li key={x.action} style={{ animationDelay: `${(ACTIONS.length - 1 - i) * 40}ms` }}>
                <button type="button" className="fab-item" onClick={() => pick(x.action)} autoFocus={i === ACTIONS.length - 1}>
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
          <Icon name="plus" size={26} />
        </button>
      </div>

      {form === 'pledge' && (
        <ContributorForm contributor={null} groups={groupsOf(op.contributors)} onClose={close} onCreated={() => {}} />
      )}
      {form === 'payment' && <PaymentForm op={op} payment={null} onClose={close} />}
      {form === 'expense' && <ExpenseForm categories={op.categories} expense={null} onClose={close} />}
    </>
  );
}
