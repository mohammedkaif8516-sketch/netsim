/**
 * timers.ts — SLA timers that survive a page reload.
 *
 * What is saved is the REMAINING time per open ticket, not the absolute deadline. On load the deadline is rebuilt as
 * "now + remaining", so time spent with the page closed doesn't count against you. Closing the tab behaves like Pause.
 * (Negative remaining is kept: a breached ticket stays breached by the same amount, it doesn't get worse while you're away.)
 */
import { tickets } from "@/lib/data/tickets";

const KEY = "netops-timers-v1";

export interface SavedTimers {
  v: 1;
  /** when it was written: the gap to "now" is how long the page was closed */
  savedAt: number;
  /** was the game paused when it was saved? A reload keeps it paused. */
  paused: boolean;
  remainingMs: Record<string, number>;
}
interface Source {
  deadlines: Record<string, number>;
  paused: boolean;
  pausedAt: number | null;
  resolved: Record<string, unknown>;
}

const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

/** `clock` is injectable for tests */
export function saveTimers(s: Source, clock: number = Date.now()) {
  if (!hasStorage() || !Object.keys(s.deadlines).length) return;
  // while paused the timers are frozen at the moment of the pause
  const ref = s.paused ? (s.pausedAt ?? clock) : clock;
  const remainingMs: Record<string, number> = {};
  for (const [id, deadline] of Object.entries(s.deadlines)) if (!s.resolved[id]) remainingMs[id] = Math.round(deadline - ref);
  const saved: SavedTimers = { v: 1, savedAt: clock, paused: s.paused, remainingMs };
  try { window.localStorage.setItem(KEY, JSON.stringify(saved)); } catch { /* storage full or blocked: timers just restart next time */ }
}

export function loadTimers(): SavedTimers | undefined {
  if (!hasStorage()) return undefined;
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return undefined;
    const x = JSON.parse(raw);
    if (x?.v !== 1 || typeof x.savedAt !== "number" || !x.remainingMs || typeof x.remainingMs !== "object") return undefined;
    return x as SavedTimers;
  } catch { return undefined; }
}
export function clearTimers() {
  if (hasStorage()) try { window.localStorage.removeItem(KEY); } catch { /* ignore */ }
}

/** absolute deadlines for every ticket: saved remaining time if we have it, otherwise the full SLA */
export function deadlinesFrom(saved: SavedTimers | undefined, now: number): Record<string, number> {
  return Object.fromEntries(tickets.map((t) => {
    const full = t.slaSec * 1000, r = saved?.remainingMs[t.id];
    // never more than the SLA allows (in case a ticket's SLA was shortened), and ignore junk values
    return [t.id, now + (typeof r === "number" && Number.isFinite(r) ? Math.min(r, full) : full)];
  }));
}