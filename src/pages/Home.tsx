import { useState } from 'react';
import { Petals } from '../components/decor';
import { QUICK, QuickForm, type QuickAction } from '../components/QuickActions';
import {
  budgetTotals, daysText, ExportButton, FeaturedNotice, guestPeople, NoticeLine, NoticeSheet, pace, pickFeatured, PoolPanel, unbudgeted,
  warnUnbudgeted,
} from '../components/shared';
import { byDue, TaskRow, useTaskToggle } from '../components/tasks';
import { Bar, Button, Card, Empty, Icon, Kicker, MoreLink, PageHead } from '../components/ui';
import { dayDate, dayMonth, daysUntil, eatDay, money, pct, shortDate, shortMoney, todayLong } from '../lib/format';
import { useMonogram } from '../lib/monogram';
import { useStore } from '../lib/store';
import type { Notice, PublicState } from '../lib/types';
import { openWhatsApp, summaryMessage } from '../lib/whatsapp';

/** How many open tasks the home checklist card lists (phones show the first three). */
const HOME_TASKS = 5;

export function Home() {
  const { data, op, t, lang } = useStore();
  const [editing, setEditing] = useState<Notice | 'new' | null>(null);
  const [quick, setQuick] = useState<QuickAction | null>(null);
  const { tasks, toggle } = useTaskToggle(data?.tasks ?? []);
  if (!data) return null;

  const { featured, rest, done: doneNotices } = pickFeatured(data.notices);
  const edit = op ? (n: Notice) => () => setEditing(n) : () => undefined;

  return (
    <div className="page">
      <PageHead
        eyebrow={<><span className="on-wide-inline">{todayLong(lang)}</span><span className="on-narrow-inline">{todayLong(lang, false)}</span></>}
        title={op ? t('home.hello', { name: op.me.name.split(' ')[0] }) : t('home.welcome')}>
        {op && QUICK.map((x, i) => (
          <Button key={x.action} variant={i === 0 ? 'gold' : 'outline'} caps icon={x.icon} onClick={() => setQuick(x.action)}>
            {t(x.label)}
          </Button>
        ))}
      </PageHead>

      <div className="grid2 grid2-stretch">
        <TitleCard s={data} />
        <div className="col">
          <section className="card-navy next-up" aria-labelledby="h-next">
            <div className="card-head">
              <Kicker id="h-next">{t('home.next_up')}</Kicker>
              {op && <Button variant="outline" small caps icon="plus" onClick={() => setEditing('new')}>{t('home.add_notice')}</Button>}
            </div>
            {featured
              ? <FeaturedNotice n={featured} onEdit={op ? () => setEditing(featured) : undefined} />
              : <p className="nu-empty">{op ? t('home.no_notices_op') : t('home.no_notices')}</p>}
            {(rest.length > 0 || doneNotices.length > 0) && (
              <ul className="notice-lines">
                {rest.map((n) => <NoticeLine key={n.id} n={n} onEdit={op ? edit(n) : undefined} />)}
                {doneNotices.slice(0, 1).map((n) => <NoticeLine key={n.id} n={n} onEdit={op ? edit(n) : undefined} />)}
              </ul>
            )}
            {doneNotices.length > 1 && (
              <details className="done-fold">
                <summary><Icon name="chevron" size={16} />{t('notice.done_list', { n: doneNotices.length - 1 })}</summary>
                <ul className="notice-lines">
                  {doneNotices.slice(1).map((n) => <NoticeLine key={n.id} n={n} onEdit={op ? edit(n) : undefined} />)}
                </ul>
              </details>
            )}
          </section>
          <PoolPanel s={data} />
        </div>
      </div>

      <Tiles s={data} tasksDone={tasks.filter((x) => x.done).length} nextTask={tasks.filter((x) => !x.done).sort(byDue)[0]?.label} />

      <div className="grid2">
        <Card className="next-tasks" aria-labelledby="h-check">
          <div className="card-head">
            <Kicker id="h-check">{t('home.checklist_next')}</Kicker>
            <span className="head-note num on-wide-inline">{t('home.tasks_of', { done: tasks.filter((x) => x.done).length, total: tasks.length })}</span>
            <a className="more-link on-narrow-inline" href="#/checklist">{t('home.see_all')}</a>
          </div>
          {tasks.length === 0 ? <Empty>{t('tasks.empty')}</Empty>
            : tasks.every((x) => x.done) ? <Empty>{t('home.all_tasks_done')}</Empty> : (
              <ul className="task-list home-task-list">
                {tasks.filter((x) => !x.done).sort(byDue).slice(0, HOME_TASKS).map((x) => (
                  <TaskRow key={x.id} task={x} onToggle={op ? toggle : undefined} phase={x.phase || t('tasks.other')} />
                ))}
              </ul>
            )}
          {tasks.length > 0 && (
            <span className="on-wide-block"><MoreLink href="#/checklist">{t('home.see_all_tasks', { n: tasks.length })}</MoreLink></span>
          )}
        </Card>

        <SpendCard />
      </div>

      {editing && <NoticeSheet notice={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      {op && quick && <QuickForm op={op} action={quick} onClose={() => setQuick(null)} />}
    </div>
  );
}

// ---------------------------------------------------------------- title card

interface KeyDate { key: string; badge: string; title: string; status: 'done' | 'soon' | 'wedding'; statusText: string; meta: string; narrowMeta: string; cake?: boolean }

function TitleCard({ s }: { s: PublicState }) {
  const seal = useMonogram();
  const { t, lang } = useStore();
  const { wedding_date: wedding, deadline_date: deadline } = s.settings;
  const days = daysUntil(wedding);
  const dl = daysUntil(deadline);
  // While the deadline is ahead (and the wedding has not passed), count down to both.
  const showDeadline = dl !== null && dl >= 0 && (days === null || days >= 0);

  const dates: KeyDate[] = [];
  const { featured, done } = pickFeatured(s.notices);
  const n = featured?.starts_at ? featured : done.find((x) => x.starts_at) ?? null;
  if (n?.starts_at) {
    const day = eatDay(n.starts_at);
    const d = daysUntil(day) ?? 0;
    dates.push({
      key: n.id, badge: dayMonth(day, lang), title: n.title, status: n.done ? 'done' : 'soon',
      statusText: n.done ? t('common.done') : daysText(t, d),
      meta: [dayDate(day, lang, false), n.place].filter(Boolean).join(' · '),
      narrowMeta: [n.done ? t('common.done') : daysText(t, d), n.place].filter(Boolean).join(' · '),
    });
  }
  if (deadline && dl !== null) {
    dates.push({
      key: 'deadline', badge: dayMonth(deadline, lang), title: t('home.kd_deadline'), status: dl < 0 ? 'done' : 'soon',
      statusText: dl < 0 ? t('common.done') : daysText(t, dl), meta: dayDate(deadline, lang), narrowMeta: daysText(t, dl),
    });
  }
  if (wedding && days !== null) {
    const weekday = new Date(wedding + 'T12:00:00Z').toLocaleDateString(lang === 'sw' ? 'sw-TZ' : 'en-GB', { weekday: 'long', timeZone: 'UTC' });
    dates.push({
      key: 'wedding', badge: dayMonth(wedding, lang), title: t('home.kd_wedding'), status: 'wedding',
      statusText: daysText(t, days), meta: [dayDate(wedding, lang), s.settings.venue].filter(Boolean).join(' · '),
      narrowMeta: `${weekday} · ${daysText(t, days).toLowerCase()}`, cake: true,
    });
  }

  return (
    <section className="title-card" aria-label={t('home.countdown')}>
      <Petals />
      <img className="tc-seal" src={seal} alt="" />
      <p className="tc-names">{s.settings.couple_names}</p>
      <div className={`tc-count ${showDeadline && wedding ? 'two' : ''}`}>
        {showDeadline && <Countdown n={dl} label={t('home.days_to_deadline')} today={t('home.deadline_today')}
          note={t('home.deadline_note', { date: dayDate(deadline!, lang) })} />}
        {showDeadline && wedding && <span className="tc-divider" aria-hidden="true" />}
        {wedding ? (
          days !== null && days >= 0
            ? <Countdown n={days} label={t('home.days_to_wedding')} today={t('home.today')} note={dayDate(wedding, lang)} />
            : <div className="tc-col"><span className="tc-label">{t('top.married')}</span><span className="tc-note">{dayDate(wedding, lang)}</span></div>
        ) : !showDeadline && <div className="tc-col"><span className="tc-note">{t('home.no_date')}</span></div>}
      </div>
      {dates.length > 0 && (
        <div className="tc-dates">
          <Kicker as="h2">{t('home.key_dates')}</Kicker>
          <ol>
            {dates.map((x) => (
              <li key={x.key} className={`kd kd-${x.status} ${x.cake ? 'kd-cake' : ''}`}>
                <span className="kd-badge num" aria-hidden="true">{x.badge}</span>
                <span className="kd-status">{x.status === 'done' && <Icon name="check" size={14} stroke={2.4} />}{x.statusText}</span>
                <span className="kd-body">
                  <span className="kd-title">{x.title}</span>
                  <span className="kd-meta on-wide-inline">{x.meta}</span>
                  <span className="kd-meta on-narrow-inline">{x.narrowMeta}</span>
                </span>
                {x.cake && <img className="kd-img" src="/img/cake.png" alt="" />}
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}

function Countdown({ n, label, note, today }: { n: number; label: string; note: string; today: string }) {
  return (
    <div className="tc-col">
      {n > 0 ? <span className="tc-n num">{n}</span> : <span className="tc-today">{today}</span>}
      {n > 0 && <span className="tc-label">{label}</span>}
      <span className="tc-note on-wide-inline">{note}</span>
    </div>
  );
}

// ---------------------------------------------------------------- tiles

function Tiles({ s, tasksDone, nextTask }: { s: PublicState; tasksDone: number; nextTask?: string }) {
  const { t, lang, op } = useStore();
  const p = pace(s);
  const { planned, spent } = budgetTotals(s);
  const loose = warnUnbudgeted(s) ? unbudgeted(s.categories) : [];
  const looseSum = loose.reduce((a, c) => a + c.spent, 0);
  const g = guestPeople(s.guest_counts);

  return (
    <div className="tiles">
      <div className="tile">
        <span className="tile-l">{t('home.pace_label')}</span>
        <span className="tile-v num">{s.totals.outstanding <= 0 ? money(0) : p ? shortMoney(p.perWeek) : '--'}</span>
        <span className="tile-n">
          {s.totals.outstanding <= 0 ? t('home.pace_done') : !p ? t('home.pace_none')
            : p.date === s.settings.deadline_date
              ? t('home.pace_note_deadline', { date: dayMonth(p.date, lang) })
              : t('home.pace_note_wedding', { date: dayMonth(p.date, lang) })}
        </span>
      </div>

      <a className="tile" href="#/checklist">
        <span className="tile-l">{t('home.tasks_done')}</span>
        <span className="tile-v num">{tasksDone} <span className="tile-u">/ {s.tasks.length}</span></span>
        <Bar value={pct(tasksDone, s.tasks.length)} color="var(--gold-bar)" size={6} />
        {nextTask && <span className="tile-link">{t('home.next_task', { label: nextTask })}</span>}
      </a>

      <a className="tile" href="#/guests">
        <span className="tile-l">{t('home.guests_confirmed')}</span>
        <span className="tile-v num">{g.confirmed}{g.people > 0 && <span className="tile-u"> / {g.people}</span>}</span>
        <span className="tile-n">{g.people === 0 ? t('home.guests_none') : t('home.guests_waiting', { n: g.pending })}</span>
        <span className="tile-link">{g.people === 0 && op ? t('home.start_list') : t('home.open_guests')}</span>
      </a>

      {loose.length > 0 ? (
        <a className="tile tile-warn" href="#/budget">
          <span className="tile-l"><Icon name="warning" size={15} stroke={2} />{t('home.unbudgeted')}</span>
          <span className="tile-v num">
            <span className="on-wide-inline">{money(looseSum)}</span>
            <span className="on-narrow-inline">{shortMoney(looseSum)}</span>
          </span>
          <span className="tile-n">{t('home.unbudgeted_note', { names: loose.map((c) => c.name).join(', ') })}</span>
          <span className="tile-link">{t('home.fix_budget')}</span>
        </a>
      ) : (
        <a className="tile" href="#/budget">
          <span className="tile-l">{t('home.budget_used')}</span>
          <span className="tile-v num">{planned ? `${pct(spent, planned)}%` : '--'}</span>
          <Bar value={pct(spent, planned)} color="var(--gold-bar)" size={6} />
          <span className="tile-n">{t('home.used_note', { spent: shortMoney(spent), planned: shortMoney(planned) })}</span>
        </a>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- recent spending and sharing

function SpendCard() {
  const { data, op, t, lang } = useStore();
  if (!data) return null;
  const catNames = new Map(data.categories.map((c) => [c.id, c.name]));
  const recent = [...(op?.expenses ?? [])]
    .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.created_at.localeCompare(a.created_at))
    .slice(0, 3);

  return (
    <Card className="spend-card" aria-labelledby="h-spend">
      {op ? (
        <>
          <div className="card-head">
            <Kicker id="h-spend">{t('home.recent_spending')}</Kicker>
            <MoreLink href="#/budget">{t('home.all_expenses')}</MoreLink>
          </div>
          {recent.length === 0 ? <Empty>{t('budget.no_expenses')}</Empty> : (
            <ul className="spend-list">
              {recent.map((e) => (
                <li key={e.id}>
                  <span className="spend-icon" aria-hidden="true"><Icon name="receipt" /></span>
                  <span className="spend-text">
                    <span className="spend-title">{e.vendor || catNames.get(e.category_id)}</span>
                    <span className="spend-meta">
                      {[catNames.get(e.category_id), shortDate(e.spent_on, lang), e.note || t(`method.${e.method}`)].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="spend-amt num">{money(e.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          <div className="card-head"><Kicker id="h-spend">{t('home.share_title')}</Kicker></div>
          <p className="muted">{t('home.share_note')}</p>
        </>
      )}
      <div className="spend-actions">
        <Button variant="primary" caps icon="whatsapp" className="grow-btn" onClick={() => openWhatsApp(summaryMessage(data, lang))}>
          {t('home.share_summary')}
        </Button>
        <ExportButton kind="full" label={t('home.report_excel')} caps className="grow-btn" />
      </div>
    </Card>
  );
}
