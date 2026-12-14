import { useMemo, useState } from 'react';
import { QuickForm } from '../components/QuickActions';
import { budgetTotals, unbudgeted, warnUnbudgeted } from '../components/shared';
import { AmountInput, Bar, Button, Card, Empty, Fab, Field, FormSheet, Icon, Kicker, Legend, PageHead, Segmented, Stat, useConfirm } from '../components/ui';
import { api } from '../lib/api';
import { grouped, groupDigits, money, parseAmount, pct, shortDate, signedMoney, todayISO } from '../lib/format';
import { useStore } from '../lib/store';
import { METHODS, type Category, type Expense, type Method, type Task } from '../lib/types';

type LineSort = 'planned' | 'used' | 'name';

/** One decimal under 10%, whole numbers above. */
function share(part: number, whole: number): string {
  if (whole <= 0) return '0%';
  const v = (part / whole) * 100;
  return `${v > 0 && v < 10 ? v.toFixed(1).replace(/\.0$/, '') : Math.round(v)}%`;
}

export function Budget() {
  const { data, op, t, lang } = useStore();
  const [editCat, setEditCat] = useState<Category | 'new' | null>(null);
  const [editExp, setEditExp] = useState<{ expense?: Expense; categoryId?: string } | null>(null);
  const [newExpense, setNewExpense] = useState(false);
  const [catFilter, setCatFilter] = useState('');
  const [sort, setSort] = useState<LineSort>('planned');
  const [moving, setMoving] = useState<Category | null>(null);
  const opNames = useMemo(() => new Map((op?.operators ?? []).map((o) => [o.id, o.name])), [op]);
  if (!data) return null;

  const { planned, spent } = budgetTotals(data);
  const remaining = planned - spent;
  const { pledged, received } = data.totals;
  const gap = planned - pledged;
  const loose = warnUnbudgeted(data) ? unbudgeted(data.categories) : [];
  const reserve = reserveLine(data.categories);
  const catNames = new Map(data.categories.map((c) => [c.id, c.name]));
  const expenses = [...(op?.expenses ?? [])]
    .filter((e) => !catFilter || e.category_id === catFilter)
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at));
  const lines = [...data.categories].sort((a, b) => {
    if (sort === 'used') return (b.planned ? b.spent / b.planned : b.spent ? Infinity : 0) - (a.planned ? a.spent / a.planned : a.spent ? Infinity : 0);
    if (sort === 'name') return a.name.localeCompare(b.name);
    return b.planned - a.planned || a.name.localeCompare(b.name);
  });

  // How the budget is funded: received, pledged but not yet in, and what nobody has pledged.
  const base = Math.max(planned, pledged, 1);
  const fund = [
    { label: t('budget.fund_received'), value: Math.min(received, base), color: 'var(--received)' },
    { label: t('budget.fund_pledged'), value: Math.max(0, pledged - received), color: 'var(--pledged)' },
    { label: t('budget.fund_none'), value: Math.max(0, planned - pledged), color: 'var(--danger-border)' },
  ];

  // Under each line: a warning, else its budget rule, else the note of a checklist task that pays for it.
  const lineNote = (c: Category) => {
    if (c.planned <= 0 && c.spent > 0) return <span className="cell-sub neg strong">{t('budget.no_line')}</span>;
    if (c.planned > 0 && c.spent > c.planned) return <span className="cell-sub neg">{t('budget.over_by', { amount: money(c.spent - c.planned) })}</span>;
    if (c.rule_pct) return <span className="cell-sub">{t('budget.rule_note', { n: fmtPct(c.rule_pct) })}</span>;
    const note = taskNote(data.tasks, c.id);
    return note ? <span className="cell-sub">{note}</span> : null;
  };

  return (
    <div className="page">
      <PageHead eyebrow={t('eyebrow.budget')} title={t('heading.budget')}>
        {op && <Button variant="gold" caps icon="receipt" onClick={() => setNewExpense(true)}>{t('budget.add_expense')}</Button>}
        {op && <Button variant="outline" caps icon="plus" onClick={() => setEditCat('new')}>{t('budget.add_category')}</Button>}
      </PageHead>

      <Card className="card-raised totals" aria-label={t('budget.totals')}>
        <div className="stats on-wide-grid">
          <Stat label={t('budget.planned')} value={money(planned)} note={t('budget.lines_n', { n: data.categories.length })} />
          <Stat label={t('budget.spent')} value={money(spent)} note={t('budget.of_plan', { n: share(spent, planned) })} />
          <Stat label={remaining < 0 ? t('budget.over') : t('budget.remaining')} value={signedMoney(remaining)}
            tone={remaining < 0 ? 'danger' : undefined} note={t('budget.planned_minus_spent')} />
          <Stat label={gap > 0 ? t('budget.not_covered') : t('pool.surplus')} value={money(Math.abs(gap))}
            tone={gap > 0 ? 'danger' : undefined} note={t('budget.budget_minus_pledges')} />
        </div>
        <div className="on-narrow-block narrow-total">
          <Stat label={t('budget.planned')} value={money(planned)} />
          <dl className="kv kv-2">
            <div><dt>{t('budget.spent')} · {share(spent, planned)}</dt><dd className="num">{money(spent)}</dd></div>
            <div><dt>{remaining < 0 ? t('budget.over') : t('budget.remaining')}</dt><dd className={`num ${remaining < 0 ? 'neg' : ''}`}>{signedMoney(remaining)}</dd></div>
          </dl>
        </div>
        <div className="funded">
          <Kicker as="h2">{t('budget.funded')}</Kicker>
          <div className="stackbar" aria-hidden="true">
            {fund.filter((f) => f.value > 0).map((f) => <div key={f.label} style={{ width: `${(f.value / base) * 100}%`, background: f.color }} />)}
          </div>
          <Legend items={fund.map((f) => ({ color: f.color, label: `${f.label} ${share(f.value, base)}` }))} />
        </div>
        {!op && <p className="muted small">{t('budget.viewer_note')}</p>}
      </Card>

      {loose.map((c) => (
        <div key={c.id} className="alert" role="alert">
          <span className="alert-icon" aria-hidden="true"><Icon name="warning" stroke={2} /></span>
          <div className="alert-text">
            <span className="alert-title">{t('budget.no_line_title', { name: c.name, amount: money(c.spent) })}</span>
            <span className="alert-body">{t('budget.no_line_body')}</span>
          </div>
          {op && (
            <span className="alert-btns">
              <Button onClick={() => setEditCat(c)}>{t('budget.set_budget')}</Button>
              {data.categories.length > 1 && (
                <Button variant="light" onClick={() => setMoving(c)}>
                  {reserve && reserve.id !== c.id ? t('budget.move_to', { name: reserve.name }) : t('budget.move_spending')}
                </Button>
              )}
            </span>
          )}
        </div>
      ))}

      <Card aria-labelledby="h-cats">
        <div className="card-head">
          <h2 id="h-cats" className="sec-title">{t('budget.categories')}</h2>
          {op && <Button variant="light" small icon="plus" className="on-narrow-inline-flex" onClick={() => setEditCat('new')}>{t('budget.add_category')}</Button>}
          <label className="sort">
            <span>{t('pledges.sort')}</span>
            <select value={sort} onChange={(e) => setSort(e.target.value as LineSort)}>
              <option value="planned">{t('budget.sort_planned')}</option>
              <option value="used">{t('budget.sort_used')}</option>
              <option value="name">{t('pledges.sort_name')}</option>
            </select>
          </label>
        </div>
        {lines.length === 0 ? <Empty>{t('budget.no_lines')}</Empty> : (
          <>
            <div className="tscroll on-wide-block">
              <table className="t t-lines">
                <thead>
                  <tr>
                    <th scope="col">{t('budget.category')}</th>
                    <th scope="col" className="r">{t('budget.planned')}</th>
                    <th scope="col" className="r">{t('budget.spent')}</th>
                    <th scope="col" className="r">{t('budget.remaining')}</th>
                    <th scope="col">{t('budget.used')}</th>
                  </tr>
                </thead>
                <tbody>
                  {lines.map((c) => {
                    const over = c.spent > c.planned;
                    const left = c.planned - c.spent;
                    const p = pct(c.spent, c.planned);
                    return (
                      <tr key={c.id} className={c.planned <= 0 && c.spent > 0 ? 'row-warn' : ''}>
                        <th scope="row">
                          {op ? (
                            <button type="button" className="cell-btn" onClick={() => setEditCat(c)}>
                              <span className="cell-title">{c.name}</span>{lineNote(c)}
                            </button>
                          ) : <span className="cell-stack"><span className="cell-title">{c.name}</span>{lineNote(c)}</span>}
                        </th>
                        <td className="r num">{grouped(c.planned)}</td>
                        <td className="r num">{grouped(c.spent)}</td>
                        <td className={`r num ${left < 0 ? 'neg strong' : ''}`}>{left < 0 ? '−' : ''}{grouped(Math.abs(left))}</td>
                        <td>
                          <span className="used">
                            <Bar value={over ? 100 : p} color={over ? 'var(--danger)' : 'var(--gold-bar)'} size={6} />
                            <span className={`used-n num ${over ? 'neg strong' : ''}`}>{over ? t('budget.over') : `${p}%`}</span>
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr>
                    <th scope="row">{t('xl.total')}</th>
                    <td className="r num strong">{grouped(planned)}</td>
                    <td className="r num strong">{grouped(spent)}</td>
                    <td className={`r num strong ${remaining < 0 ? 'neg' : ''}`}>{remaining < 0 ? '−' : ''}{grouped(Math.abs(remaining))}</td>
                    <td>
                      <span className="used">
                        <Bar value={pct(spent, planned)} color="var(--gold-bar)" size={6} />
                        <span className="used-n num strong">{pct(spent, planned)}%</span>
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            <ul className="lines on-narrow-block">
              {lines.map((c) => {
                const over = c.spent > c.planned;
                const inner = (
                  <>
                    <span className="line-top">
                      <span className="row-title">{c.name}</span>
                      <span className="num strong">{grouped(c.planned)}</span>
                    </span>
                    <Bar value={over ? 100 : pct(c.spent, c.planned)} color={over ? 'var(--danger)' : 'var(--gold-bar)'} size={5} />
                    <span className="line-foot">
                      <span>{lineNote(c)}</span>
                      <span className={`num ${over ? 'neg' : ''}`}>{t('budget.spent_n', { n: grouped(c.spent) })}</span>
                    </span>
                  </>
                );
                return (
                  <li key={c.id} className={c.planned <= 0 && c.spent > 0 ? 'row-warn' : ''}>
                    {op ? <button type="button" className="line" onClick={() => setEditCat(c)}>{inner}</button> : <div className="line">{inner}</div>}
                  </li>
                );
              })}
            </ul>
            <p className="foot-note">{t('common.amounts_tzs')}. {t('budget.notes_from_checklist')}</p>
          </>
        )}
      </Card>

      {op && (
        <Card aria-labelledby="h-exp">
          <div className="card-head">
            <h2 id="h-exp" className="sec-title">{t('budget.expenses')}</h2>
            <label className="sort">
              <span>{t('budget.category')}</span>
              <select value={catFilter} onChange={(e) => setCatFilter(e.target.value)}>
                <option value="">{t('budget.filter_category')}</option>
                {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </label>
          </div>
          {expenses.length === 0 ? <Empty>{t('budget.no_expenses')}</Empty> : (
            <>
              <div className="tscroll on-wide-block">
                <table className="t">
                  <thead>
                    <tr>
                      <th scope="col">{t('common.date')}</th>
                      <th scope="col">{t('budget.expense')}</th>
                      <th scope="col">{t('budget.category')}</th>
                      <th scope="col">{t('common.recorded_by')}</th>
                      <th scope="col">{t('common.method')}</th>
                      <th scope="col" className="r">{t('common.amount')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {expenses.map((e) => (
                      <tr key={e.id}>
                        <td className="nowrap">{shortDate(e.spent_on, lang)}</td>
                        <th scope="row">
                          <button type="button" className="cell-btn" onClick={() => setEditExp({ expense: e })}>
                            <span className="cell-title">{e.vendor || catNames.get(e.category_id)}</span>
                            {e.note && <span className="cell-sub">{e.note}</span>}
                          </button>
                        </th>
                        <td>{catNames.get(e.category_id)}</td>
                        <td className="muted">{e.recorded_by ? opNames.get(e.recorded_by) ?? '?' : ''}</td>
                        <td>{t(`method.${e.method}`)}</td>
                        <td className="r num strong">{grouped(e.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <th scope="row" colSpan={5}>{t('budget.total_spent')}</th>
                      <td className="r num strong">{grouped(expenses.reduce((a, e) => a + e.amount, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <ul className="rows on-narrow-block">
                {expenses.map((e) => (
                  <li key={e.id}>
                    <button type="button" className="row" onClick={() => setEditExp({ expense: e })}>
                      <span className="row-text">
                        <span className="row-title">{e.vendor || catNames.get(e.category_id)}</span>
                        <span className="row-sub">{[catNames.get(e.category_id), shortDate(e.spent_on, lang), t(`method.${e.method}`)].join(' · ')}</span>
                      </span>
                      <span className="row-amt num">{grouped(e.amount)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      )}

      {editCat && <CategoryForm category={editCat === 'new' ? null : editCat} categories={data.categories} onClose={() => setEditCat(null)} />}
      {moving && <MoveSheet from={moving} categories={data.categories} preferred={reserve} onClose={() => setMoving(null)} />}
      {editExp && (
        <ExpenseForm categories={data.categories} expense={editExp.expense ?? null} categoryId={editExp.categoryId}
          onClose={() => setEditExp(null)} />
      )}
      {op && newExpense && <QuickForm op={op} action="expense" onClose={() => setNewExpense(false)} />}
      {op && <Fab label={t('budget.add_expense')} onClick={() => setNewExpense(true)} />}
    </div>
  );
}

/** "10%", "7.5%". */
function fmtPct(n: number): string {
  return `${Number(n.toFixed(2))}%`;
}

/** A line kept for surprises, the natural place to move stray spending. */
function reserveLine(categories: Category[]): Category | undefined {
  return categories.find((c) => /contingen|dharura|akiba/i.test(c.name));
}

/** The note of an open task on this line, else of the latest finished one. */
function taskNote(tasks: Task[], categoryId: string): string {
  const linked = tasks.filter((x) => x.category_id === categoryId && x.note);
  const open = linked.find((x) => !x.done);
  if (open) return open.note!;
  return [...linked].sort((a, b) => (b.done_at ?? '').localeCompare(a.done_at ?? ''))[0]?.note ?? '';
}

/** Move every expense on a line with no budget into another line. */
function MoveSheet({ from, categories, preferred, onClose }: {
  from: Category; categories: Category[]; preferred?: Category; onClose: () => void;
}) {
  const { t, run } = useStore();
  const targets = categories.filter((c) => c.id !== from.id);
  const [to, setTo] = useState(preferred && preferred.id !== from.id ? preferred.id : '');
  return (
    <FormSheet title={t('budget.move_title', { name: from.name })} saveLabel={t('budget.move')} onClose={onClose}
      onSubmit={async () => (await run((tok) => api.moveExpenses(tok, from.id, to), 'budget.moved')).ok}>
      <p className="muted">{t('budget.move_body', { amount: money(from.spent), name: from.name })}</p>
      <Field label={t('budget.move_into')}>{(id) =>
        <select id={id} value={to} required onChange={(e) => setTo(e.target.value)}>
          <option value="" disabled>{t('budget.category')}</option>
          {targets.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>}
      </Field>
    </FormSheet>
  );
}

function CategoryForm({ category, categories, onClose }: { category: Category | null; categories: Category[]; onClose: () => void }) {
  const { t, run } = useStore();
  const [name, setName] = useState(category?.name ?? '');
  const [planned, setPlanned] = useState(category ? groupDigits(String(category.planned)) : '');
  const [mode, setMode] = useState<'amount' | 'share'>(category?.rule_pct ? 'share' : 'amount');
  const [share, setShare] = useState(category?.rule_pct ? String(Number(category.rule_pct.toFixed(2))) : '10');
  // A share is of the lines planned as amounts, this one left out.
  const base = categories.filter((c) => !c.rule_pct && c.id !== category?.id).reduce((a, c) => a + c.planned, 0);
  const shareNum = Number(share.replace(',', '.'));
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
        id: category?.id, name,
        ...(mode === 'share' ? { rule_pct: shareNum } : { planned: parseAmount(planned), rule_pct: null }),
      }), 'common.saved')).ok}>
      <Field label={t('budget.category_name')}>{(id) =>
        <input id={id} value={name} required maxLength={60} autoFocus={!category} onChange={(e) => setName(e.target.value)} />}
      </Field>
      <div className="field">
        <span className="lbl">{t('budget.plan_how')}</span>
        <Segmented<'amount' | 'share'> label={t('budget.plan_how')} value={mode} onChange={setMode} options={[
          { value: 'amount', label: t('budget.plan_amount') },
          { value: 'share', label: t('budget.plan_share') },
        ]} />
      </div>
      {mode === 'amount' ? (
        <Field label={t('budget.planned_amount')}>{(id) =>
          <AmountInput id={id} value={planned} onChange={setPlanned} autoFocus={Boolean(category)} />}
        </Field>
      ) : (
        <Field label={t('budget.share_pct')} hint={t('budget.share_hint', {
          amount: money(Math.round((base * (Number.isFinite(shareNum) ? shareNum : 0)) / 100)), base: money(base),
        })}>{(id) =>
          <input id={id} type="number" inputMode="decimal" min={0.5} max={50} step={0.5} required value={share}
            onChange={(e) => setShare(e.target.value)} />}
        </Field>
      )}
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
