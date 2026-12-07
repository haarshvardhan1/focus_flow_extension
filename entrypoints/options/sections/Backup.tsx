import { Download, Upload } from 'lucide-react';
import { z } from 'zod';
import { useToast } from '@/components/ui';
import { Preset, Schedule, Settings, YouTubeSettings, updateState } from '@/lib/storage';
import { Sec, syncRules, syncSchedule, syncYouTube, type SectionProps } from '../shared';

const ExportShape = z.object({
  schedules: z.array(Schedule).default([]),
  presets: z.array(Preset).min(1),
  systemAllow: z.array(z.string()),
  youtube: YouTubeSettings,
  settings: Settings,
});

export function Backup({ s, locked }: SectionProps) {
  const toast = useToast();
  const doExport = () => {
    const { presets, systemAllow, youtube, settings, schedules } = s;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify({ presets, systemAllow, youtube, settings, schedules }, null, 2)], {
        type: 'application/json',
      }),
    );
    Object.assign(document.createElement('a'), { href: url, download: 'focusflow-settings.json' }).click();
    URL.revokeObjectURL(url);
    toast('Settings exported');
  };
  const doImport = async (f: File) => {
    try {
      const data = ExportShape.parse(JSON.parse(await f.text()));
      await updateState((st) => Object.assign(st, data));
      syncRules();
      syncYouTube();
      syncSchedule();
      toast('Settings imported');
    } catch {
      toast('That file is not a FocusFlow export, so nothing was changed.', true);
    }
  };
  return (
    <Sec
      title="Back up or move your settings"
      desc="Allowlists, YouTube options, lock and schedules. Your study history stays on this device."
    >
      <div className="row">
        <button className="btn" onClick={doExport}>
          <Download size={16} /> Export settings
        </button>
      </div>
      <label className="drop" style={locked ? { opacity: 0.5, pointerEvents: 'none' } : undefined}>
        <span style={{ display: 'flex', gap: 8, alignItems: 'center', fontWeight: 600 }}>
          <Upload size={16} /> Import settings
        </span>
        <span className="muted small">
          Choose a FocusFlow JSON file. It is checked before anything is replaced.
        </span>
        <input
          className="sr-only"
          type="file"
          accept="application/json"
          aria-label="Import settings file"
          disabled={locked}
          onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])}
        />
      </label>
      {locked && <p className="small muted">Import is off while a locked session runs.</p>}
    </Sec>
  );
}
