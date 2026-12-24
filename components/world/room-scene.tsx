"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertOctagon,
  Cable,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock3,
  Eye,
  Grid2x2,
  Lightbulb,
  LocateFixed,
  Lock,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Terminal,
  X,
} from "lucide-react";
import {
  planLabels,
  probe,
  runAfter,
  type Dev,
  type EndLabels,
  type PBox,
  type State,
  type Store,
} from "@/lib/engine/netsim";
import type { Scenario } from "@/lib/scenarios/types";
import { useGame } from "@/lib/state/game-store";
import { endStatus, linkStatus, type LinkStatus } from "@/lib/state/net-status";
import {
  classifyHardware,
  deviceLinkStatus,
  deviceSubtitle,
  roomThemeFor,
} from "@/lib/view/device-roles";
import {
  TRAFFIC_ORDER,
  analyzeTraffic,
  inspectLink,
  type TrafficType,
} from "@/lib/view/traffic-model";
import { DeviceSprite } from "./device-sprites";
import { CliWindow } from "./cli-window";
import { TrafficLayer } from "./traffic-layer";
import { TrafficLegend } from "./traffic-legend";
import { LinkInspector } from "./link-inspector";

const CABLE_COLOR: Record<LinkStatus, string> = {
  up: "#16a34a",
  wait: "#d97706",
  down: "#dc2626",
};

const P_H = 18;

/** Computes exact quadratic cable geometry plus De Casteljau split paths for broken-link bounce animations */
export function cableGeometry(a: Dev, b: Dev): {
  d: string;
  dRev: string;
  stopA: string;
  stopB: string;
  mid: [number, number];
} {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const len = Math.hypot(dx, dy) || 1;
  const sag = Math.min(18, len * 0.05);
  const cx = mx;
  const cy = my + (Math.abs(dx) > Math.abs(dy) ? sag : 0);

  // Midpoint M on quadratic Bezier at t=0.5, plus half-curve control points Q0, Q1
  const midX = (a.x + 2 * cx + b.x) / 4;
  const midY = (a.y + 2 * cy + b.y) / 4;
  const q0x = (a.x + cx) / 2;
  const q0y = (a.y + cy) / 2;
  const q1x = (cx + b.x) / 2;
  const q1y = (cy + b.y) / 2;

  const d = `M ${a.x} ${a.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b.x} ${b.y}`;
  const dRev = `M ${b.x} ${b.y} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${a.x} ${a.y}`;
  const stopA = `M ${a.x} ${a.y} Q ${q0x.toFixed(1)} ${q0y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)} Q ${q0x.toFixed(1)} ${q0y.toFixed(1)} ${a.x} ${a.y}`;
  const stopB = `M ${b.x} ${b.y} Q ${q1x.toFixed(1)} ${q1y.toFixed(1)} ${midX.toFixed(1)} ${midY.toFixed(1)} Q ${q1x.toFixed(1)} ${q1y.toFixed(1)} ${b.x} ${b.y}`;

  return { d, dRev, stopA, stopB, mid: [midX, midY] };
}

function useReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setReduced(mq.matches);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

interface RoomSceneProps {
  state: State | null;
  /** Live simulator store if this scene is currently interactive; null when previewing an unselected ticket */
  store: Store | null;
  scenario?: Scenario;
  deptId?: string;
  /** Optional dim predicate for multi-site WAN labs */
  focus?: (deviceId: string) => boolean;
  /** Optional site caption under a device (e.g. AUSTIN / MUNICH / BENGALURU) */
  siteTag?: (deviceId: string) => string | undefined;
  /** Optional external callback when a device is clicked while store is not yet active */
  onActivateForDevice?: (deviceId: string) => void;
  /** Device ID requested to open as soon as `store` becomes ready */
  pendingDeviceId?: string | null;
  onClearPendingDevice?: () => void;
  /** Optional hints & reset controls */
  hintsRevealed?: number;
  onTakeHint?: () => void;
  onResetLab?: () => void;
  passed?: number;
  total?: number;
  /** When false, the user can view everything (devices, links, traffic, ping matrix) but CLI consoles are locked until accepted */
  isAccepted?: boolean;
  onAcceptTicket?: () => void;
  ticketId?: string;
  slaBudgetLabel?: string;
}

