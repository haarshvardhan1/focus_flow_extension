import { Play, Settings, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CountdownRing } from '@/components/CountdownRing';
import { Chip, Logo } from '@/components/ui';
import { loadState, STORAGE_KEY, type StorageV1 } from '@/lib/storage';

type Choice = { id: string; label: string; min: number | null; pomodoro?: boolean };
const CHOICES: Choice[] = [
  { id: '25', label: '25 min', min: 25 },
  { id: '50', label: '50 min', min: 50 },
  { id: '90', label: '90 min', min: 90 },
  { id: 'open', label: 'Until I stop', min: null },
  { id: 'pomo', label: 'Pomodoro', min: null, pomodoro: true },
];

export default function App() {
  const [s, setS] = useState<StorageV1 | null>(null);
  const [choice, setChoice] = useState<Choice>(CHOICES[0]!);
  const [preset, setPreset] = useState('default');
  const [now, setNow] = useState(Date.now());
  const [phrase, setPhrase] = useState('');
  const [err, setErr] = useState('');

  const stop = async () => {
    const r = await chrome.runtime.sendMessage({ type: 'STOP_SESSION', phrase });
    setErr(r?.ok === false && r.reason === 'phrase' ? 'That is not the phrase. Type it exactly.' : '');
  };

  useEffect(() => {
    const load = () =>
      loadState().then((st) => {
        setS(st);
        setPreset(st.session.presetId);
      });
    load();
    const f = (c: Record<string, unknown>) => {
      if (c[STORAGE_KEY]) load();
    };
    chrome.storage.onChanged.addListener(f);
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      chrome.storage.onChanged.removeListener(f);
      clearInterval(t);
    };
  }, []);

  if (!s) return null;
  const { session } = s;
  const p = session.pomodoro;
  const today = s.stats.find((d) => d.date === new Date().toISOString().slice(0, 10))?.studyMinutes ?? 0;
  const presetObj = s.presets.find((x) => x.id === preset) ?? s.presets[0];

  // The ring shows the current Pomodoro phase, or the whole session otherwise.
  let left: number | null = session.endsAt ? Math.max(0, session.endsAt - now) : null;
  let total: number | null = session.endsAt ? session.endsAt - session.startedAt : null;
  if (p) {
    left = Math.max(0, p.phaseEndsAt - now);
    total = (p.phase === 'work' ? p.workMin : p.breakMin) * 60000;
  }
  const onBreak = p?.phase === 'break';
  const phaseText = p
    ? onBreak
      ? 'Break, Study Mode paused'
      : `Focus ${p.cycle}/${p.cycles}`
    : session.scheduleId
      ? 'Scheduled session'
      : 'Studying';

  const quitWait = session.lock.quitRequestedAt
    ? session.lock.quitRequestedAt + (session.lock.cooldownSec ?? 120) * 1000 - now
    : 0;
  const quitTotal = (session.lock.cooldownSec ?? 120) * 1000;

  return (
    <div className="pop">
      <header>
        <Logo size={26} />
        <span className="brand">FocusFlow</span>
        <span style={{ flex: 1 }} />
        <button
          className="icon-btn"
          aria-label="Open settings"
          onClick={() => chrome.runtime.openOptionsPage()}
        >
          <Settings size={18} />
        </button>
      </header>

      {session.active ? (
        <>
          <div className="stage">
            <CountdownRing
              leftMs={left}
              totalMs={total}
              size={208}
              tone={onBreak ? 'break' : 'focus'}
              caption={
                p ? (onBreak ? 'of break left' : 'of focus left') : left == null ? 'until you stop' : 'left'
              }
            />
            <span className={`badge ${onBreak ? 'green' : ''}`} data-testid="phase">
              {phaseText}
            </span>
            {p && (
              <div className="dots" aria-hidden="true">
                {Array.from({ length: p.cycles }, (_, i) => (
                  <i
                    key={i}
                    className={
                      i + 1 < p.cycle || (i + 1 === p.cycle && onBreak)
                        ? 'done'
                        : i + 1 === p.cycle
                          ? 'now'
                          : ''
                    }
                  />
                ))}
              </div>
            )}
          </div>

          {session.lock.mode === 'phrase' && (
            <div className="stack">
              <p className="small muted">To stop early, type this phrase:</p>
              <p className="quote">“{s.settings.lock.phrase}”</p>
              <input
                className={`field${err ? ' invalid' : ''}`}
                aria-label="Phrase to stop"
                value={phrase}
                onChange={(e) => {
                  setPhrase(e.target.value);
                  setErr('');
                }}
                onKeyDown={(e) => e.key === 'Enter' && stop()}
              />
              {err && <p className="err">{err}</p>}
            </div>
          )}

          {session.lock.mode === 'cooldown' && session.lock.quitRequestedAt ? (
            <div className="stack">
              {quitWait > 0 ? (
                <>
                  <p className="small muted">You can stop in {Math.ceil(quitWait / 1000)}s. Still want to?</p>
                  <div className="bar">
                    <b
                      style={{ width: `${Math.min(100, Math.max(0, 100 - (quitWait / quitTotal) * 100))}%` }}
                    />
                  </div>
                </>
              ) : (
                <button className="btn danger lg" onClick={stop}>
                  <Square size={16} /> Confirm stop
                </button>
              )}
              <button
                className="btn primary lg"
                onClick={() => chrome.runtime.sendMessage({ type: 'CANCEL_QUIT' })}
              >
                Keep studying
              </button>
            </div>
          ) : (
            <button
              className="btn danger lg"
              onClick={stop}
              disabled={session.lock.mode === 'phrase' && !phrase.trim()}
            >
              <Square size={16} /> Stop
            </button>
          )}
        </>
      ) : (
        <>
          <div style={{ display: 'grid', gap: 6 }}>
            <h1>Ready when you are.</h1>
            <p className="muted small">
              Only sites on your list will open.{' '}
              {presetObj && `${presetObj.entries.length} allowed in “${presetObj.name}”.`}
            </p>
          </div>

          {s.presets.length > 1 && (
            <select
              className="field"
              aria-label="Allowlist"
              value={preset}
              onChange={(e) => setPreset(e.target.value)}
            >
              {s.presets.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
          )}

          <div className="chips" role="group" aria-label="Session length">
            {CHOICES.map((c) => (
              <Chip key={c.id} pressed={c.id === choice.id} onClick={() => setChoice(c)}>
                {c.label}
              </Chip>
            ))}
          </div>
          {choice.pomodoro && (
            <p className="small muted" style={{ marginTop: -6 }}>
              {s.settings.pomodoro.workMin} min focus, {s.settings.pomodoro.breakMin} min break,{' '}
              {s.settings.pomodoro.cycles} rounds. Breaks lift the block.
            </p>
          )}

          <button
            className="btn primary lg"
            onClick={() =>
              chrome.runtime.sendMessage({
                type: 'START_SESSION',
                presetId: preset,
                minutes: choice.min,
                pomodoro: choice.pomodoro,
              })
            }
          >
            <Play size={17} fill="currentColor" /> Start Study Mode
          </button>
        </>
      )}

      <footer>
        <span className="small muted">
          {today ? `${today} min studied today` : 'Nothing logged today yet'}
        </span>
        <span className="kbd" title="Toggle Study Mode">
          Alt+Shift+S
        </span>
      </footer>
    </div>
  );
}
