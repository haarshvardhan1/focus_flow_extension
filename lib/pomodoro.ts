import type { PomodoroState } from './storage';

const MIN = 60_000;

export function initPomodoro(
  now: number,
  o: { workMin: number; breakMin: number; cycles: number },
): PomodoroState {
  return { ...o, cycle: 1, phase: 'work', phaseEndsAt: now + o.workMin * MIN, workMs: 0 };
}

/** Whole-session length: every work phase plus the breaks between them. */
export function totalMs(p: Pick<PomodoroState, 'workMin' | 'breakMin' | 'cycles'>): number {
  return (p.cycles * p.workMin + (p.cycles - 1) * p.breakMin) * MIN;
}

/** Move to the next phase at time `at` (normally `phaseEndsAt`). `done` once the last work phase ends. */
export function advance(p: PomodoroState, at: number): { pomo: PomodoroState; done: boolean } {
  if (p.phase === 'work') {
    const workMs = p.workMs + p.workMin * MIN;
    if (p.cycle >= p.cycles) return { pomo: { ...p, workMs }, done: true };
    return { pomo: { ...p, workMs, phase: 'break', phaseEndsAt: at + p.breakMin * MIN }, done: false };
  }
  return {
    pomo: { ...p, phase: 'work', cycle: p.cycle + 1, phaseEndsAt: at + p.workMin * MIN },
    done: false,
  };
}

/** Apply every phase change that should have happened by `now` (e.g. after the browser was closed). */
export function catchUp(
  p: PomodoroState,
  now: number,
): { pomo: PomodoroState; done: boolean; changed: boolean } {
  let cur = p;
  let changed = false;
  while (now >= cur.phaseEndsAt) {
    const r = advance(cur, cur.phaseEndsAt);
    cur = r.pomo;
    changed = true;
    if (r.done) return { pomo: cur, done: true, changed };
  }
  return { pomo: cur, done: false, changed };
}

/** Study time so far: finished work phases plus the elapsed part of a running one. */
export function studiedMs(p: PomodoroState, now: number): number {
  if (p.phase !== 'work') return p.workMs;
  const length = p.workMin * MIN;
  const elapsed = Math.min(length, Math.max(0, now - (p.phaseEndsAt - length)));
  return p.workMs + elapsed;
}

/** Is Study Mode actually blocking right now? (false during a Pomodoro break) */
export function isBlocking(s: { active: boolean; pomodoro?: PomodoroState }): boolean {
  return s.active && s.pomodoro?.phase !== 'break';
}
