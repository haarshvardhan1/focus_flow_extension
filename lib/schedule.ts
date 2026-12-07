import type { Schedule } from './storage';

export type Window = { schedule: Schedule; start: number; end: number };

function at(day: Date, hhmm: string): Date {
  const [h, m] = hhmm.split(':').map(Number);
  const d = new Date(day);
  d.setHours(h!, m!, 0, 0);
  return d;
}

/** Every concrete window of every enabled schedule from yesterday to a week ahead (handles overnight windows). */
export function windows(schedules: Schedule[], now: number): Window[] {
  const out: Window[] = [];
  const base = new Date(now);
  base.setHours(0, 0, 0, 0);
  for (const schedule of schedules) {
    if (!schedule.enabled) continue;
    for (let off = -1; off <= 7; off++) {
      const day = new Date(base);
      day.setDate(day.getDate() + off);
      if (!schedule.days.includes(day.getDay())) continue;
      const start = at(day, schedule.start);
      const end = at(day, schedule.end);
      if (end.getTime() === start.getTime()) continue; // zero-length
      if (end <= start) end.setDate(end.getDate() + 1); // overnight, e.g. 22:00 -> 01:00
      out.push({ schedule, start: start.getTime(), end: end.getTime() });
    }
  }
  return out;
}

/** The window covering `now` that ends last, if any. */
export function activeWindow(schedules: Schedule[], now: number): Window | null {
  const live = windows(schedules, now).filter((w) => w.start <= now && now < w.end);
  return live.sort((a, b) => b.end - a.end)[0] ?? null;
}

/** Timestamp of the next window start after `now`, or null. */
export function nextStart(schedules: Schedule[], now: number): number | null {
  const starts = windows(schedules, now)
    .map((w) => w.start)
    .filter((t) => t > now);
  return starts.length ? Math.min(...starts) : null;
}
