"use client";
/**
 * net-status.tsx — turns lab state into the colours and numbers the map shows.
 *
 *   linkStatus   up (green) | down (red: a port is shut) | wait (amber: cabled but not up yet)
 *   useLabViews  the network state behind every ticket's lab, from the best source available:
 *                the open lab (live) > the saved snapshot > the scenario's starting state (built once, off-screen)
 *   summarize    roll all of it up per department, per WAN link between cities, and in total
 */
import { useEffect, useMemo, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { NetLab, createStore, ifUp, type Link, type State, type Store } from "@/lib/engine/netsim";
import { tickets, type Ticket } from "@/lib/data/tickets";
import { placeOf } from "@/lib/data/world";
import { scenarioFor, scenarios } from "@/lib/scenarios";
import type { Scenario } from "@/lib/scenarios/types";
import { useGame } from "./game-store";
import { peekSnapshot, useSnapshotVersion } from "./lab-snapshots";

export type LinkStatus = "up" | "down" | "wait";
export const STATUS_COLOR = { up: "#2dd4bf", down: "#ff5d5d", wait: "#f5a623" } as const;
const RANK: Record<LinkStatus, number> = { up: 0, wait: 1, down: 2 };
export const worse = (a: LinkStatus, b: LinkStatus) => (RANK[a] >= RANK[b] ? a : b);

export function endStatus(s: State, id: string, port: string): LinkStatus {
  const i = s.devs[id]?.ifaces[port];
  if (!i) return "wait";
  if (i.shut) return "down";
  return ifUp(s, id, port) ? "up" : "wait";
}
export function linkStatus(s: State, l: Link): LinkStatus {
  const a = endStatus(s, l.a[0], l.a[1]), b = endStatus(s, l.b[0], l.b[1]);
  if (a === "down" || b === "down") return "down";
  return a === "up" && b === "up" ? "up" : "wait";
}

/* ───────── starting states, built once off-screen ───────── */
const initial = new Map<string, State>();
let initVersion = 0, started = false;
const listeners = new Set<() => void>();
const subscribeInit = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
const bump = () => { initVersion++; listeners.forEach((f) => f()); };

/** mount the scenario into a detached node, read the registered devices and links, tear it down */
async function buildState(sc: Scenario): Promise<State | undefined> {
  const store = createStore();
  const root = createRoot(document.createElement("div"));
  try {
    flushSync(() => root.render(<NetLab title={sc.canvas.title} width={sc.canvas.width} height={sc.canvas.height} store={store}><sc.Topology /></NetLab>));
    if (!Object.keys(store.get().devs).length) await new Promise((r) => setTimeout(r, 0)); // effects not flushed yet
    const st = store.get();
    return Object.keys(st.devs).length ? st : undefined;
  } catch { return undefined; } finally { root.unmount(); }
}

/** one scenario per tick, so the page never freezes. Safe to call repeatedly. */
export function ensureInitialStates() {
  if (started || typeof window === "undefined") return;
  started = true;
  const queue = Object.values(scenarios);
  const next = async () => {
    const sc = queue.shift();
    if (!sc) return;
    const st = await buildState(sc);
    if (st) { initial.set(sc.id, st); bump(); }
    setTimeout(next, 0);
  };
  setTimeout(next, 0);
}

/* ───────── what the map looks at ───────── */
export interface LabView {
  ticket: Ticket;
  scenario: Scenario;
  state: State | null;
  resolved: boolean;
  live: boolean;
  /** checks passing / total, when the state is known */
  passed: number;
  total: number;
  /** which department a device belongs to (WAN labs list theirs; otherwise the ticket's own) */
  siteOf: (deviceId: string) => string;
}

const noSub = () => () => {};
const noGet = () => null;

export function useLabViews(liveStore: Store | null, liveTicketId: string | null): LabView[] {
  const resolved = useGame((s) => s.resolved);
  const snapV = useSnapshotVersion();
  const initV = useSyncExternalStore(subscribeInit, () => initVersion, () => 0);
  const live = useSyncExternalStore(liveStore ? liveStore.subscribe : noSub, liveStore ? liveStore.get : noGet, noGet) as State | null;
  useEffect(() => { ensureInitialStates(); }, []);

  return useMemo(() => tickets.flatMap((t) => {
    const sc = scenarioFor(t);
    if (!sc) return [];
    const done = !!resolved[t.id];
    let state: State | null = null, isLive = false;
    if (t.id === liveTicketId && live && Object.keys(live.devs).length) { state = live; isLive = true; }
    else {
      const snap = peekSnapshot(t.id);
      if (snap) state = { devs: snap.devs, links: snap.links };
      else if (!done) state = initial.get(sc.id) ?? null; // not started yet: its starting (broken) state
    }
    const results = state ? sc.checks.map((c) => { try { return c.test(state!); } catch { return false; } }) : [];
    return [{
      ticket: t, scenario: sc, state, resolved: done, live: isLive,
      passed: results.filter(Boolean).length, total: sc.checks.length,
      siteOf: (id: string) => sc.sites?.[id] ?? t.deptId,
    } satisfies LabView];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [resolved, snapV, initV, live, liveTicketId]);
}

/* ───────── roll-ups ───────── */
export interface Counts { up: number; down: number; wait: number }
export type Health = "ok" | "warn" | "bad";
export interface DeptInfo { id: string; devices: number; links: Counts; open: number; health: Health; views: LabView[] }
export interface WanInfo { a: string; b: string; status: LinkStatus; links: number; tickets: string[] }
export interface Summary {
  depts: Record<string, DeptInfo>;
  /** keyed "aus|blr" (city ids, sorted) */
  wan: Record<string, WanInfo>;
  totals: { devices: number; links: Counts };
}
export const wanKey = (a: string, b: string) => [a, b].sort().join("|");
const zero = (): Counts => ({ up: 0, down: 0, wait: 0 });

export function summarize(views: LabView[], resolved: Record<string, unknown>): Summary {
  const depts: Record<string, DeptInfo> = {};
  const get = (id: string) => (depts[id] ??= { id, devices: 0, links: zero(), open: 0, health: "ok", views: [] });
  const wan: Record<string, WanInfo> = {};
  const totals = { devices: 0, links: zero() };

  for (const t of tickets) if (!resolved[t.id]) get(t.deptId).open++;

  for (const v of views) {
    if (!v.state) continue;
    const touched = new Set<string>();
    for (const d of Object.values(v.state.devs)) { const id = v.siteOf(d.id); get(id).devices++; totals.devices++; touched.add(id); }
    for (const l of v.state.links) {
      const st = linkStatus(v.state, l);
      totals.links[st]++;
      const da = v.siteOf(l.a[0]), db = v.siteOf(l.b[0]);
      for (const id of new Set([da, db])) get(id).links[st]++;
      const ca = placeOf(da).city.id, cb = placeOf(db).city.id;
      if (ca !== cb) {
        const k = wanKey(ca, cb);
        const w = (wan[k] ??= { a: ca < cb ? ca : cb, b: ca < cb ? cb : ca, status: "up", links: 0, tickets: [] });
        w.status = worse(w.status, st); w.links++;
        if (!w.tickets.includes(v.ticket.id)) w.tickets.push(v.ticket.id);
      }
    }
    for (const id of touched) if (!get(id).views.includes(v)) get(id).views.push(v);
  }
  for (const d of Object.values(depts)) d.health = d.links.down > 0 ? "bad" : d.open > 0 || d.links.wait > 0 ? "warn" : "ok";
  return { depts, wan, totals };
}
export const HEALTH_COLOR: Record<Health, string> = { ok: STATUS_COLOR.up, warn: STATUS_COLOR.wait, bad: STATUS_COLOR.down };
export const worstHealth = (hs: Health[]): Health => (hs.includes("bad") ? "bad" : hs.includes("warn") ? "warn" : "ok");