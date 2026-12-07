import { z } from 'zod';

export const AllowEntry = z.object({
  id: z.string(),
  pattern: z.string(),
  kind: z.enum(['domain', 'wildcard', 'path']),
  note: z.string().optional(),
});
export type AllowEntry = z.infer<typeof AllowEntry>;

export const Preset = z.object({
  id: z.string(),
  name: z.string(),
  entries: z.array(AllowEntry),
  createdAt: z.number(),
});
export type Preset = z.infer<typeof Preset>;

export const PomodoroState = z.object({
  workMin: z.number(),
  breakMin: z.number(),
  cycles: z.number(),
  cycle: z.number(),
  phase: z.enum(['work', 'break']),
  phaseEndsAt: z.number(),
  /** study time banked from finished work phases */
  workMs: z.number(),
});
export type PomodoroState = z.infer<typeof PomodoroState>;

export const Schedule = z.object({
  id: z.string(),
  /** 0 = Sunday ... 6 = Saturday */
  days: z.array(z.number().int().min(0).max(6)),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
  presetId: z.string(),
  enabled: z.boolean(),
});
export type Schedule = z.infer<typeof Schedule>;

export const TamperEntry = z.object({ at: z.number(), startedAt: z.number(), gapMs: z.number() });
export type TamperEntry = z.infer<typeof TamperEntry>;

export const Session = z.object({
  active: z.boolean(),
  scheduleId: z.string().optional(),
  pomodoro: PomodoroState.optional(),
  presetId: z.string(),
  startedAt: z.number(),
  endsAt: z.number().nullable(),
  lock: z.object({
    mode: z.enum(['none', 'phrase', 'cooldown']),
    cooldownSec: z.number().optional(),
    quitRequestedAt: z.number().optional(),
  }),
});
export type Session = z.infer<typeof Session>;

const Scope = z.enum(['always', 'studyOnly']);
export const YouTubeSettings = z.object({
  hideShorts: z.boolean(),
  shortsLinkAction: z.enum(['redirect', 'block']),
  hideHomeFeed: z.boolean(),
  hideRecommendations: z.boolean(),
  hideComments: z.boolean(),
  hideEndScreen: z.boolean(),
  disableAutoplay: z.boolean(),
  hideStats: z.boolean().default(false),
  channelAllowlistOn: z.boolean().default(false),
  allowedChannels: z.array(z.string()).default([]),
  scope: z.record(z.string(), Scope),
});
export type YouTubeSettings = z.infer<typeof YouTubeSettings>;

export const DailyStat = z.object({
  date: z.string(),
  studyMinutes: z.number(),
  sessions: z.number(),
  blocks: z.record(z.string(), z.number()),
});
export type DailyStat = z.infer<typeof DailyStat>;

export const LockSettings = z.object({
  mode: z.enum(['none', 'phrase', 'cooldown']),
  phrase: z.string(),
  cooldownSec: z.number(),
});
export type LockSettings = z.infer<typeof LockSettings>;

export const Settings = z.object({
  lock: LockSettings,
  requestDelaySec: z.number().default(60),
  pomodoro: z
    .object({ workMin: z.number(), breakMin: z.number(), cycles: z.number() })
    .default({ workMin: 25, breakMin: 5, cycles: 4 }),
});
export type Settings = z.infer<typeof Settings>;

export const defaultSettings = (): Settings => ({
  lock: { mode: 'none', phrase: 'I am choosing to stop studying', cooldownSec: 120 },
  requestDelaySec: 60,
  pomodoro: { workMin: 25, breakMin: 5, cycles: 4 },
});

export const AccessRequest = z.object({ domain: z.string(), requestedAt: z.number(), readyAt: z.number() });
export type AccessRequest = z.infer<typeof AccessRequest>;

export const StorageV1 = z.object({
  requests: z.array(AccessRequest).default([]),
  schedules: z.array(Schedule).default([]),
  scheduleSuppressedUntil: z.number().default(0),
  lastHeartbeat: z.number().default(0),
  tamperLog: z.array(TamperEntry).default([]),
  settings: Settings.default(defaultSettings()),
  schemaVersion: z.literal(1),
  presets: z.array(Preset),
  systemAllow: z.array(z.string()),
  session: Session,
  youtube: YouTubeSettings,
  stats: z.array(DailyStat),
});
export type StorageV1 = z.infer<typeof StorageV1>;

export const defaultState = (): StorageV1 => ({
  schemaVersion: 1,
  presets: [
    {
      id: 'default',
      name: 'Default',
      createdAt: Date.now(),
      entries: [
        { id: 'yt', pattern: 'youtube.com', kind: 'domain' },
        { id: 'lc', pattern: 'leetcode.com', kind: 'domain' },
      ],
    },
  ],
  systemAllow: ['accounts.google.com'],
  session: { active: false, presetId: 'default', startedAt: 0, endsAt: null, lock: { mode: 'none' } },
  youtube: {
    hideShorts: true,
    shortsLinkAction: 'redirect',
    hideHomeFeed: false,
    hideRecommendations: false,
    hideComments: false,
    hideEndScreen: false,
    disableAutoplay: false,
    hideStats: false,
    channelAllowlistOn: false,
    allowedChannels: [],
    scope: {},
  },
  stats: [],
  settings: defaultSettings(),
  requests: [],
  schedules: [],
  scheduleSuppressedUntil: 0,
  lastHeartbeat: 0,
  tamperLog: [],
});

const KEY = 'focusflow';

export async function loadState(): Promise<StorageV1> {
  const raw = (await chrome.storage.local.get(KEY))[KEY];
  const parsed = StorageV1.safeParse(raw);
  if (parsed.success) return parsed.data;
  const fresh = defaultState();
  await saveState(fresh);
  return fresh;
}

export async function saveState(s: StorageV1): Promise<void> {
  await chrome.storage.local.set({ [KEY]: s });
}

export async function updateState(fn: (s: StorageV1) => void): Promise<StorageV1> {
  const s = await loadState();
  fn(s);
  await saveState(s);
  return s;
}

export const STORAGE_KEY = KEY;
