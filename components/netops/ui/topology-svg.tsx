"use client";

import { useMemo } from "react";
import { maskLen, planPills, shortIf, type Dev, type State } from "@/lib/engine/netsim";
import { STATUS_COLOR, endStatus, linkStatus, worse, type LinkStatus } from "@/lib/state/net-status";

const isPhys = (n: string) => !n.startsWith("Vlan") && !n.startsWith("Loopback");

/** the text lines under a device name */
function facts(s: State, d: Dev): string[] {
  if (d.kind === "vpc") {
    const i = d.ifaces.eth0;
    return [i?.ip ? `${i.ip}/${maskLen(i.mask!)}` : "no ip", ...(d.gw ? [`gw ${d.gw}`] : [])];
  }
  if (d.kind === "router") {
    const l = Object.entries(d.ifaces).filter(([n, i]) => i.ip && isPhys(n) && !i.shut).slice(0, 3).map(([n, i]) => `${shortIf(n)} ${i.ip}/${maskLen(i.mask!)}`);
    return l.length ? l : ["no addresses"];
  }
  return [`${Object.keys(d.vlans).length + 1} VLANs`];
}

/** same geometry as the lab's interface pills (netsim.tsx), so the planner's positions can be reused here */
const P_CLEAR = 62, P_H = 18;
const pillW = (n: string) => n.length * 6.6 + 24;
function pillBox(d: Dev, name: string, ux: number, uy: number, clear: number, shx: number, shy: number) {
  const w = pillW(name);
  return {
    w,
    x: d.x + ux * clear + shx - (ux < -0.3 ? w : ux > 0.3 ? 0 : w / 2),
    y: d.y + uy * clear + shy - 9 + (Math.abs(uy) > 0.7 ? uy * (clear - P_CLEAR + 6) : 0),
  };
}