/** Reachability matrix popover driven directly by engine probe() */
function PingMatrixPopover({ state, onClose }: { state: State; onClose: () => void }) {
  const hosts = Object.values(state.devs)
    .filter((d) => d.kind === "vpc")
    .sort((a, b) => a.x - b.x);

  const canReach = (a: Dev, b: Dev) => {
    const ip = b.ifaces.eth0?.ip;
    return !!ip && !!a.ifaces.eth0?.ip && probe(state, a.id, ip, []).kind === "reply";
  };

  return (
    <div className="lw-matrix-pop" role="dialog" aria-label="Host reachability matrix">
      <div className="lw-matrix-head">
        <strong>Host Ping Matrix</strong>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close ping matrix">
          <X size={14} />
        </button>
      </div>
      {hosts.length < 2 ? (
        <p className="lw-matrix-empty">At least two end hosts are needed to build a ping matrix.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>From \ To</th>
              {hosts.map((h) => (
                <th key={h.id}>{h.hostname}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {hosts.map((a) => (
              <tr key={a.id}>
                <th>{a.hostname}</th>
                {hosts.map((b) =>
                  a.id === b.id ? (
                    <td key={b.id} className="self">—</td>
                  ) : canReach(a, b) ? (
                    <td key={b.id} className="yes" title={`${a.hostname} reaches ${b.hostname}`}>✓</td>
                  ) : (
                    <td key={b.id} className="no" title={`${a.hostname} cannot reach ${b.hostname}`}>✕</td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export function RoomScene({
  state,
  store,
  scenario,
  deptId,
  focus,
  siteTag,
  onActivateForDevice,
  pendingDeviceId,
  onClearPendingDevice,
  hintsRevealed = 0,
  onTakeHint,
  onResetLab,
  passed,
  total,
  isAccepted = true,
  onAcceptTicket,
  ticketId,
  slaBudgetLabel,
}: RoomSceneProps) {
  const gamePaused = useGame((g) => g.paused);
  const reducedMotion = useReducedMotion();

  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activeTab, setActiveTab] = useState<string | null>(null);
  const [showMatrix, setShowMatrix] = useState(false);
  const [selectedLinkIdx, setSelectedLinkIdx] = useState<number | null>(null);
  const [trafficPaused, setTrafficPaused] = useState(false);
  const [activeTypes, setActiveTypes] = useState<Set<TrafficType>>(() => new Set(TRAFFIC_ORDER));
  const [blockedDev, setBlockedDev] = useState<{ id: string; hostname: string; roleLabel: string } | null>(null);
  const [roomZoom, setRoomZoom] = useState(1);
  const [guideOpen, setGuideOpen] = useState(true);

  // Collapse the suggested commands bar by default on narrow phones so the illustrated room gets full height
  useEffect(() => {
    if (typeof window !== "undefined" && window.innerWidth <= 680) {
      setGuideOpen(false);
    }
  }, []);

  const theme = roomThemeFor(deptId);

  // Clear read-only lock dialog if the ticket is accepted externally (e.g. from Ticket Detail)
  useEffect(() => {
    if (isAccepted) setBlockedDev(null);
  }, [isAccepted]);

  // Open pending device once the ticket's live store hydrates and is accepted
  useEffect(() => {
    if (!pendingDeviceId || !isAccepted || !store || !state?.devs[pendingDeviceId]) return;
    setOpenTabs((prev) => (prev.includes(pendingDeviceId) ? prev : [...prev, pendingDeviceId]));
    setActiveTab(pendingDeviceId);
    onClearPendingDevice?.();
  }, [pendingDeviceId, isAccepted, store, state, onClearPendingDevice]);

  // Prune tabs & link selection when switching scenarios
  useEffect(() => {
    if (!state) {
      setOpenTabs([]);
      setActiveTab(null);
      setSelectedLinkIdx(null);
      return;
    }
    setOpenTabs((prev) => {
      const next = prev.filter((id) => !!state.devs[id]);
      if (activeTab && !state.devs[activeTab]) {
        setActiveTab(next[next.length - 1] ?? null);
      }
      return next;
    });
    setSelectedLinkIdx((prev) => (prev !== null && prev >= state.links.length ? null : prev));
  }, [state, activeTab]);

  // Listen to global netlab:run events
  useEffect(() => {
    if (!store) return;
    const onRun = (e: Event) => {
      if (!isAccepted) return;
      const detail = (e as CustomEvent).detail as { device?: string } | undefined;
      if (detail?.device && store.get().devs[detail.device]) {
        setOpenTabs((prev) => (prev.includes(detail.device!) ? prev : [...prev, detail.device!]));
        setActiveTab(detail.device);
      }
    };
    window.addEventListener("netlab:run", onRun);
    return () => window.removeEventListener("netlab:run", onRun);
  }, [store, isAccepted]);

  const devs = useMemo(() => (state ? Object.values(state.devs) : []), [state]);

  // Derive live traffic & link inspections directly from simulator State
  const traffic = useMemo(() => (state ? analyzeTraffic(state) : null), [state]);
  const inspectedLink = useMemo(() => {
    if (!state || !traffic || selectedLinkIdx === null) return null;
    return inspectLink(state, selectedLinkIdx, traffic.byLink[selectedLinkIdx] ?? []);
  }, [state, traffic, selectedLinkIdx]);

  const toggleType = useCallback((t: TrafficType) => {
    setActiveTypes((prev) => {
      const next = new Set(prev);
      if (next.has(t)) next.delete(t);
      else next.add(t);
      return next;
    });
  }, []);

  // Bounding box around every illustrated hardware unit so auto-placed interface pills never overlap
  const nodeBox = (d: Dev): PBox => ({
    x: d.x - 62,
    y: d.y - 46,
    w: 124,
    h: 112,
  });

  const plan = useMemo(() => {
    if (!state || !devs.length) return null;
    return planLabels(state.devs, state.links, undefined, nodeBox);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state, devs.length]);

  const bounds = useMemo(() => {
    if (!devs.length) return { minX: 0, minY: 0, w: 800, h: 420 };
    const boxes: PBox[] = devs.map(nodeBox);
    if (plan) {
      for (const l of plan.links) {
        boxes.push(l.a.pill, l.b.pill);
        if (l.a.tag) boxes.push(l.a.tag);
        if (l.b.tag) boxes.push(l.b.tag);
      }
      boxes.push(...plan.nets);
    }
    const padX = 48;
    const padY = 44;
    const minX = Math.min(...boxes.map((b) => b.x)) - padX;
    const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + padX;
    const minY = Math.min(...boxes.map((b) => b.y)) - padY;
    const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + padY;
    return {
      minX,
      minY,
      w: Math.max(660, maxX - minX),
      h: Math.max(360, maxY - minY),
    };
  }, [devs, plan]);

  const handleDeviceClick = (devId: string) => {
    setSelectedLinkIdx(null);
    if (!isAccepted) {
      const dev = state?.devs[devId];
      const meta = dev ? classifyHardware(dev) : null;
      setBlockedDev({
        id: devId,
        hostname: dev?.hostname ?? devId,
        roleLabel: meta?.roleLabel ?? "Device",
      });
      return;
    }
    if (store && store.get().devs[devId]) {
      setOpenTabs((prev) => (prev.includes(devId) ? prev : [...prev, devId]));
      setActiveTab(devId);
    } else if (onActivateForDevice) {
      onActivateForDevice(devId);
    }
  };

  const acceptAndOpenBlocked = () => {
    const targetId = blockedDev?.id;
    onAcceptTicket?.();
    setBlockedDev(null);
    if (!targetId) return;
    if (store && store.get().devs[targetId]) {
      setOpenTabs((prev) => (prev.includes(targetId) ? prev : [...prev, targetId]));
      setActiveTab(targetId);
    } else if (onActivateForDevice) {
      onActivateForDevice(targetId);
    }
  };

  const closeTab = (id: string) => {
    setOpenTabs((prev) => {
      const next = prev.filter((x) => x !== id);
      if (activeTab === id) setActiveTab(next[next.length - 1] ?? null);
      return next;
    });
  };

  if (!state || !devs.length) {
    return (
      <div className={`lw-room-shell theme-${theme}`}>
        <div className="lw-room-loading">Setting up the room equipment…</div>
      </div>
    );
  }

  const endPill = (e: EndLabels, st: LinkStatus, key: string) => {
    const col = CABLE_COLOR[st];
    return (
      <g key={key} pointerEvents="none">
        <g transform={`translate(${e.pill.x.toFixed(1)}, ${e.pill.y.toFixed(1)})`}>
          <rect width={e.pill.w} height={P_H} rx={9} fill="rgba(255,255,255,0.95)" stroke={col} strokeWidth={1.3} />
          <circle cx={9} cy={9} r={3.1} fill={col} />
          <text x={16} y={12.8} fontSize={10.5} fontWeight={650} fill="#0f2437">
            {e.pill.text}
          </text>
        </g>
        {e.tag && (
          <g transform={`translate(${e.tag.x.toFixed(1)}, ${e.tag.y.toFixed(1)})`}>
            <rect width={e.tag.w} height={e.tag.h} rx={6} fill="#ffffff" stroke={col} strokeWidth={1.3} />
            <text x={e.tag.w / 2} y={15} textAnchor="middle" fontSize={12} fontWeight={750} fill="#0f2437">
              {e.tag.text}
            </text>
          </g>
        )}
      </g>
    );
  };

  const linksUp = state.links.filter((l) => linkStatus(state, l) === "up").length;
  const linksDown = state.links.filter((l) => linkStatus(state, l) === "down").length;

  return (
    <div className={`lw-room-shell theme-${theme}`}>
      {/* Room Action Bar */}
      <div className="lw-room-bar">
        <div className="lw-room-pills">
          <span className="lw-room-stat good">
            <CheckCircle2 size={13} aria-hidden="true" />
            <strong>{linksUp}</strong> up
          </span>
          <span className={`lw-room-stat ${linksDown ? "bad" : ""}`}>
            <AlertOctagon size={13} aria-hidden="true" />
            <strong>{linksDown}</strong> down
          </span>
          {typeof passed === "number" && typeof total === "number" && total > 0 && (
            <span className={`lw-room-stat ${passed === total ? "good" : "brand"}`}>
              <strong>{passed}/{total}</strong> checks
            </span>
          )}
        </div>

        <div className="lw-room-tools">
          <button
            type="button"
            className={`lw-room-btn ${showMatrix ? "on" : ""}`}
            onClick={() => setShowMatrix((m) => !m)}
            aria-expanded={showMatrix}
          >
            <Grid2x2 size={13} aria-hidden="true" /> Ping matrix
          </button>

          {scenario && onTakeHint && hintsRevealed < scenario.hints.length && (
            <button type="button" className="lw-room-btn hint" onClick={onTakeHint}>
              <Lightbulb size={13} aria-hidden="true" /> {hintsRevealed ? "Another hint" : "Hint"}
            </button>
          )}

          {store && isAccepted && (
            <button
              type="button"
              className="lw-room-btn"
              onClick={() => {
                if (onResetLab) onResetLab();
                else {
                  store.reset();
                  runAfter(store);
                }
              }}
              title="Restore this lab to its broken starting state"
            >
              <RotateCcw size={13} aria-hidden="true" /> Reset lab
            </button>
          )}

          {openTabs.length > 0 && !activeTab && (
            <button type="button" className="lw-room-btn brand" onClick={() => setActiveTab(openTabs[0])}>
              <Terminal size={13} aria-hidden="true" /> Show CLI ({openTabs.length})
            </button>
          )}
        </div>
      </div>

      {/* Read-only preview banner until ticket is accepted */}
      {!isAccepted && (
        <div className="lw-readonly-banner" role="status">
          <div className="lw-ro-copy">
            <Eye size={14} aria-hidden="true" />
            <strong>Read-only inspection</strong>
            <span>
              SLA timer is paused{slaBudgetLabel ? ` (${slaBudgetLabel})` : ""}. Accept {ticketId ?? "this ticket"} to open device consoles and edit configuration.
            </span>
          </div>
          {onAcceptTicket && (
            <button type="button" className="lw-ro-accept-btn" onClick={onAcceptTicket}>
              <Play size={12} aria-hidden="true" /> Accept ticket
            </button>
          )}
        </div>
      )}

      {/* Suggested checks + revealed hints strip (collapsible on mobile for extra canvas space) */}
      {scenario && (scenario.suggested.length > 0 || hintsRevealed > 0) && (
        <div className={`lw-room-guidance ${guideOpen ? "is-open" : "is-collapsed"}`}>
          {scenario.suggested.length > 0 && (
            <>
              <button
                type="button"
                className="lw-guide-toggle-mobile"
                onClick={() => setGuideOpen((o) => !o)}
                aria-expanded={guideOpen}
              >
                <span>Suggested checks</span>
                {guideOpen ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              </button>
              {guideOpen && (
                <div className="lw-room-suggested">
                  <strong>Suggested:</strong>
                  {scenario.suggested.map((item) => (
                    <span key={item.where}>
                      <em>{item.where}:</em>{" "}
                      {item.commands.map((cmd, i) => (
                        <span key={cmd}>
                          {i > 0 && " · "}
                          <code>{cmd}</code>
                        </span>
                      ))}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
          {hintsRevealed > 0 && (
            <div className="lw-room-hints">
              {scenario.hints.slice(0, hintsRevealed).map((h, i) => (
                <span key={i}>
                  <Lightbulb size={12} aria-hidden="true" /> <strong>Hint {i + 1}:</strong> {h}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Main Illustrated Room Floor Canvas */}
      <div className="lw-room-stage">
        {showMatrix && <PingMatrixPopover state={state} onClose={() => setShowMatrix(false)} />}

        {/* Clickable Link Inspector Card */}
        {inspectedLink && (
          <LinkInspector
            info={inspectedLink}
            onClose={() => setSelectedLinkIdx(null)}
            onOpenDeviceCli={handleDeviceClick}
          />
        )}

        {/* Room Zoom Controls (especially helpful for tapping hardware & cables on phones) */}
        <div className="lw-room-zoom-ctrl" role="group" aria-label="Room zoom controls">
          <button
            type="button"
            onClick={() => setRoomZoom((z) => Math.min(2.2, Math.round((z + 0.3) * 10) / 10))}
            aria-label="Zoom in room"
            title="Zoom in"
          >
            <Plus size={14} />
          </button>
          <button
            type="button"
            onClick={() => setRoomZoom((z) => Math.max(1, Math.round((z - 0.3) * 10) / 10))}
            aria-label="Zoom out room"
            title="Zoom out"
            disabled={roomZoom <= 1}
          >
            <Minus size={14} />
          </button>
          {roomZoom > 1 && (
            <button
              type="button"
              onClick={() => setRoomZoom(1)}
              aria-label="Reset room zoom"
              title="Fit room"
            >
              <LocateFixed size={14} />
            </button>
          )}
        </div>

        <div className={`lw-room-pan-scroll ${roomZoom > 1 ? "is-zoomed" : ""}`}>
        <svg
          className="lw-room-svg"
          style={
            roomZoom > 1
              ? {
                  width: `${Math.round(roomZoom * 100)}%`,
                  height: `${Math.round(roomZoom * 100)}%`,
                  minWidth: `${Math.round(bounds.w * roomZoom * 0.85)}px`,
                  minHeight: `${Math.round(bounds.h * roomZoom * 0.85)}px`,
                }
              : undefined
          }
          viewBox={`${bounds.minX.toFixed(1)} ${bounds.minY.toFixed(1)} ${bounds.w.toFixed(1)} ${bounds.h.toFixed(1)}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={scenario ? `${scenario.title} illustrated room` : "Department network room"}
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedLinkIdx(null);
          }}
        >
          <defs>
            <pattern id={`lw-floor-${theme}`} width="40" height="40" patternUnits="userSpaceOnUse">
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke={
                  theme === "server-room"
                    ? "rgba(14, 116, 144, 0.11)"
                    : theme === "warehouse"
                      ? "rgba(100, 116, 139, 0.12)"
                      : "rgba(148, 163, 184, 0.13)"
                }
                strokeWidth="1"
              />
            </pattern>
            <filter id="lw-dev-shadow" x="-20%" y="-20%" width="140%" height="140%">
              <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0f2437" floodOpacity="0.12" />
            </filter>
          </defs>

          {/* Architectural floor & subtle room framing */}
          <rect
            x={bounds.minX}
            y={bounds.minY}
            width={bounds.w}
            height={bounds.h}
            fill={`url(#lw-floor-${theme})`}
            onClick={() => setSelectedLinkIdx(null)}
          />
          <rect
            x={bounds.minX + 14}
            y={bounds.minY + 14}
            width={bounds.w - 28}
            height={bounds.h - 28}
            rx={18}
            fill="none"
            stroke="rgba(15, 36, 55, 0.08)"
            strokeWidth={2}
            pointerEvents="none"
          />
          {theme === "warehouse" && (
            <line
              x1={bounds.minX + 26}
              y1={bounds.minY + bounds.h - 28}
              x2={bounds.minX + bounds.w - 26}
              y2={bounds.minY + bounds.h - 28}
              stroke="rgba(217, 119, 6, 0.35)"
              strokeWidth={4}
              strokeDasharray="16 10"
              pointerEvents="none"
            />
          )}

          {/* Layer 1: Clickable physical patch cables */}
          {state.links.map((l, i) => {
            const a = state.devs[l.a[0]];
            const b = state.devs[l.b[0]];
            if (!a || !b) return null;
            const st = linkStatus(state, l);
            const col = CABLE_COLOR[st];
            const isSel = selectedLinkIdx === i;
            const { d, mid } = cableGeometry(a, b);
            return (
              <g
                key={`c-${i}`}
                className={`lw-room-cable st-${st} ${isSel ? "is-selected" : ""}`}
                role="button"
                tabIndex={0}
                aria-label={`Inspect link between ${a.hostname} (${l.a[1]}) and ${b.hostname} (${l.b[1]}), status ${st}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedLinkIdx((prev) => (prev === i ? null : i));
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedLinkIdx((prev) => (prev === i ? null : i));
                  }
                }}
              >
                <title>{`${a.hostname} (${l.a[1]}) ↔ ${b.hostname} (${l.b[1]}) · Click to inspect link`}</title>
                {/* Soft floor shadow */}
                <path d={d} fill="none" stroke="rgba(15, 36, 55, 0.12)" strokeWidth={6} strokeLinecap="round" transform="translate(0, 3)" />
                {/* Selection glow halo */}
                {isSel && <path d={d} fill="none" stroke="rgba(14, 136, 118, 0.32)" strokeWidth={13} strokeLinecap="round" />}
                {/* White outer jacket */}
                <path d={d} fill="none" stroke="#ffffff" strokeWidth={5.4} strokeLinecap="round" />
                {/* Live status core */}
                <path
                  d={d}
                  className="lw-cable-core"
                  fill="none"
                  stroke={col}
                  strokeWidth={isSel ? 3.8 : 2.8}
                  strokeLinecap="round"
                  strokeDasharray={st === "down" ? "7 6" : st === "wait" ? "3 6" : undefined}
                />
                {/* Generous invisible hit area so clicking cables is effortless */}
                <path d={d} fill="none" stroke="transparent" strokeWidth={22} strokeLinecap="round" />
                {/* Broken carrier badge (non-colour cue) */}
                {st === "down" && (
                  <g transform={`translate(${mid[0].toFixed(1)}, ${mid[1].toFixed(1)})`}>
                    <circle r={10.5} fill="#ffffff" stroke={col} strokeWidth={2} />
                    <path d="M-4 -4 L4 4 M4 -4 L-4 4" stroke={col} strokeWidth={2.2} strokeLinecap="round" />
                  </g>
                )}
              </g>
            );
          })}

          {/* Layer 2: Live Animated Packet Traffic */}
          {traffic && (
            <TrafficLayer
              state={state}
              analysis={traffic}
              activeTypes={activeTypes}
              paused={trafficPaused || gamePaused}
              reducedMotion={reducedMotion}
              geometryOf={cableGeometry}
            />
          )}

          {/* Layer 3: Subnet labels */}
          {plan?.nets.map((n, i) => (
            <g key={`net-${i}`} transform={`translate(${n.x.toFixed(1)}, ${n.y.toFixed(1)})`} pointerEvents="none">
              <rect width={n.w} height={20} rx={10} fill="rgba(255,255,255,0.9)" stroke="#cbd5e1" strokeWidth={1} />
              <text x={n.w / 2} y={13.5} textAnchor="middle" fontSize={11} fontWeight={700} fill="#334e68">
                {n.text}
              </text>
            </g>
          ))}

          {/* Layer 4: Interface pills & host chips */}
          {plan?.links.map((lp, i) => {
            const l = state.links[i];
            if (!l) return null;
            return (
              <g key={`lp-${i}`}>
                {endPill(lp.a, endStatus(state, l.a[0], l.a[1]), "a")}
                {endPill(lp.b, endStatus(state, l.b[0], l.b[1]), "b")}
              </g>
            );
          })}

          {/* Layer 5: Illustrated interactive hardware units */}
          {devs.map((d) => {
            const meta = classifyHardware(d);
            const st = deviceLinkStatus(state, d);
            const sub = deviceSubtitle(state, d);
            const isOpen = activeTab === d.id;
            const isTabbed = openTabs.includes(d.id);
            const dim = focus && !focus(d.id);
            const site = siteTag?.(d.id);

            return (
              <g
                key={d.id}
                transform={`translate(${d.x}, ${d.y})`}
                className={`lw-hw-node st-${st} ${isOpen ? "is-active" : ""} ${isTabbed ? "is-tabbed" : ""}`}
                opacity={dim ? 0.52 : 1}
                role="button"
                tabIndex={0}
                aria-label={`Open ${d.hostname} (${meta.roleLabel}) CLI console`}
                onClick={() => handleDeviceClick(d.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleDeviceClick(d.id);
                  }
                }}
              >
                <rect x={-54} y={-42} width={108} height={98} rx={14} className="lw-hw-pad" />
                <g transform="translate(-36, -34)" filter="url(#lw-dev-shadow)">
                  <DeviceSprite role={meta.role} status={st} size={72} />
                </g>

                {!isAccepted && (
                  <g transform="translate(36, -30)" aria-hidden="true">
                    <circle r={9.5} fill="#ffffff" stroke="#d97706" strokeWidth={1.6} />
                    <rect x={-3.5} y={-0.5} width={7} height={5.2} rx={1.2} fill="#d97706" />
                    <path d="M-2.2 -0.5 V-2.4 A2.2 2.2 0 0 1 2.2 -2.4 V-0.5" fill="none" stroke="#d97706" strokeWidth={1.4} />
                  </g>
                )}
                {isAccepted && isTabbed && (
                  <g transform="translate(36, -30)">
                    <circle r={9.5} fill={isOpen ? "#0e8876" : "#334155"} stroke="#ffffff" strokeWidth={1.8} />
                    <text y={3.2} textAnchor="middle" fontSize={8.5} fontWeight={800} fill="#ffffff">
                      &gt;_
                    </text>
                  </g>
                )}

                <g transform="translate(0, 32)">
                  <rect
                    x={-56}
                    y={-6}
                    width={112}
                    height={sub.secondary || site ? 34 : 26}
                    rx={8}
                    fill="rgba(255, 255, 255, 0.96)"
                    stroke={isOpen ? "#0e8876" : st === "down" ? "#fca5a5" : "#cbd5e1"}
                    strokeWidth={isOpen ? 1.8 : 1.1}
                  />
                  <circle cx={-46} cy={5} r={3.2} fill={sub.dirty ? "#d97706" : CABLE_COLOR[st]} />
                  <text x={3} y={8.5} textAnchor="middle" fontSize={11.5} fontWeight={800} fill="#0f2437">
                    {d.hostname}
                  </text>
                  <text
                    x={0}
                    y={19.5}
                    textAnchor="middle"
                    fontSize={9.5}
                    fontWeight={600}
                    fill={sub.primary === "No IP address" ? "#b45309" : "#4b647a"}
                  >
                    {sub.primary}
                  </text>
                  {(site || sub.secondary) && (
                    <text x={0} y={28.5} textAnchor="middle" fontSize={8.5} fontWeight={700} fill="#647c92">
                      {site ? site.toUpperCase() : sub.secondary}
                    </text>
                  )}
                </g>
              </g>
            );
          })}
        </svg>
        </div>

        {/* Bottom-left prompt hint when neither CLI nor Link Inspector is open */}
        {!activeTab && selectedLinkIdx === null && !blockedDev && (
          <div className="lw-room-hint-pill" aria-hidden="true">
            {isAccepted ? <Terminal size={13} /> : <Lock size={13} />}
            <span>{isAccepted ? "Click a device for CLI ·" : "Consoles locked (read-only) ·"}</span>
            <Cable size={13} />
            <span>Click a cable to inspect traffic</span>
          </div>
        )}

        {/* Console-Locked Warning Modal when clicking a device before accepting the ticket */}
        {blockedDev && !isAccepted && (
          <div className="lw-lock-backdrop" onClick={() => setBlockedDev(null)}>
            <div
              className="lw-lock-modal"
              role="alertdialog"
              aria-labelledby="lw-lock-title"
              aria-describedby="lw-lock-desc"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="lw-lock-head">
                <span className="lw-lock-ico" aria-hidden="true">
                  <Lock size={18} />
                </span>
                <div>
                  <h3 id="lw-lock-title">Accept ticket to open {blockedDev.hostname}</h3>
                  <small>{blockedDev.roleLabel} · Console access restricted in read-only mode</small>
                </div>
                <button
                  type="button"
                  className="icon-button"
                  onClick={() => setBlockedDev(null)}
                  aria-label="Dismiss warning"
                >
                  <X size={15} />
                </button>
              </div>
              <p id="lw-lock-desc">
                You can inspect the topology, cables, live traffic, and ping matrix freely before accepting{" "}
                <strong>{ticketId ?? "this ticket"}</strong>. To open device consoles and make configuration changes,
                accept the ticket first—this will also start its SLA countdown
                {slaBudgetLabel ? ` (${slaBudgetLabel})` : ""}.
              </p>
              <div className="lw-lock-actions">
                <button type="button" className="quiet-button" onClick={() => setBlockedDev(null)}>
                  Keep inspecting (read-only)
                </button>
                {onAcceptTicket && (
                  <button type="button" className="primary-action accept-action" onClick={acceptAndOpenBlocked}>
                    <Play size={14} aria-hidden="true" /> Accept ticket &amp; open {blockedDev.hostname}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Floating CLI Window overlaid directly on the Room Scene */}
        {store && activeTab && isAccepted && (
          <CliWindow
            store={store}
            tabs={openTabs}
            activeId={activeTab}
            scenario={scenario}
            onSelectTab={setActiveTab}
            onCloseTab={closeTab}
            onCloseAll={() => setActiveTab(null)}
          />
        )}
      </div>

      {/* Bottom Interactive Traffic Legend + Carrier Status */}
      <div className="lw-room-foot">
        {traffic ? (
          <TrafficLegend
            activeTypes={activeTypes}
            presentTypes={traffic.presentTypes}
            paused={trafficPaused || gamePaused}
            onToggleType={toggleType}
            onTogglePaused={() => setTrafficPaused((p) => !p)}
          />
        ) : (
          <span className="lw-rf-legend">
            <span><CheckCircle2 size={12} className="ico-up" aria-hidden="true" /> Link up</span>
            <span><AlertOctagon size={12} className="ico-down" aria-hidden="true" /> Link down</span>
            <span><Clock3 size={12} className="ico-wait" aria-hidden="true" /> Waiting</span>
          </span>
        )}
        <span className="lw-rf-tip">{isAccepted ? "Click any cable to inspect · Click hardware for CLI" : "Read-only preview · Accept ticket to unlock consoles"}</span>
      </div>
    </div>
  );
}
