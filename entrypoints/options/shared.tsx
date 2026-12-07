import { Minus, Plus } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { loadState, STORAGE_KEY, type StorageV1 } from '@/lib/storage';

export const uid = () => Math.random().toString(36).slice(2, 9);
export const syncRules = () => chrome.runtime.sendMessage({ type: 'SYNC_RULES' });
export const syncYouTube = () => chrome.runtime.sendMessage({ type: 'SYNC_YOUTUBE' });
export const syncSchedule = () => chrome.runtime.sendMessage({ type: 'SYNC_SCHEDULE' });

/** Live view of the stored state. */
export function useStore() {
  const [s, setS] = useState<StorageV1 | null>(null);
  useEffect(() => {
    const load = () => loadState().then(setS);
    load();
    const f = (c: Record<string, unknown>) => {
      if (c[STORAGE_KEY]) load();
    };
    chrome.storage.onChanged.addListener(f);
    return () => chrome.storage.onChanged.removeListener(f);
  }, []);
  return s;
}

export type SectionProps = { s: StorageV1; locked: boolean };

export function Sec({ title, desc, children }: { title?: string; desc?: string; children: ReactNode }) {
  return (
    <section className="sec">
      {(title || desc) && (
        <div>
          {title && <h3>{title}</h3>}
          {desc && (
            <p className="muted small" style={{ marginTop: 4, maxWidth: '60ch' }}>
              {desc}
            </p>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export function NumberField({
  value,
  onChange,
  min = 0,
  max = 9999,
  step = 1,
  label,
  disabled,
  suffix,
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  disabled?: boolean;
  suffix?: string;
}) {
  const clamp = (n: number) => Math.min(max, Math.max(min, n));
  return (
    <span className="row" style={{ gap: 8 }}>
      <span className="numfield">
        <button
          type="button"
          aria-label={`Decrease ${label}`}
          disabled={disabled || value <= min}
          onClick={() => onChange(clamp(value - step))}
        >
          <Minus size={14} />
        </button>
        <input
          type="number"
          aria-label={label}
          value={value}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => onChange(clamp(Number(e.target.value) || min))}
        />
        <button
          type="button"
          aria-label={`Increase ${label}`}
          disabled={disabled || value >= max}
          onClick={() => onChange(clamp(value + step))}
        >
          <Plus size={14} />
        </button>
      </span>
      {suffix && <span className="muted small">{suffix}</span>}
    </span>
  );
}
