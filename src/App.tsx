import { useEffect, useState } from 'react';
import { QuickActions } from './components/QuickActions';
import { Decor, Fireflies } from './components/decor';
import { InstallBanner, UnlockSheet } from './components/shared';
import { Button, Icon, Toasts, type IconName } from './components/ui';
import { configured } from './lib/api';
import { clockTime, dayDate, daysUntil } from './lib/format';
import type { TKey } from './lib/i18n';
import { useMonogram } from './lib/monogram';
import { usePrefs } from './lib/prefs';
import { useStore } from './lib/store';
import { Budget } from './pages/Budget';
import { Checklist } from './pages/Checklist';
import { Guests } from './pages/Guests';
import { Home } from './pages/Home';
import { Pledges } from './pages/Pledges';
import { Settings } from './pages/Settings';

type Route ='home' | 'pledges' | 'budget' | 'checklist' | 'guests' | 'settings';

const TABS: { route: Route; icon: IconName; nav: TKey }[] = [
  { route: 'home', icon: 'home', nav: 'nav.home' },
  { route: 'pledges', icon: 'pledges', nav: 'nav.pledges' },
  { route: 'budget', icon: 'budget', nav: 'nav.budget' },
  { route: 'checklist', icon: 'checklist', nav: 'nav.checklist' },
  { route: 'guests', icon: 'guests', nav: 'nav.guests' },
];

const TITLES: Record<Route, TKey> = {
  home: 'heading.home', pledges: 'heading.pledges', budget: 'heading.budget',
  checklist: 'heading.checklist', guests: 'heading.guests', settings: 'heading.settings',
};

function readRoute(): Route {
  const r = window.location.hash.replace(/^#\/?/, '') as Route;
  return ['home', 'pledges', 'budget', 'checklist', 'guests', 'settings'].includes(r) ? r : 'home';
}

const href = (r: Route) => (r === 'home' ? '#/' : `#/${r}`);

export function App() {
  const { data, op, t, lang, setLang, online, lastUpdated, loadError, refresh } = useStore();
  const prefs = usePrefs();
  const seal = useMonogram();
  const [route, setRoute] = useState<Route>(readRoute);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    document.title = route === 'home' ? t('heading.home') : `${t(TITLES[route])} · ${t('heading.home')}`;
  }, [route, t]);

  if (!configured) {
    return (
      <div className="stage">
        <div className="center-screen">
          <div className="card setup">
            <h1 className="sec-title">{t('status.setup_title')}</h1>
            <p>{t('status.setup_body')}</p>
          </div>
        </div>
      </div>
    );
  }

  const s = data?.settings;
  const days = daysUntil(s?.wedding_date ?? null);
  const daysLine = days === null ? t('home.no_date') : days > 0 ? t('top.days_to_go', { n: days })
    : days === 0 ? t('home.today') : t('top.married');
  const dateLine = s?.wedding_date ? `${dayDate(s.wedding_date, lang)} · ${daysLine}` : daysLine;

  return (
    <div className={`stage ${prefs.animate ? '' : 'no-anim'} ${prefs.lite ? 'lite' : ''} ${op ? 'has-fab' : ''}`}>
      <Decor />
      <Fireflies />

      <div className="shell">
        <header className="top">
          <a className="brand" href="#/">
            <img className="seal-disc" src={seal} alt="" width={54} height={54} />
            <span className="brand-text">
              <span className="brand-name">{t('heading.home')}</span>
              <span className="brand-sub on-wide-inline">{dateLine}</span>
              <span className="brand-sub on-narrow-inline">{daysLine}</span>
            </span>
          </a>

          <nav className="tabs" aria-label={t('nav.main')}>
            {TABS.map((x) => (
              <a key={x.route} href={href(x.route)} className="tab" aria-current={route === x.route ? 'page' : undefined}>
                {t(x.nav)}
              </a>
            ))}
          </nav>

          <div className="top-right">
            <div className="langsw" role="group" aria-label={t('settings.language')}>
              <button type="button" aria-label="Kiswahili" aria-pressed={lang === 'sw'} onClick={() => setLang('sw')}>SW</button>
              <button type="button" aria-label="English" aria-pressed={lang === 'en'} onClick={() => setLang('en')}>EN</button>
            </div>
            {op ? (
              <a className="acct" href="#/settings" aria-current={route === 'settings' ? 'page' : undefined}
                aria-label={`${t('nav.settings')}: ${t('access.as', { name: op.me.name })}`}>
                <Icon name="settings" />
                <span className="acct-name">{op.me.name.split(' ')[0]}</span>
              </a>
            ) : (
              // Viewers unlock from the first card on Settings.
              <a className="acct" href="#/settings" aria-current={route === 'settings' ? 'page' : undefined}>
                <Icon name="settings" />
                <span className="acct-name">{t('nav.settings')}</span>
              </a>
            )}
          </div>

          <a className="gear" href="#/settings" aria-label={t('nav.settings')} aria-current={route === 'settings' ? 'page' : undefined}>
            <Icon name="settings" size={20} />
          </a>
        </header>

        {!online && (
          <div className="banner" role="status">
            <Icon name="offline" />
            <span>{data && lastUpdated ? t('status.offline', { time: clockTime(lastUpdated, lang) }) : t('status.offline_nodata')}</span>
          </div>
        )}

        <main className="main">
          {data ? (
            <>
              {route === 'home' && <Home />}
              {route === 'pledges' && <Pledges />}
              {route === 'budget' && <Budget />}
              {route === 'checklist' && <Checklist />}
              {route === 'guests' && <Guests />}
              {route === 'settings' && <Settings onUnlock={() => setUnlocking(true)} />}
            </>
          ) : (
            <div className="center-block">
              {loadError ? (
                <>
                  <p>{t('err.unknown')}</p>
                  <Button variant="gold" caps onClick={() => void refresh()}>{t('common.retry')}</Button>
                </>
              ) : online ? <p className="loading">{t('common.loading')}</p> : null}
            </div>
          )}
        </main>
      </div>

      <nav className="bottom-nav" aria-label={t('nav.main')}>
        {TABS.map((x) => (
          <a key={x.route} href={href(x.route)} aria-current={route === x.route ? 'page' : undefined}>
            <span className="bn-icon"><Icon name={x.icon} size={22} /></span>
            <span className="bn-label">{t(x.nav)}</span>
          </a>
        ))}
      </nav>

      {op && (route === 'home' || route === 'pledges') && <QuickActions op={op} />}
      <InstallBanner />
      <Toasts />
      {unlocking && <UnlockSheet onClose={() => setUnlocking(false)} />}
    </div>
  );
}
