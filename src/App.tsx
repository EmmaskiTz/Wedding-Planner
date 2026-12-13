import { useEffect, useState } from 'react';
import { QuickActions } from './components/QuickActions';
import { InstallBanner, UnlockSheet } from './components/shared';
import { Backdrop, Button, Floral, Icon, Toasts, type IconName } from './components/ui';
import { configured } from './lib/api';
import { clockTime } from './lib/format';
import type { TKey } from './lib/i18n';
import { useStore } from './lib/store';
import { Budget } from './pages/Budget';
import { Checklist } from './pages/Checklist';
import { Guests } from './pages/Guests';
import { Home } from './pages/Home';
import { Pledges } from './pages/Pledges';
import { Settings } from './pages/Settings';

type Route = 'home' | 'pledges' | 'budget' | 'checklist' | 'guests' | 'settings';

const TABS: { route: Route; icon: IconName; nav: TKey; heading: TKey }[] = [
  { route: 'home', icon: 'home', nav: 'nav.home', heading: 'heading.home' },
  { route: 'pledges', icon: 'pledges', nav: 'nav.pledges', heading: 'heading.pledges' },
  { route: 'budget', icon: 'budget', nav: 'nav.budget', heading: 'heading.budget' },
  { route: 'checklist', icon: 'checklist', nav: 'nav.checklist', heading: 'heading.checklist' },
  { route: 'guests', icon: 'guests', nav: 'nav.guests', heading: 'heading.guests' },
];

function readRoute(): Route {
  const r = window.location.hash.replace(/^#\/?/, '') as Route;
  return ['home', 'pledges', 'budget', 'checklist', 'guests', 'settings'].includes(r) ? r : 'home';
}

export function App() {
  const { data, op, t, lang, setLang, online, lastUpdated, loadError, refresh } = useStore();
  const [route, setRoute] = useState<Route>(readRoute);
  const [unlocking, setUnlocking] = useState(false);

  useEffect(() => {
    const onHash = () => { setRoute(readRoute()); window.scrollTo(0, 0); };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // Settings is only for unlocked phones.
  const current: Route = route === 'settings' && !op ? 'home' : route;
  const go = (r: Route) => { window.location.hash = r === 'home' ? '' : `/${r}`; };
  const heading = current === 'settings' ? t('heading.settings') : t(TABS.find((x) => x.route === current)!.heading);

  useEffect(() => {
    document.title = heading;
  }, [heading]);

  if (!configured) {
    return (
      <div className="app center-screen">
        <div className="card setup">
          <h1 className="cinzel">{t('status.setup_title')}</h1>
          <p>{t('status.setup_body')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className={`app ${op ? 'has-fab' : ''}`}>
      <Backdrop />
      <Floral className="bg-floral bg-floral-top" />
      <Floral className="bg-floral bg-floral-bottom" />

      <header className="topbar">
        <div className="topbar-text">
          <h1 className={`topbar-title ${current === 'home' ? 'topbar-title-home' : ''}`}>{heading}</h1>
        </div>
        <div className="topbar-actions">
          <button type="button" className="lang-toggle" onClick={() => setLang(lang === 'sw' ? 'en' : 'sw')}
            aria-label={lang === 'sw' ? 'Switch to English' : 'Badili kwenda Kiswahili'}>
            <span className={lang === 'sw' ? 'on' : ''}>SW</span>
            <span className={lang === 'en' ? 'on' : ''}>EN</span>
          </button>
          {op ? (
            <button type="button" className={`me-chip ${current === 'settings' ? 'on' : ''}`} onClick={() => go('settings')}
              aria-label={`${t('nav.settings')}: ${t('access.as', { name: op.me.name })}`}>
              <Icon name="settings" />
              <span className="me-name">{op.me.name.split(' ')[0]}</span>
            </button>
          ) : (
            <button type="button" className="me-chip me-chip-unlock" onClick={() => setUnlocking(true)} aria-label={t('access.unlock')}>
              <Icon name="unlock" />
              <span className="me-name">{t('access.unlock')}</span>
            </button>
          )}
        </div>
      </header>

      <nav className="tabs-desktop" aria-label="Sections">
        {TABS.map((x) => (
          <button key={x.route} type="button" aria-current={current === x.route ? 'page' : undefined}
            className={current === x.route ? 'on' : ''} onClick={() => go(x.route)}>
            {t(x.nav)}
          </button>
        ))}
        {op && (
          <button type="button" aria-current={current === 'settings' ? 'page' : undefined}
            className={current === 'settings' ? 'on' : ''} onClick={() => go('settings')}>
            {t('nav.settings')}
          </button>
        )}
      </nav>

      {!online && (
        <div className="banner" role="status">
          <Icon name="offline" />
          <span>{data && lastUpdated ? t('status.offline', { time: clockTime(lastUpdated, lang) }) : t('status.offline_nodata')}</span>
        </div>
      )}

      <main className="main">
        {data ? (
          <>
            {current === 'home' && <Home />}
            {current === 'pledges' && <Pledges />}
            {current === 'budget' && <Budget />}
            {current === 'checklist' && <Checklist />}
            {current === 'guests' && <Guests />}
            {current === 'settings' && <Settings />}
          </>
        ) : (
          <div className="center-block">
            {loadError ? (
              <>
                <p>{t('err.unknown')}</p>
                <Button variant="gold" onClick={() => void refresh()}>{t('common.retry')}</Button>
              </>
            ) : online ? <p className="loading">{t('common.loading')}</p> : null}
          </div>
        )}
      </main>

      <nav className="tabs-mobile" aria-label="Sections">
        {TABS.map((x) => (
          <button key={x.route} type="button" aria-current={current === x.route ? 'page' : undefined}
            className={current === x.route ? 'on' : ''} onClick={() => go(x.route)}>
            <Icon name={x.icon} size={22} />
            <span>{t(x.nav)}</span>
          </button>
        ))}
      </nav>

      {op && <QuickActions op={op} />}
      <InstallBanner />
      <Toasts />
      {unlocking && <UnlockSheet onClose={() => setUnlocking(false)} />}
    </div>
  );
}
