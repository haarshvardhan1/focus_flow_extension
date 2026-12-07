import { SettingRow } from '@/components/ui';
import { updateState, type LockSettings } from '@/lib/storage';
import { NumberField, Sec, type SectionProps } from '../shared';

const MODES: { value: LockSettings['mode']; title: string; desc: string }[] = [
  { value: 'none', title: 'No lock', desc: 'Stop whenever you like.' },
  {
    value: 'phrase',
    title: 'Type a phrase',
    desc: 'To stop early you must type a sentence exactly. Enough friction to stop an impulse.',
  },
  {
    value: 'cooldown',
    title: 'Wait it out',
    desc: 'Stopping starts a countdown. You can cancel it, or confirm once it ends.',
  },
];

export function SessionLock({ s, locked }: SectionProps) {
  const l = s.settings.lock;
  const saveLock = (patch: Partial<LockSettings>) =>
    updateState((st) => {
      st.settings.lock = { ...st.settings.lock, ...patch };
    });
  const pomo = s.settings.pomodoro;
  const labels = { workMin: 'Focus length', breakMin: 'Break length', cycles: 'Rounds' } as const;

  return (
    <>
      <Sec
        title="Ending a session early"
        desc="Applies to sessions you start from now on. A running locked session keeps the lock it began with."
      >
        <div className="radio-cards" role="radiogroup" aria-label="Lock type">
          {MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              role="radio"
              aria-checked={l.mode === m.value}
              className="radio-card"
              disabled={locked}
              onClick={() => saveLock({ mode: m.value })}
            >
              <span className="pip" />
              <span>
                <b>{m.title}</b>
                <span className="muted small" style={{ display: 'block' }}>
                  {m.desc}
                </span>
              </span>
            </button>
          ))}
        </div>
        {l.mode === 'phrase' && (
          <label style={{ display: 'grid', gap: 6 }}>
            <span className="small muted">The phrase to type</span>
            <input
              className="field"
              disabled={locked}
              aria-label="Phrase"
              value={l.phrase}
              onChange={(e) => saveLock({ phrase: e.target.value })}
            />
          </label>
        )}
        {l.mode === 'cooldown' && (
          <SettingRow title="Cooldown before you can stop">
            <NumberField
              label="Cooldown seconds"
              value={l.cooldownSec}
              min={10}
              max={3600}
              step={10}
              suffix="seconds"
              disabled={locked}
              onChange={(n) => saveLock({ cooldownSec: n })}
            />
          </SettingRow>
        )}
      </Sec>

      <Sec
        title="Pomodoro"
        desc="Choose Pomodoro in the popup. Breaks pause Study Mode and it comes back by itself."
      >
        <div style={{ borderTop: '1px solid var(--line)' }}>
          {(['workMin', 'breakMin', 'cycles'] as const).map((k) => (
            <SettingRow key={k} title={labels[k]}>
              <NumberField
                label={labels[k]}
                value={pomo[k]}
                min={1}
                max={k === 'cycles' ? 12 : 180}
                suffix={k === 'cycles' ? 'rounds' : 'minutes'}
                onChange={(n) =>
                  updateState((st) => {
                    st.settings.pomodoro[k] = n;
                  })
                }
              />
            </SettingRow>
          ))}
        </div>
      </Sec>

      <Sec title="Access requests" desc="Request access on the block page opens a site after this wait.">
        <SettingRow title="Wait before a requested site opens">
          <NumberField
            label="Request wait seconds"
            value={s.settings.requestDelaySec}
            min={30}
            max={1800}
            step={10}
            suffix="seconds"
            disabled={locked}
            onChange={(n) =>
              updateState((st) => {
                st.settings.requestDelaySec = n;
              })
            }
          />
        </SettingRow>
      </Sec>
    </>
  );
}
