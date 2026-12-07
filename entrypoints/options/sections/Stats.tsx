import { ShieldAlert } from 'lucide-react';
import { Sec, type SectionProps } from '../shared';

const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);

export function Stats({ s }: SectionProps) {
  const byDate = new Map(s.stats.map((d) => [d.date, d]));
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const t = Date.now() - (13 - i) * 864e5;
    const key = dayKey(t);
    return { key, label: String(new Date(t).getUTCDate()), minutes: byDate.get(key)?.studyMinutes ?? 0 };
  });
  const maxMin = Math.max(60, ...last14.map((d) => d.minutes));
  const week = last14.slice(-7);
  const weekMinutes = week.reduce((n, d) => n + d.minutes, 0);
  const weekSessions = week.reduce((n, d) => n + (byDate.get(d.key)?.sessions ?? 0), 0);
  const weekBlocks = week.reduce(
    (n, d) => n + Object.values(byDate.get(d.key)?.blocks ?? {}).reduce((a, b) => a + b, 0),
    0,
  );
  const top: Record<string, number> = {};
  s.stats
    .slice(-30)
    .forEach((d) => Object.entries(d.blocks).forEach(([k, v]) => (top[k] = (top[k] ?? 0) + v)));
  const topList = Object.entries(top)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8);
  const topMax = topList[0]?.[1] ?? 1;

  return (
    <>
      <Sec>
        <div className="figures">
          <div className="figure">
            <b>{weekMinutes}</b>
            <span className="muted">minutes studied this week</span>
          </div>
          <div className="figure">
            <b>{weekSessions}</b>
            <span className="muted">sessions</span>
          </div>
          <div className="figure">
            <b>{weekBlocks}</b>
            <span className="muted">distractions stopped</span>
          </div>
        </div>
      </Sec>

      <Sec title="Last 14 days" desc="Study minutes per day. Hover a bar for the exact number.">
        <div className="bars" role="img" aria-label="Study minutes per day for the last 14 days">
          {last14.map((d, i) => (
            <div key={d.key} className={i === 13 ? 'today' : ''} title={`${d.key}: ${d.minutes} min`}>
              <i style={{ height: `${(d.minutes / maxMin) * 100}%` }} />
              <span>{d.label}</span>
            </div>
          ))}
        </div>
      </Sec>

      <Sec title="Most blocked sites" desc="The last 30 days. These are the ones to move out of reach.">
        {topList.length ? (
          <div>
            {topList.map(([k, v]) => (
              <div className="hbar" key={k}>
                <span style={{ overflowWrap: 'anywhere' }}>{k}</span>
                <span className="track">
                  <b style={{ width: `${(v / topMax) * 100}%` }} />
                </span>
                <span className="muted small">{v}</span>
              </div>
            ))}
          </div>
        ) : (
          <p className="empty">No blocks yet. That is either discipline or a session you haven't started.</p>
        )}
      </Sec>

      <Sec
        title="Sessions cut short by switching FocusFlow off"
        desc="Logged when the extension is disabled or removed in the middle of a session."
      >
        {s.tamperLog.length ? (
          <ul className="list" data-testid="tamper-log">
            {[...s.tamperLog].reverse().map((t) => (
              <li key={t.at}>
                <ShieldAlert size={18} color="var(--red)" />
                <span style={{ flex: 1 }}>
                  FocusFlow was off for {Math.round(t.gapMs / 60000)} min during a session that started{' '}
                  {new Date(t.startedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}.
                </span>
                <span className="muted small">{new Date(t.at).toLocaleDateString()}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">None so far.</p>
        )}
      </Sec>
    </>
  );
}
