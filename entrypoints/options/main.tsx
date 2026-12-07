import {
  BarChart3,
  CalendarClock,
  FileJson,
  Info,
  ListChecks,
  Lock,
  TriangleAlert,
  MonitorPlay,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import ReactDOM from 'react-dom/client';
import '@/assets/base.css';
import './options.css';
import { Logo, ToastProvider } from '@/components/ui';
import { Allowlists } from './sections/Allowlists';
import { Backup } from './sections/Backup';
import { Schedules } from './sections/Schedules';
import { SessionLock } from './sections/SessionLock';
import { Stats } from './sections/Stats';
import { YouTube } from './sections/YouTube';
import { useStore } from './shared';

const TABS = [
  {
    id: 'Allowlists',
    icon: ListChecks,
    title: 'Allowlists',
    desc: 'The sites that stay open while you study. Everything else is blocked.',
  },
  { id: 'YouTube', icon: MonitorPlay, title: 'YouTube', desc: 'Keep the lectures, lose the rabbit hole.' },
  {
    id: 'Session & lock',
    icon: Lock,
    title: 'Session and lock',
    desc: 'Make quitting early take real effort.',
  },
  {
    id: 'Schedules',
    icon: CalendarClock,
    title: 'Schedules',
    desc: 'Let Study Mode start on its own, on the days you choose.',
  },
  { id: 'Stats', icon: BarChart3, title: 'Stats', desc: 'How much you studied, and what tried to stop you.' },
  {
    id: 'Import/Export',
    icon: FileJson,
    title: 'Import and export',
    desc: 'Keep a copy of your setup or move it to another browser.',
  },
  { id: 'About', icon: Info, title: 'About', desc: 'Everything stays on this device.' },
] as const;
type TabId = (typeof TABS)[number]['id'];

function About() {
  return (
    <div className="sec" style={{ maxWidth: '60ch' }}>
      <p>
        FocusFlow turns this Chrome profile into a study-only browser. It makes no network requests of its own
        and has no accounts. Your allowlists, schedules and stats live in this browser's extension storage.
      </p>
      <p className="muted">
        Study Mode only covers the profile it is installed in, and a determined person can always disable an
        extension. FocusFlow is built to stop impulses, not people.
      </p>
      <p>
        Toggle Study Mode anywhere with <span className="kbd">Alt+Shift+S</span>. Change the shortcut at{' '}
        <b>chrome://extensions/shortcuts</b>.
      </p>
      <p className="muted small">Version {chrome.runtime.getManifest().version}</p>
    </div>
  );
}

function Notice({ icon, children, tone }: { icon: ReactNode; children: ReactNode; tone?: 'red' }) {
  return (
    <div className={`callout${tone ? ` ${tone}` : ''}`}>
      {icon}
      <div>{children}</div>
    </div>
  );
}

function App() {
  const s = useStore();
  const [tab, setTab] = useState<TabId>('Allowlists');
  const [incognito, setIncognito] = useState(true);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    chrome.extension.isAllowedIncognitoAccess().then(setIncognito);
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  if (!s) return null;
  const locked = s.session.active && s.session.lock.mode !== 'none';
  const cur = TABS.find((t) => t.id === tab)!;
  const props = { s, locked };
  const leftMin = s.session.endsAt ? Math.max(0, Math.ceil((s.session.endsAt - now) / 60000)) : null;

  return (
    <ToastProvider>
      <div className="shell">
        <aside className="side">
          <div className="brand">
            <Logo size={30} /> FocusFlow
          </div>
          <nav aria-label="Settings sections">
            {TABS.map(({ id, icon: Icon }) => (
              <button
                key={id}
                className="nav-item"
                aria-current={id === tab ? 'page' : undefined}
                onClick={() => setTab(id)}
              >
                <Icon size={18} /> {id}
              </button>
            ))}
          </nav>
          <div className={`status${s.session.active ? ' on' : ''}`}>
            <b>
              <span className="dot" />
              {s.session.active ? 'Study Mode is on' : 'Study Mode is off'}
            </b>
            <span className="small muted">
              {s.session.active
                ? leftMin == null
                  ? 'Until you stop it'
                  : `${leftMin} min left`
                : 'Start it from the toolbar icon'}
            </span>
          </div>
        </aside>

        <main className="main">
          <header>
            <h1>{cur.title}</h1>
            <p>{cur.desc}</p>
          </header>
          {!incognito && (
            <Notice icon={<TriangleAlert size={18} />}>
              Incognito is not allowed for FocusFlow, so Study Mode can be bypassed there. Turn on “Allow in
              Incognito” on <b>chrome://extensions</b>.
            </Notice>
          )}
          {locked && (
            <Notice icon={<Lock size={18} />}>
              A locked session is running. You can add sites, but removing them and changing lock settings is
              off until it ends.
            </Notice>
          )}
          {tab === 'Allowlists' && <Allowlists {...props} />}
          {tab === 'YouTube' && <YouTube {...props} />}
          {tab === 'Session & lock' && <SessionLock {...props} />}
          {tab === 'Schedules' && <Schedules {...props} />}
          {tab === 'Stats' && <Stats {...props} />}
          {tab === 'Import/Export' && <Backup {...props} />}
          {tab === 'About' && <About />}
        </main>
      </div>
    </ToastProvider>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
