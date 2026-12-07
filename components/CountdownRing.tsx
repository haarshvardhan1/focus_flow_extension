type Props = {
  /** ms remaining; null = open-ended session */
  leftMs: number | null;
  /** total length in ms; null = open-ended */
  totalMs: number | null;
  size?: number;
  /** small line under the digits, e.g. "left" or "break" */
  caption?: string;
  /** break phases draw in green */
  tone?: 'focus' | 'break';
};

export function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Fixed-width cells so the digits never jitter (the display face has no tabular figures). */
function Digits({ text }: { text: string }) {
  return (
    <span aria-hidden="true" style={{ display: 'inline-flex', justifyContent: 'center' }}>
      {[...text].map((ch, i) => (
        <span
          key={i}
          style={{ display: 'inline-block', width: ch === ':' ? '0.34em' : '0.62em', textAlign: 'center' }}
        >
          {ch}
        </span>
      ))}
    </span>
  );
}

/** The timer: a highlighter stroke that drains around the dial. */
export function CountdownRing({ leftMs, totalMs, size = 200, caption, tone = 'focus' }: Props) {
  const stroke = Math.max(10, size * 0.085);
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  const open = leftMs == null || totalMs == null || totalMs <= 0;
  const frac = open ? 1 : Math.min(1, Math.max(0, leftMs / totalMs));
  const color = tone === 'break' ? 'var(--green)' : 'var(--mark)';
  const text = open ? '∞' : formatClock(leftMs);
  const id = `ff-marker-${size}`;
  return (
    <div
      role="timer"
      aria-label={open ? 'Open-ended session' : `${formatClock(leftMs)} remaining`}
      style={{ position: 'relative', width: size, height: size, flex: 'none' }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          {/* a touch of roughness so the stroke reads as marker, not vector */}
          <filter id={id} x="-10%" y="-10%" width="120%" height="120%">
            <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="4" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale={size * 0.011} />
          </filter>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="var(--line)"
          strokeWidth={stroke}
          strokeDasharray="1 7"
          strokeLinecap="round"
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          strokeOpacity={open ? 0.4 : 0.95}
          filter={`url(#${id})`}
          style={{ transition: 'stroke-dashoffset 1s linear, stroke 0.3s' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'grid',
          placeContent: 'center',
          textAlign: 'center',
          fontFamily: 'var(--font-display)',
          fontVariationSettings: "'opsz' 96",
          fontWeight: 500,
          fontSize: size * (open ? 0.3 : 0.23),
          lineHeight: 1,
        }}
      >
        <Digits text={text} />
        {caption && (
          <span
            style={{
              marginTop: size * 0.05,
              fontFamily: 'var(--font-ui)',
              fontSize: Math.max(12, size * 0.065),
              color: 'var(--pencil)',
              fontWeight: 500,
            }}
          >
            {caption}
          </span>
        )}
      </div>
    </div>
  );
}
