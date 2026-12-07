import { describe, expect, it } from 'vitest';
import { activeWindow, nextStart } from './schedule';
import { advance, catchUp, initPomodoro, isBlocking, studiedMs, totalMs } from './pomodoro';
import { channelAllowed, parseChannelHref } from './channels';
import { detectTamper } from './tamper';
import type { Schedule } from './storage';

const MIN = 60_000;
const sched = (o: Partial<Schedule> = {}): Schedule => ({
  id: 's',
  days: [1, 2, 3, 4, 5],
  start: '19:00',
  end: '22:00',
  presetId: 'default',
  enabled: true,
  ...o,
});
// Wed 2026-11-25 (local time)
const at = (h: number, m = 0, day = 25) => new Date(2026, 10, day, h, m).getTime();

describe('schedule', () => {
  it('is active inside the window and reports its end', () => {
    const w = activeWindow([sched()], at(20));
    expect(w?.end).toBe(at(22));
    expect(activeWindow([sched()], at(18, 59))).toBeNull();
    expect(activeWindow([sched()], at(22))).toBeNull();
  });
  it('ignores disabled schedules and non-matching days', () => {
    expect(activeWindow([sched({ enabled: false })], at(20))).toBeNull();
    expect(activeWindow([sched({ days: [0, 6] })], at(20))).toBeNull(); // Wed is day 3
  });
  it('finds the next start, rolling to the next matching day', () => {
    expect(nextStart([sched()], at(18))).toBe(at(19));
    expect(nextStart([sched()], at(23))).toBe(at(19, 0, 26)); // Thu
    expect(nextStart([sched({ days: [5] })], at(23))).toBe(at(19, 0, 27)); // Fri
    expect(nextStart([], at(23))).toBeNull();
  });
  it('handles overnight windows', () => {
    const s = sched({ start: '22:00', end: '01:00', days: [3] }); // Wednesday night
    expect(activeWindow([s], at(23))?.end).toBe(at(1, 0, 26));
    expect(activeWindow([s], at(0, 30, 26))?.end).toBe(at(1, 0, 26)); // still Wed's window after midnight
    expect(activeWindow([s], at(2, 0, 26))).toBeNull();
  });
});

describe('pomodoro', () => {
  const o = { workMin: 25, breakMin: 5, cycles: 3 };
  it('computes total length', () => expect(totalMs(o)).toBe((3 * 25 + 2 * 5) * MIN));
  it('alternates work/break and finishes after the last work phase', () => {
    let p = initPomodoro(0, o);
    expect(p.phase).toBe('work');
    let r = advance(p, p.phaseEndsAt);
    expect(r.pomo.phase).toBe('break');
    expect(r.pomo.phaseEndsAt).toBe(30 * MIN);
    r = advance(r.pomo, r.pomo.phaseEndsAt);
    expect(r.pomo).toMatchObject({ phase: 'work', cycle: 2 });
    p = { ...r.pomo, cycle: 3 };
    r = advance(p, p.phaseEndsAt);
    expect(r.done).toBe(true);
  });
  it('catches up across several phases', () => {
    const p = initPomodoro(0, o);
    const r = catchUp(p, 61 * MIN); // work(0-25) break(25-30) work(30-55) break(55-60) work(60-85)
    expect(r.done).toBe(false);
    expect(r.pomo).toMatchObject({ phase: 'work', cycle: 3 });
    expect(catchUp(p, 200 * MIN).done).toBe(true);
  });
  it('counts only work time as studied', () => {
    const p = initPomodoro(0, o);
    expect(studiedMs(p, 10 * MIN)).toBe(10 * MIN);
    const b = advance(p, p.phaseEndsAt).pomo;
    expect(studiedMs(b, 27 * MIN)).toBe(25 * MIN); // in the break
  });
  it('does not block during a break', () => {
    const p = initPomodoro(0, o);
    expect(isBlocking({ active: true, pomodoro: p })).toBe(true);
    expect(isBlocking({ active: true, pomodoro: advance(p, p.phaseEndsAt).pomo })).toBe(false);
    expect(isBlocking({ active: false })).toBe(false);
    expect(isBlocking({ active: true })).toBe(true);
  });
});

describe('channels', () => {
  it('parses channel links', () => {
    expect(parseChannelHref('/@MKBHD')).toEqual({ handle: 'MKBHD' });
    expect(parseChannelHref('https://www.youtube.com/channel/UC123?x=1')).toEqual({ id: 'UC123' });
    expect(parseChannelHref('/c/CS50')).toEqual({ handle: 'CS50' });
    expect(parseChannelHref('/watch?v=1')).toEqual({});
  });
  it('matches by handle, id or name, ignoring case and @', () => {
    expect(channelAllowed(['@mit_ocw'], { handle: 'MIT_OCW' })).toBe(true);
    expect(channelAllowed(['UC123'], { id: 'uc123' })).toBe(true);
    expect(channelAllowed(['CS50'], { name: 'cs50' })).toBe(true);
    expect(channelAllowed(['cs50'], { handle: 'other', name: 'Other' })).toBe(false);
    expect(channelAllowed([], { handle: 'x' })).toBe(false);
    expect(channelAllowed(['x'], {})).toBe(false);
  });
});

describe('tamper', () => {
  const active = { session: { active: true, startedAt: 5 } as never, lastHeartbeat: 1000 };
  it('flags a long heartbeat gap during a session', () => {
    expect(detectTamper(active, 1000 + 10 * MIN, false)?.gapMs).toBe(10 * MIN);
  });
  it('ignores short gaps, browser restarts, idle sessions and first run', () => {
    expect(detectTamper(active, 1000 + MIN, false)).toBeNull();
    expect(detectTamper(active, 1000 + 10 * MIN, true)).toBeNull();
    expect(
      detectTamper({ ...active, session: { active: false } as never }, 1000 + 10 * MIN, false),
    ).toBeNull();
    expect(detectTamper({ ...active, lastHeartbeat: 0 }, 1000 + 10 * MIN, false)).toBeNull();
  });
});
