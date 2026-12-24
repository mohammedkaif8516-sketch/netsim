"use client";

/**
 * accepted-store.ts — View-layer ticket acceptance state & SLA hold coordinator.
 *
 * Keeps lib/state/* 100% untouched while ensuring SLA timers never tick down
 * until the player explicitly clicks "Accept ticket".
 *
 * - Persists accepted ticket IDs in localStorage ("netops-accepted-v1").
 * - Auto-recognises already-resolved tickets or previously touched lab snapshots
 *   so existing in-progress sessions stay unlocked after reload.
 * - Pins unaccepted ticket deadlines to (clock + full slaSec) so timers stay frozen
 *   at 100% budget, never breach SLA health, and survive reloads cleanly.
 */
import { useSyncExternalStore } from "react";
import { ticketById, tickets } from "@/lib/data/tickets";
import { fmtSla } from "@/lib/state/format";
import { useGame } from "@/lib/state/game-store";
import { peekSnapshot } from "@/lib/state/lab-snapshots";
import { saveTimers } from "@/lib/state/timers";

const STORAGE_KEY = "netops-accepted-v1";

let acceptedMap: Record<string, number> = {};
let version = 0;
let hydrated = false;
const listeners = new Set<() => void>();

const emit = () => {
  version++;
  listeners.forEach((fn) => fn());
};

const hasStorage = () => typeof window !== "undefined" && !!window.localStorage;

function persistAccepted() {
  if (!hasStorage()) return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(acceptedMap));
  } catch {
    /* ignore storage quota / private mode */
  }
}

export function subscribeAccepted(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export function useAcceptedMap(): Record<string, number> {
  useSyncExternalStore(subscribeAccepted, () => version, () => 0);
  return acceptedMap;
}

export function useAcceptedVersion(): number {
  return useSyncExternalStore(subscribeAccepted, () => version, () => 0);
}

export function isTicketAccepted(ticketId: string): boolean {
  return !!acceptedMap[ticketId];
}

export function getAcceptedMap(): Record<string, number> {
  return acceptedMap;
}

/**
 * Loads persisted accepted tickets from localStorage and reconciles with any
 * already-touched lab snapshots or resolved tickets from prior sessions.
 */
export function hydrateAccepted() {
  if (hydrated) return;
  hydrated = true;

  let loaded: Record<string, number> = {};
  if (hasStorage()) {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === "object") {
          for (const [k, v] of Object.entries(parsed)) {
            if (typeof v === "number" && Number.isFinite(v)) loaded[k] = v;
          }
        }
      }
    } catch {
      /* ignore corrupt storage */
    }
  }

  // If the user already typed commands in a ticket before this feature was added, keep it accepted
  const now = Date.now();
  const resolved = useGame.getState().resolved;
  let dirty = false;
  for (const t of tickets) {
    if (!loaded[t.id] && (resolved[t.id] || peekSnapshot(t.id)?.touched)) {
      loaded[t.id] = now;
      dirty = true;
    }
  }

  acceptedMap = loaded;
  if (dirty) persistAccepted();
  emit();
}

/**
 * Pins deadlines of all unaccepted, unresolved tickets to their full SLA budget
 * relative to the current clock so their timers never tick down or breach SLA health.
 */
export function holdUnacceptedDeadlines() {
  const g = useGame.getState();
  if (!Object.keys(g.deadlines).length) return;

  const ref = g.paused ? (g.pausedAt ?? g.now ?? Date.now()) : (g.now ?? Date.now());
  let changed = false;
  const nextDeadlines = { ...g.deadlines };

  for (const t of tickets) {
    if (g.resolved[t.id] || acceptedMap[t.id]) continue;
    const held = ref + t.slaSec * 1000;
    if (nextDeadlines[t.id] !== held) {
      nextDeadlines[t.id] = held;
      changed = true;
    }
  }

  if (changed) {
    useGame.setState({ deadlines: nextDeadlines });
  }
}

/**
 * Accepts a ticket: unlocks device consoles and starts its SLA countdown from full budget.
 */
export function acceptTicket(ticketId: string) {
  const t = ticketById(ticketId);
  if (!t) return;
  if (acceptedMap[ticketId]) return;

  const g = useGame.getState();
  const ref = g.paused ? (g.pausedAt ?? g.now ?? Date.now()) : (g.now ?? Date.now());

  acceptedMap = { ...acceptedMap, [ticketId]: ref };
  persistAccepted();

  const noteText = `Accepted ${t.id} — SLA countdown started (${fmtSla(t.slaSec)}).`;
  useGame.setState({
    deadlines: {
      ...g.deadlines,
      [ticketId]: ref + t.slaSec * 1000,
    },
    notes: [{ id: Date.now(), text: noteText, at: ref, read: false }, ...g.notes].slice(0, 20),
  });
  saveTimers(useGame.getState());
  emit();
}

/** Clears all accepted tickets (used when resetting all progress). */
export function clearAllAccepted() {
  acceptedMap = {};
  if (hasStorage()) {
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
  emit();
}