function Icon({ kind, color }: { kind: string; color: string }) {
  const stroke = { fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  if (kind === "router")
    return <><circle r={29} fill="#13202b" stroke={color} strokeWidth={2} /><path {...stroke} d="M-14 0H14M-14 0l5-5M-14 0l5 5M14 0l-5-5M14 0l-5 5M0-14V14M0-14l-5 5M0-14l5 5M0 14l-5-5M0 14l5-5" /></>;
  if (kind === "switch")
    return <><rect x={-31} y={-19} width={62} height={38} rx={7} fill="#13202b" stroke={color} strokeWidth={2} /><path {...stroke} d="M-17-6H17M17-6l-5-4M17-6l-5 4M17 6H-17M-17 6l5-4M-17 6l5 4" /></>;
  return <><rect x={-21} y={-17} width={42} height={28} rx={4} fill="#13202b" stroke={color} strokeWidth={2} /><path {...stroke} d="M-9 19H9M0 11v8" /></>;
}

/** put a device's text where no cable leaves: below by default, above if a cable goes down */
function textSide(state: State, d: Dev): "below" | "above" {
  let down = false, upward = false;
  for (const l of state.links) {
    const other = l.a[0] === d.id ? l.b[0] : l.b[0] === d.id ? l.a[0] : null;
    const o = other && state.devs[other];
    if (!o) continue;
    const L = Math.hypot(o.x - d.x, o.y - d.y) || 1, uy = (o.y - d.y) / L;
    if (uy > 0.55) down = true;
    if (uy < -0.55) upward = true;
  }
  return down && !upward ? "above" : "below";
}

interface Props {
  state: State;
  /** thumbnail: no labels or text, thinner everything */
  compact?: boolean;
  /** devices outside the focus are dimmed (e.g. the other sites of a WAN lab) */
  focus?: (id: string) => boolean;
  /** a small caption under a device, such as its site */
  tag?: (id: string) => string | undefined;
  onDevice?: (id: string) => void;
  label?: string;
}

/** Live diagram of one lab: devices, every cable coloured by its real state (green up, red down, amber waiting). */
export function TopologySvg({ state, compact = false, focus, tag, onDevice, label }: Props) {
  const devs = Object.values(state.devs);
  const plans = useMemo(() => (compact ? [] : planPills(state.devs, state.links)), [state, compact]);
  if (!devs.length) return null;

  const pad = compact ? 44 : 78;
  const side: Record<string, "below" | "above"> = {};
  for (const d of devs) side[d.id] = compact ? "below" : textSide(state, d);
  const textH = (d: Dev) => 62 + 12 * (facts(state, d).length + (tag ? 1 : 0)) + 16;
  const minX = Math.min(...devs.map((d) => d.x)) - pad, maxX = Math.max(...devs.map((d) => d.x)) + pad;
  const minY = Math.min(...devs.map((d) => d.y - (compact ? 0 : side[d.id] === "above" ? textH(d) : 50))) - (compact ? pad : 24);
  const maxY = Math.max(...devs.map((d) => d.y + (compact ? 0 : side[d.id] === "below" ? textH(d) : 44))) + (compact ? pad : 16);

  const links = state.links.map((l) => ({ l, st: linkStatus(state, l) }));
  const devStatus: Record<string, LinkStatus> = {};
  for (const { l, st } of links) for (const id of [l.a[0], l.b[0]]) devStatus[id] = worse(devStatus[id] ?? "up", st);
  for (const d of devs) if (d.kind === "vpc" && !d.ifaces.eth0?.ip) devStatus[d.id] = worse(devStatus[d.id] ?? "up", "wait");

  return (
    <svg className={`nm-topo ${compact ? "compact" : ""}`} viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`} role="img" aria-label={label ?? "Network topology"}>
      {links.map(({ l, st }, i) => {
        const a = state.devs[l.a[0]], b = state.devs[l.b[0]];
        if (!a || !b) return null;
        const L = Math.hypot(b.x - a.x, b.y - a.y) || 1, ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, p = plans[i];
        const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2, c = STATUS_COLOR[st];
        return (
          <g key={i} className={`nm-tlink ${st}`}>
            <line className={`nm-line ${st} ${st === "up" ? "flow" : ""}`} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={c} />
            {st === "down" && !compact && <g transform={`translate(${mx},${my})`}><circle r={9} fill="#2a1316" stroke={c} strokeWidth={1.5} /><path d="M-4-4L4 4M4-4L-4 4" stroke={c} strokeWidth={2} strokeLinecap="round" /></g>}
            {p && ([[a, p.na, ux, uy, p.ca, p.ax, p.ay, l.a], [b, p.nb, -ux, -uy, p.cb, p.bx, p.by, l.b]] as const).map(([d, name, dx, dy, clear, shx, shy, end], k) => {
              const bx = pillBox(d, name, dx, dy, clear, shx, shy), es = endStatus(state, end[0], end[1]);
              return (
                <g key={k} transform={`translate(${bx.x},${bx.y})`}>
                  <rect width={bx.w} height={P_H} rx={9} fill="#172531" stroke={STATUS_COLOR[es === "wait" ? "wait" : es]} strokeWidth={1.3} />
                  <circle cx={9} cy={9} r={3.2} fill={STATUS_COLOR[es]} />
                  <text x={16} y={13} fontSize={10.5} fontFamily="ui-monospace, monospace" fill="#dae6ee">{name}</text>
                </g>
              );
            })}
          </g>
        );
      })}
      {devs.map((d) => {
        const st = devStatus[d.id] ?? "up", color = STATUS_COLOR[st], dim = focus && !focus(d.id), cap = tag?.(d.id), f = compact ? [] : facts(state, d);
        const go = onDevice ? () => onDevice(d.id) : undefined;
        return (
          <g key={d.id} transform={`translate(${d.x},${d.y})`} opacity={dim ? 0.42 : 1} className={`nm-tdev ${st}`}
            role={go ? "button" : undefined} tabIndex={go ? 0 : undefined} onClick={go} onKeyDown={go ? (e) => { if (e.key === "Enter" || e.key === " ") go(); } : undefined} style={go ? { cursor: "pointer" } : undefined}>
            <Icon kind={d.kind} color={color} />
            {!compact && (side[d.id] === "below" ? (
              <>
                <text y={48} textAnchor="middle" fontSize={12} fontWeight={700} fill="#e5edf5">{d.hostname}</text>
                {f.map((x, i) => <text key={i} y={62 + i * 12} textAnchor="middle" fontSize={9.5} fontFamily="ui-monospace, monospace" fill={x === "no ip" ? STATUS_COLOR.wait : "#8ea0b0"}>{x}</text>)}
                {cap && <text y={62 + f.length * 12 + 2} textAnchor="middle" fontSize={9} letterSpacing={0.8} fill="#6f8798">{cap.toUpperCase()}</text>}
              </>
            ) : (
              <>
                <text y={-42} textAnchor="middle" fontSize={12} fontWeight={700} fill="#e5edf5">{d.hostname}</text>
                {f.map((x, i) => <text key={i} y={-54 - i * 12} textAnchor="middle" fontSize={9.5} fontFamily="ui-monospace, monospace" fill={x === "no ip" ? STATUS_COLOR.wait : "#8ea0b0"}>{x}</text>)}
                {cap && <text y={-56 - f.length * 12} textAnchor="middle" fontSize={9} letterSpacing={0.8} fill="#6f8798">{cap.toUpperCase()}</text>}
              </>
            ))}
          </g>
        );
      })}
    </svg>
  );
}