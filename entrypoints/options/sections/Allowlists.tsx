import { Check, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Chip, useToast } from '@/components/ui';
import { parsePattern } from '@/lib/matchers';
import { updateState } from '@/lib/storage';
import { Sec, syncRules, uid, type SectionProps } from '../shared';

const KIND_LABEL = { domain: 'Site and subdomains', wildcard: 'Subdomains', path: 'Path only' } as const;

export function Allowlists({ s, locked }: SectionProps) {
  const toast = useToast();
  const [pid, setPid] = useState(s.presets[0]?.id ?? '');
  const [input, setInput] = useState('');
  const [err, setErr] = useState('');
  const [naming, setNaming] = useState(false);
  const [name, setName] = useState('');
  const [confirmDel, setConfirmDel] = useState(false);
  const preset = s.presets.find((p) => p.id === pid) ?? s.presets[0]!;
  const parsed = parsePattern(input);

  const add = async () => {
    // allow several at once: "a.com, b.com"
    const parts = input
      .split(/[,\n]+/)
      .map((x) => x.trim())
      .filter(Boolean);
    const ok = parts.map((p) => parsePattern(p));
    if (!parts.length || ok.some((x) => !x)) {
      return setErr(
        'Enter a domain (leetcode.com), a wildcard (*.google.com) or a path (docs.google.com/document).',
      );
    }
    setErr('');
    await updateState((st) => {
      const p = st.presets.find((x) => x.id === preset.id);
      for (const r of ok)
        if (r && !p?.entries.some((e) => e.pattern === r.pattern)) p?.entries.push({ id: uid(), ...r });
    });
    setInput('');
    syncRules();
    toast(parts.length > 1 ? `Added ${parts.length} sites` : 'Site added');
  };
  const del = async (id: string) => {
    await updateState((st) => {
      const p = st.presets.find((x) => x.id === preset.id);
      if (p) p.entries = p.entries.filter((e) => e.id !== id);
    });
    syncRules();
  };
  const createPreset = async () => {
    const n = name.trim();
    if (!n) return;
    const id = uid();
    await updateState((st) => {
      st.presets.push({ id, name: n, entries: [], createdAt: Date.now() });
    });
    setPid(id);
    setNaming(false);
    setName('');
    toast(`Created “${n}”`);
  };
  const removePreset = async () => {
    const next = s.presets.find((p) => p.id !== preset.id)!;
    await updateState((st) => {
      st.presets = st.presets.filter((p) => p.id !== preset.id);
    });
    setPid(next.id);
    setConfirmDel(false);
    toast('Allowlist deleted');
  };

  return (
    <>
      <Sec
        title="Allowlists"
        desc="Pick the list to edit. When you start Study Mode you choose which list applies."
      >
        <div className="row">
          {s.presets.map((p) => (
            <Chip
              key={p.id}
              pressed={p.id === preset.id}
              onClick={() => {
                setPid(p.id);
                setConfirmDel(false);
              }}
            >
              {p.name}
            </Chip>
          ))}
          {naming ? (
            <span className="row" style={{ gap: 6 }}>
              <input
                className="field"
                autoFocus
                aria-label="New list name"
                placeholder="List name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') createPreset();
                  if (e.key === 'Escape') setNaming(false);
                }}
              />
              <button className="btn primary sm" onClick={createPreset}>
                Create
              </button>
              <button className="icon-btn" aria-label="Cancel" onClick={() => setNaming(false)}>
                <X size={16} />
              </button>
            </span>
          ) : (
            <button className="btn sm" onClick={() => setNaming(true)}>
              <Plus size={14} /> New list
            </button>
          )}
          <span style={{ flex: 1 }} />
          {s.presets.length > 1 &&
            (confirmDel ? (
              <span className="row" style={{ gap: 6 }}>
                <span className="small">Delete “{preset.name}”?</span>
                <button className="btn danger sm" onClick={removePreset}>
                  Delete
                </button>
                <button className="btn quiet sm" onClick={() => setConfirmDel(false)}>
                  Keep
                </button>
              </span>
            ) : (
              <button className="btn quiet sm" disabled={locked} onClick={() => setConfirmDel(true)}>
                <Trash2 size={14} /> Delete list
              </button>
            ))}
        </div>
      </Sec>

      <Sec>
        <div className="row grow">
          <input
            className={`field${err ? ' invalid' : ''}`}
            aria-label="Site to allow"
            value={input}
            placeholder="leetcode.com, *.google.com, docs.google.com/document"
            onChange={(e) => {
              setInput(e.target.value);
              setErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && add()}
          />
          <button className="btn primary" onClick={add}>
            <Plus size={16} /> Add
          </button>
        </div>
        {err ? (
          <p className="err">{err}</p>
        ) : parsed ? (
          <p className="small muted">
            <span className="badge">{KIND_LABEL[parsed.kind]}</span> {parsed.pattern} will be allowed.
          </p>
        ) : (
          <p className="small muted">
            Add several at once, separated by commas. A site also allows its subdomains.
          </p>
        )}

        {preset.entries.length ? (
          <ul className="list">
            {preset.entries.map((e) => (
              <li key={e.id}>
                <span className="tile" aria-hidden="true">
                  {e.pattern.replace(/^\*\./, '')[0]}
                </span>
                <span style={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere', fontWeight: 600 }}>
                  {e.pattern}
                </span>
                <span className="badge">{KIND_LABEL[e.kind]}</span>
                <button
                  className="icon-btn danger"
                  aria-label="Remove"
                  title={locked ? 'Locked during a session' : `Remove ${e.pattern}`}
                  disabled={locked}
                  onClick={() => del(e.id)}
                >
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">
            Nothing here yet, so every site would be blocked. Add the sites you study on, like a course
            platform or docs.
          </p>
        )}
      </Sec>

      <Sec
        title="Always allowed"
        desc="Sign-in pages that study sites depend on. They open even in Study Mode."
      >
        <div className="row">
          {s.systemAllow.map((d) => (
            <span key={d} className="badge green">
              <Check size={12} style={{ verticalAlign: '-1px' }} /> {d}
            </span>
          ))}
        </div>
      </Sec>
    </>
  );
}
