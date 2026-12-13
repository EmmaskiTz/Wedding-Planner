import { useMemo, useState } from 'react';
import { budgetTotals, PoolPanel } from '../components/shared';
import { AmountInput, Bar, Button, Card, Empty, Field, FormSheet, Kicker, useConfirm } from '../components/ui';
import { api } from '../lib/api';
import { groupDigits, money, parseAmount, pct, shortDate, signedMoney, todayISO } from '../lib/format';
import { useStore } from '../lib/store';
import { METHODS, type Category, type Expense, type Method } from '../lib/types';

export function Budget() {
  const { data, op, t, lang } = useStore();
  const [editCat, setEditCat] = useState<Category | 'new' | null>(null);
  const [editExp, setEditExp] = useState<{ expense?: Expense; categoryId?: string } | null>(null);
  const [catFilter, setCatFilter] = useState('');
  const opNames = useMemo(() => new Map((op?.operators ?? []).map((o) => [o.id, o.name])), [op]);
  if (!data) return null;
  const { planned, spent } = budgetTotals(data);
  const remaining = planned - spent;
  const used = pct(spent, planned);
  const catNames = new Map(data.categories.map((c) => [c.id, c.name]));
  const expenses = (op?.expenses ?? []).filter((e) => !catFilter || e.category_id === catFilter);

  return (
    <div className="page">
      <div className="two-col">
        <Card className="budget-summary">
          <Kicker>{t('heading.budget')}</Kicker>
          <Bar value={used} color={used > 100 ? 'var(--danger)' : 'var(--gold-deep)'} thick />
          <div className="summary-3">
            <div><span className="lbl">{t('budget.planned')}</span><strong>{money(planned)}</strong></div>
            <div><span className="lbl">{t('budget.spent')}</span><strong>{money(spent)}</strong></div>
            <div>
              <span className="lbl">{remaining < 0 ? t('budget.over') : t('budget.remaining')}</span>
              <strong className={remaining < 0 ? 'neg' : ''}>{signedMoney(remaining)}</strong>
            </div>
          </div>
          {op && (
            <div className="actions">
              <Button icon="plus" variant="gold" onClick={() => setEditExp({})}>{t('budget.add_expense')}</Button>
              <Button icon="plus" variant="light" onClick={() => setEditCat('new')}>{t('budget.add_category')}</Button>
            </div>
          )}
          {!op && <p className="muted small">{t('budget.viewer_note')}</p>}
        </Card>
        <PoolPanel s={data} />
      </div>

      <section className="stack">
        <h2 className="section-title">{t('budget.categories')}</h2>
        <ul className="cat-grid">
          {data.categories.map((c) => {
            const p = pct(c.spent, c.planned);
            const over = c.planned > 0 && c.spent > c.planned;
            const inner = (
              <>
                <div className="row-between">
                  <span className="row-title cinzel">{c.name}</span>
                  <span className={over ? 'neg small strong' : 'muted small'}>{c.planned ? `${p}%` : ''}</span>
                </div>
                <Bar value={c.planned ? p : c.spent ? 100 : 0} color={over ? 'var(--danger)' : 'var(--gold-deep)'} />
                <div className="amounts amounts-2">
                  <div><span className="lbl">{t('budget.planned')}</span><span>{money(c.planned)}</span></div>
                  <div><span className="lbl">{t('budget.spent')}</span><span>{money(c.spent)}</span></div>
                </div>
              </>
            );
            return (
              <li key={c.id}>
                {op
                  ? <button type="button" className="row-card card" onClick={() => setEditCat(c)}>{inner}</button>
                  : <div className="row-card card">{inner}</div>}
              </li>
            );
          })}
        </ul>
      </section>

      {op && (
        <section className="stack">
          <div className="row-between wrap">
            <h2 className="section-title">{t('budget.expenses')}</h2>
            <select className="select-compact" aria-label={t('budget.category')} value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
              <option value="">{t('budget.filter_category')}</option>
              {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          {expenses.length === 0 && <Empty>{t('budget.no_expenses')}</Empty>}
          {expenses.length > 0 && (
            <p className="total-line"><strong>{money(expenses.reduce((a, e) => a + e.amount, 0))}</strong></p>
          )}
          <ul className="row-list">
            {expenses.map((e) => (
              <li key={e.id}>
                <button type="button" className="row-card card" onClick={() => setEditExp({ expense: e })}>
                  <div className="row-between">
                    <span className="row-title">{e.vendor || catNames.get(e.category_id)}</span>
                    <strong>{money(e.amount)}</strong>
                  </div>
                  <span className="row-sub">
                    {[catNames.get(e.category_id), shortDate(e.spent_on, lang), t(`method.${e.method}`),
                      e.recorded_by && t('common.by', { name: opNames.get(e.recorded_by) ?? '?' })].filter(Boolean).join(' · ')}
                  </span>
                  {e.note && <span className="row-sub">{e.note}</span>}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {editCat && <CategoryForm category={editCat === 'new' ? null : editCat} onClose={() => setEditCat(null)} />}
      {editExp && (
        <ExpenseForm categories={data.categories} expense={editExp.expense ?? null} categoryId={editExp.categoryId}
          onClose={() => setEditExp(null)} />
      )}
    </div>
  );
}

function CategoryForm({ category, onClose }: { category: Category | null; onClose: () => void }) {
  const { t, run } = useStore();
  const [name, setName] = useState(category?.name ?? '');
  const [planned, setPlanned] = useState(category ? groupDigits(String(category.planned)) : '');
  const [confirmNode, ask] = useConfirm();
  return (
    <FormSheet title={category ? t('budget.edit_category') : t('budget.add_category')} onClose={onClose}
      extra={category && (
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('budget.delete_category_confirm', { name: category.name })))) return;
          const r = await run((tok) => api.remove(tok, 'category', category.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
      )}
      onSubmit={async () => (await run((tok) => api.save(tok, 'category', {
        id: category?.id, name, planned: parseAmount(planned),
      }), 'common.saved')).ok}>
      <Field label={t('budget.category_name')}>{(id) =>
        <input id={id} value={name} required maxLength={60} autoFocus={!category} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <Field label={t('budget.planned_amount')}>{(id) =>
        <AmountInput id={id} value={planned} onChange={setPlanned} autoFocus={Boolean(category)} />}
      </Field>
      {category && <p className="muted small">{t('budget.spent')}: {money(category.spent)}</p>}
      {confirmNode}
    </FormSheet>
  );
}

export function ExpenseForm({ categories, expense, categoryId, onClose }: {
  categories: Category[]; expense: Expense | null; categoryId?: string; onClose: () => void;
}) {
  const { t, run } = useStore();
  const [cat, setCat] = useState(expense?.category_id ?? categoryId ?? '');
  const [vendor, setVendor] = useState(expense?.vendor ?? '');
  const [amount, setAmount] = useState(expense ? groupDigits(String(expense.amount)) : '');
  const [date, setDate] = useState(expense?.spent_on ?? todayISO());
  const [method, setMethod] = useState<Method>(expense?.method ?? 'cash');
  const [note, setNote] = useState(expense?.note ?? '');
  const [confirmNode, ask] = useConfirm();
  return (
    <FormSheet title={expense ? t('budget.edit_expense') : t('budget.add_expense')} onClose={onClose}
      extra={expense && (
        <Button variant="danger" icon="trash" onClick={async () => {
          if (!(await ask(t('budget.delete_expense_confirm', { amount: money(expense.amount) })))) return;
          const r = await run((tok) => api.remove(tok, 'expense', expense.id), 'common.deleted');
          if (r.ok) onClose();
        }}>{t('common.delete')}</Button>
      )}
      onSubmit={async () => (await run((tok) => api.save(tok, 'expense', {
        id: expense?.id, category_id: cat, vendor, amount: parseAmount(amount), spent_on: date, method, note,
      }), 'common.saved')).ok}>
      <Field label={t('budget.category')}>{(id) =>
        <select id={id} value={cat} required onChange={(e) => setCat(e.target.value)}>
          <option value="" disabled>{t('budget.category')}</option>
          {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>}
      </Field>
      <Field label={`${t('budget.vendor')} (${t('common.optional')})`}>{(id) =>
        <input id={id} value={vendor} maxLength={120} placeholder={t('budget.vendor_ph')} onChange={(e) => setVendor(e.target.value)} />}
      </Field>
      <div className="form-row">
        <Field label={t('common.amount')}>{(id) => <AmountInput id={id} value={amount} onChange={setAmount} required />}</Field>
        <Field label={t('common.date')}>{(id) =>
          <input id={id} type="date" value={date} required onChange={(e) => setDate(e.target.value)} />}
        </Field>
      </div>
      <Field label={t('common.method')}>{(id) =>
        <select id={id} value={method} onChange={(e) => setMethod(e.target.value as Method)}>
          {METHODS.map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}
        </select>}
      </Field>
      <Field label={`${t('common.note')} (${t('common.optional')})`}>{(id) =>
        <input id={id} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} />}
      </Field>
      {confirmNode}
    </FormSheet>
  );
}
