import { ArrowLeft, Hourglass, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import '@/assets/base.css';
import './block.css';
import { CountdownRing, formatClock } from '@/components/CountdownRing';
import { Logo } from '@/components/ui';
import { matches } from '@/lib/matchers';
import { loadState, type StorageV1 } from '@/lib/storage';

const QUOTES = [
  'Small steps, every day.',
  'Future you is watching. Make them proud.',
  'Deep work now, rest later.',
  'One more focused page.',
];

function Block() {
  const [s, setS] = useState<StorageV1 | null>(null);
  const [now, setNow] = useState(Date.now());
  const blocked = decodeURIComponent(location.hash.slice(1));
  let domain = blocked;
  try {
    domain = new URL(blocked).hostname;
  } catch {
    /* not a URL: show raw text */
  }

  useEffect(() => {
    loadState().then(setS);
    if (domain) chrome.runtime.sendMessage({ type: 'BLOCK_HIT', domain });
    const f = () => loadState().then(setS);
    chrome.storage.onChanged.addListener(f);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      chrome.storage.onChanged.removeListener(f);
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // When a requested site gets approved, the session ends, or a Pomodoro break starts: go to the original page.
  useEffect(() => {
    if (!s || !blocked) return;
    const preset = s.presets.find((p) => p.id === s.session.presetId) ?? s.presets[0];
    const allowed = preset?.entries.some((e) => matches(e, blocked));
    if (!s.session.active || allowed || s.session.pomodoro?.phase === 'break') location.replace(blocked);
  }, [s, blocked]);

  if (!s) return null;
  const p = s.session.pomodoro;
  const left = p
    ? Math.max(0, p.phaseEndsAt - now)
    : s.session.endsAt
      ? Math.max(0, s.session.endsAt - now)
      : null;
  const total = p ? p.workMin * 60000 : s.session.endsAt ? s.session.endsAt - s.session.startedAt : null;
  const pending = s.requests.find((r) => r.domain === domain);
  const waitMs = pending ? Math.max(0, pending.readyAt - now) : 0;
  const waitTotal = pending ? pending.readyAt - pending.requestedAt : 1;
  const quote = QUOTES[Math.floor(s.session.startedAt / 60000) % QUOTES.length];

  return (
    <main className="block">
      <div className="paper graph-paper" aria-hidden="true" />
      <div className="wrap">
        <div className="brand">
          <Logo size={26} /> FocusFlow
        </div>
        <section>
          <h1>Not now.</h1>
          <p className="lede">
            <mark>{domain}</mark> is closed while you study.
          </p>
          <p className="quote">{quote}</p>

          {pending ? (
            <div className="wait" data-testid="pending">
              <p>
                <Hourglass size={16} style={{ verticalAlign: '-2px' }} /> Access to <b>{domain}</b> opens in{' '}
                <b>{formatClock(waitMs)}</b>. Changed your mind?
              </p>
              <div className="bar" aria-hidden="true">
                <b style={{ width: `${Math.min(100, Math.max(0, 100 - (waitMs / waitTotal) * 100))}%` }} />
              </div>
              <div>
                <button
                  className="btn sm"
                  onClick={() => chrome.runtime.sendMessage({ type: 'CANCEL_REQUEST', domain })}
                >
                  <X size={14} /> Cancel
                </button>
              </div>
            </div>
          ) : (
            <div className="actions">
              <button
                className="btn primary"
                onClick={() => (history.length > 1 ? history.back() : window.close())}
              >
                <ArrowLeft size={18} /> Back to studying
              </button>
              <button
                className="btn"
                onClick={() => chrome.runtime.sendMessage({ type: 'REQUEST_ACCESS', domain })}
              >
                Request access
              </button>
            </div>
          )}
        </section>
        <div className="dial">
          <CountdownRing
            leftMs={left}
            totalMs={total}
            size={300}
            caption={p ? 'of focus left' : left == null ? 'until you stop' : 'left'}
          />
        </div>
      </div>
    </main>
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<Block />);
