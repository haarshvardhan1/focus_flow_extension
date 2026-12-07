import { ArrowLeft, ArrowRight, Check, ExternalLink, Plus, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import ReactDOM from 'react-dom/client';
import '@/assets/base.css';
import './onboarding.css';
import { Chip, Logo } from '@/components/ui';
import { parsePattern } from '@/lib/matchers';
import { updateState } from '@/lib/storage';

const SUGGESTIONS = [
  ['youtube.com', 'YouTube'],
  ['leetcode.com', 'LeetCode'],
  ['github.com', 'GitHub'],
  ['stackoverflow.com', 'Stack Overflow'],
  ['wikipedia.org', 'Wikipedia'],
  ['coursera.org', 'Coursera'],
  ['khanacademy.org', 'Khan Academy'],
  ['arxiv.org', 'arXiv'],
  ['docs.google.com/document', 'Google Docs'],
  ['*.google.com', 'All of Google, including search'],
] as const;
const DEFAULT_ON = new Set([
  'youtube.com',
  'leetcode.com',
  'github.com',
  'stackoverflow.com',
  'wikipedia.org',
]);

type YtChoice = 'study' | 'shorts' | 'none';
const YT_CHOICES: { id: YtChoice; title: string; desc: string }[] = [
  {
    id: 'study',
    title: 'Study YouTube',
    desc: 'No Shorts, home feed, sidebar recommendations, comments or end-screens. Autoplay off.',
  },
  { id: 'shorts', title: 'Just remove Shorts', desc: 'Everything else on YouTube stays as it is.' },
  { id: 'none', title: 'Leave YouTube alone', desc: 'You can change this any time in settings.' },
];

function App() {
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState<Set<string>>(new Set(DEFAULT_ON));
  const [extra, setExtra] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  const [customErr, setCustomErr] = useState('');
  const [yt, setYt] = useState<YtChoice>('study');
  const [incognito, setIncognito] = useState<boolean | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const check = () => chrome.extension.isAllowedIncognitoAccess().then(setIncognito);
    check();
    window.addEventListener('focus', check);
    return () => window.removeEventListener('focus', check);
  }, []);

  const toggle = (p: string) => {
    const n = new Set(picked);
    if (!n.delete(p)) n.add(p);
    setPicked(n);
  };
  const addCustom = () => {
    const parts = custom
      .split(/[,\n]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const ok = parts.map((p) => parsePattern(p)?.pattern);
    if (!parts.length) return;
    if (ok.some((x) => !x))
      return setCustomErr('Use a site like mycollege.edu, not a full address with spaces.');
    setCustomErr('');
    const fresh = ok.filter(
      (x): x is string => !!x && !extra.includes(x) && !SUGGESTIONS.some(([p]) => p === x),
    );
    setExtra([...extra, ...fresh]);
    setPicked(new Set([...picked, ...(ok as string[])]));
    setCustom('');
  };

  const finish = async () => {
    const entries = [...picked].flatMap((p) => {
      const r = parsePattern(p);
      return r ? [{ id: Math.random().toString(36).slice(2, 9), ...r }] : [];
    });
    await updateState((st) => {
      const preset = st.presets[0];
      if (preset) preset.entries = entries;
      st.youtube.hideShorts = yt !== 'none';
      if (yt === 'study') {
        Object.assign(st.youtube, {
          hideHomeFeed: true,
          hideRecommendations: true,
          hideComments: true,
          hideEndScreen: true,
          disableAutoplay: true,
        });
      }
    });
    chrome.runtime.sendMessage({ type: 'SYNC_YOUTUBE' });
    setDone(true);
  };

  const chrome_ = (children: React.ReactNode) => (
    <div className="ob">
      <div className="paper graph-paper" aria-hidden="true" />
      <div className="frame">{children}</div>
    </div>
  );

  if (done) {
    return chrome_(
      <div className="panel" data-testid="done">
        <div className="top">
          <Logo size={28} /> FocusFlow
        </div>
        <h1>You're all set.</h1>
        <p className="lede">
          Click the FocusFlow icon in the toolbar and start your first session. Pin it from the puzzle-piece
          menu so it is always one click away.
        </p>
        <div style={{ display: 'grid', gap: 10 }}>
          <span className="check">
            <span className="ok">
              <Check size={14} strokeWidth={3} />
            </span>
            {picked.size} {picked.size === 1 ? 'site' : 'sites'} on your allowlist
          </span>
          <span className="check">
            <span className="ok">
              <Check size={14} strokeWidth={3} />
            </span>
            {YT_CHOICES.find((c) => c.id === yt)!.title}
          </span>
        </div>
        <p className="small muted">
          Shortcut: <span className="kbd">Alt+Shift+S</span> starts and stops Study Mode.
        </p>
        <div className="nav">
          <button className="btn primary" onClick={() => chrome.runtime.openOptionsPage()}>
            Open settings
          </button>
        </div>
      </div>,
    );
  }

  return chrome_(
    <>
      <div className="top">
        <Logo size={28} /> FocusFlow
        <div className="steps" aria-label={`Step ${step + 1} of 3`}>
          Step {step + 1} of 3
          {[0, 1, 2].map((i) => (
            <i key={i} className={i <= step ? 'on' : ''} />
          ))}
        </div>
      </div>

      {step === 0 && (
        <div className="panel" key="s0">
          <div>
            <h1>Welcome to FocusFlow</h1>
            <p className="lede">
              While Study Mode is on, only the sites you pick will open. Which ones do you study on?
            </p>
          </div>
          <div className="chips" role="group" aria-label="Suggested sites">
            {SUGGESTIONS.map(([p, label]) => (
              <Chip key={p} pressed={picked.has(p)} onClick={() => toggle(p)}>
                {label}
              </Chip>
            ))}
            {extra.map((p) => (
              <Chip key={p} pressed={picked.has(p)} onClick={() => toggle(p)}>
                {p}
              </Chip>
            ))}
          </div>
          <div style={{ display: 'grid', gap: 6 }}>
            <div className="row grow" style={{ display: 'flex', gap: 8 }}>
              <input
                className={`field${customErr ? ' invalid' : ''}`}
                style={{ flex: 1 }}
                aria-label="Other sites"
                placeholder="Other sites, like mycollege.edu"
                value={custom}
                onChange={(e) => {
                  setCustom(e.target.value);
                  setCustomErr('');
                }}
                onKeyDown={(e) => e.key === 'Enter' && addCustom()}
              />
              <button className="btn" onClick={addCustom}>
                <Plus size={16} /> Add
              </button>
            </div>
            {customErr && <p className="err">{customErr}</p>}
          </div>
          <div className="nav">
            <button className="btn primary" onClick={() => setStep(1)}>
              Next <ArrowRight size={18} />
            </button>
            <span className="small muted">{picked.size} selected</span>
          </div>
        </div>
      )}

      {step === 1 && (
        <div className="panel" key="s1">
          <div>
            <h1>How should YouTube behave?</h1>
            <p className="lede">
              YouTube is both the best lecture hall and the biggest distraction. You choose how strict to be.
            </p>
          </div>
          <div className="radio-cards" role="radiogroup" aria-label="YouTube mode">
            {YT_CHOICES.map((c) => (
              <button
                key={c.id}
                type="button"
                role="radio"
                aria-checked={yt === c.id}
                className="radio-card"
                onClick={() => setYt(c.id)}
              >
                <span className="pip" />
                <span>
                  <b>{c.title}</b>
                  <span className="muted small" style={{ display: 'block' }}>
                    {c.desc}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <div className="nav">
            <button className="btn" onClick={() => setStep(0)}>
              <ArrowLeft size={18} /> Back
            </button>
            <button className="btn primary" onClick={() => setStep(2)}>
              Next <ArrowRight size={18} />
            </button>
          </div>
        </div>
      )}

      {step === 2 && (
        <div className="panel" key="s2">
          <div>
            <h1>One thing about Incognito</h1>
            <p className="lede">
              Chrome turns extensions off in Incognito windows, which would be an easy way around Study Mode.
            </p>
          </div>
          {incognito === false ? (
            <div className="callout" data-testid="incognito-warning">
              <TriangleAlert size={18} />
              <div style={{ display: 'grid', gap: 10 }}>
                <span>
                  Open <b>chrome://extensions</b>, choose FocusFlow, then Details, and turn on “Allow in
                  Incognito”.
                </span>
                <span>
                  <button
                    className="btn sm"
                    onClick={() =>
                      chrome.tabs.create({ url: `chrome://extensions/?id=${chrome.runtime.id}` })
                    }
                  >
                    <ExternalLink size={14} /> Open extension settings
                  </button>
                </span>
              </div>
            </div>
          ) : incognito ? (
            <span className="check">
              <span className="ok">
                <Check size={14} strokeWidth={3} />
              </span>
              Incognito access is on.
            </span>
          ) : null}
          <p className="small muted">
            You can skip this, but Study Mode will not apply in Incognito windows.
          </p>
          <div className="nav">
            <button className="btn" onClick={() => setStep(1)}>
              <ArrowLeft size={18} /> Back
            </button>
            <button className="btn primary" onClick={finish}>
              Finish setup
            </button>
          </div>
        </div>
      )}
    </>,
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
