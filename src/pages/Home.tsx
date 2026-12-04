import { useState } from 'react';
import { budgetTotals, ExportButton, NoticeCard, NoticeSheet, pickFeatured, PoolPanel } from '../components/shared';
import { Button, Card, Divider, HeroFx, Kicker, Stat } from '../components/ui';
import { daysUntil, longDate, pct } from '../lib/format';
import { useStore } from '../lib/store';
import type { Notice } from '../lib/types';
import { openWhatsApp, summaryMessage } from '../lib/whatsapp';

export function Home() {
  const { data, op, t, lang } = useStore();
  const [editing, setEditing] = useState<Notice | 'new' | null>(null);
  if (!data) return null;
  const s = data.settings;
  const days = daysUntil(s.wedding_date);
  // While a deadline is ahead (and the wedding has not passed), count down to it.
  const dlDays = daysUntil(s.deadline_date);
  const toDeadline = dlDays !== null && dlDays >= 0 && (days === null || days >= 0);
  const { planned, spent } = budgetTotals(data);
  const tasksDone = data.tasks.filter((x) => x.done).length;
  const { featured, rest } = pickFeatured(data.notices);
  const canEdit = Boolean(op);

  return (
    <div className="page home">
      <div className="home-grid">
        <div className="home-main">
          <header className="hero">
            <div className="hero-frame" aria-hidden="true" />
            <HeroFx />
            <Divider />
            <h1 className="hero-names">{s.couple_names}</h1>
            {toDeadline ? (
              <>
                {dlDays > 0 ? (
                  <>
                    <span className="hero-days">{dlDays}</span>
                    <span className="hero-days-label">{t('home.days_to_deadline')}</span>
                  </>
                ) : <span className="hero-days-label hero-today">{t('home.deadline_today')}</span>}
                <span className="hero-date">{t('home.deadline_on', { date: longDate(s.deadline_date!, lang) })}</span>
                <span className="hero-date">
                  {s.wedding_date ? t('home.wedding_on', { date: longDate(s.wedding_date, lang) }) : t('home.no_date')}
                </span>
              </>
            ) : (
              <>
                {days !== null && days > 0 && (
                  <>
                    <span className="hero-days">{days}</span>
                    <span className="hero-days-label">{t('home.days_to_go')}</span>
                  </>
                )}
                {days === 0 && <span className="hero-days-label hero-today">{t('home.today')}</span>}
                <span className="hero-date">{s.wedding_date ? longDate(s.wedding_date, lang) : t('home.no_date')}</span>
              </>
            )}
            {s.venue && <span className="hero-date">{s.venue}</span>}
          </header>

          <div className="stats">
            <Stat label={t('home.tasks_done')} value={tasksDone} sub={`/ ${data.tasks.length}`} />
            <Stat label={t('home.budget_spent')} value={planned ? `${pct(spent, planned)}%` : '--'} />
            <Stat label={t('home.guests_confirmed')} value={data.guest_counts.confirmed} sub={`/ ${data.guest_counts.total}`} />
            <Stat label={t('home.cash_funded')} value={planned ? `${pct(data.totals.received, planned)}%` : '--'} />
          </div>
        </div>

        <div className="home-side">
          <section aria-label={t('home.notices')} className="stack">
            {featured
              ? <NoticeCard n={featured} featured onEdit={canEdit ? () => setEditing(featured) : undefined} />
              : (
                <div className="notice notice-featured">
                  <Kicker>{t('home.next_up')}</Kicker>
                  <p className="notice-body">{t('home.no_notices')}</p>
                </div>
              )}
            {rest.map((n) => <NoticeCard key={n.id} n={n} onEdit={canEdit ? () => setEditing(n) : undefined} />)}
            {canEdit && <Button variant="gold" icon="plus" onClick={() => setEditing('new')}>{t('home.add_notice')}</Button>}
          </section>

          <PoolPanel s={data} />

          <Card className="share-card">
            <Button variant="primary" icon="whatsapp" onClick={() => openWhatsApp(summaryMessage(data, lang))}>
              {t('home.share_summary')}
            </Button>
            <ExportButton kind="full" label={t('xl.full')} />
          </Card>
        </div>
      </div>
      {editing && <NoticeSheet notice={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}
