import { Plus, X } from 'lucide-react';
import { useState } from 'react';
import { Switch } from '@/components/ui';
import { updateState, type Schedule } from '@/lib/storage';
import { Sec, syncSchedule, uid, type SectionProps } from '../shared';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function Schedules({ s }: SectionProps) {
  const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [start, setStart] = useState('19:00');
  const [end, setEnd] = useState('22:00');
  const [presetId, setPresetId] = useState(s.presets[0]?.id ?? 'default');
  const bad = !days.length || start === end;

  const add = async () => {
    if (bad) return;
    await updateState((st) => {
      st.schedules.push({ id: uid(), days: [...days].sort(), start, end, presetId, enabled: true });
    });
    syncSchedule();
  };
  const change = async (id: string, patch: Partial<Schedule> | null) => {
    await updateState((st) => {
      st.schedules = patch
        ? st.schedules.map((x) => (x.id === id ? { ...x, ...patch } : x))
        : st.schedules.filter((x) => x.id !== id);
    });
    syncSchedule();
  };
  const dayText = (d: number[]) =>
    d.length === 7
      ? 'Every day'
      : d.join() === '1,2,3,4,5'
        ? 'Weekdays'
        : d.join() === '0,6'
          ? 'Weekends'
          : d.map((x) => DAYS[x]!.slice(0, 3)).join(', ');

  return (
    <>
      <Sec
        title="New schedule"
        desc="Study Mode starts by itself in these windows while the browser is open. If you stop early, it stays off until the next window. Overnight windows like 22:00 to 01:00 work."
      >
        <div className="days" role="group" aria-label="Days">
          {DAYS.map((d, i) => (
            <button
              key={d}
              type="button"
              className="day"
              aria-label={d}
              aria-pressed={days.includes(i)}
              onClick={() => setDays(days.includes(i) ? days.filter((x) => x !== i) : [...days, i])}
            >
              {d[0]}
            </button>
          ))}
        </div>
        <div className="row">
          <label className="row" style={{ gap: 6 }}>
            <span className="small muted">From</span>
            <input className="field" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
          </label>
          <label className="row" style={{ gap: 6 }}>
            <span className="small muted">To</span>
            <input className="field" type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </label>
          <select
            className="field"
            aria-label="Allowlist"
            value={presetId}
            onChange={(e) => setPresetId(e.target.value)}
          >
            {s.presets.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <button className="btn primary" onClick={add} disabled={bad}>
            <Plus size={16} /> Add schedule
          </button>
        </div>
        {bad && <p className="small muted">Pick at least one day, and a start different from the end.</p>}
      </Sec>

      <Sec title="Your schedules">
        {s.schedules.length ? (
          <ul className="list">
            {s.schedules.map((x) => (
              <li key={x.id} style={{ opacity: x.enabled ? 1 : 0.55 }}>
                <span style={{ flex: 1, minWidth: 0 }}>
                  <b style={{ fontFamily: 'var(--font-display)', fontSize: '1.15rem' }}>
                    {x.start}–{x.end}
                  </b>
                  <span className="muted small" style={{ display: 'block' }}>
                    {dayText(x.days)}, {s.presets.find((p) => p.id === x.presetId)?.name ?? 'deleted list'}
                  </span>
                </span>
                <Switch label="Enabled" checked={x.enabled} onChange={(v) => change(x.id, { enabled: v })} />
                <button className="icon-btn danger" aria-label="Remove" onClick={() => change(x.id, null)}>
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            No schedules yet. Add one above and Study Mode will switch on without a click.
          </p>
        )}
      </Sec>
    </>
  );
}
