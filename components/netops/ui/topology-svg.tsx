"use client";

import { useMemo } from "react";
import { maskLen, planLabels, shortIf, type Dev, type EndLabels, type PBox, type State } from "@/lib/engine/netsim";
import { endStatus, linkStatus, worse, type LinkStatus } from "@/lib/state/net-status";

const isPhys = (n: string) => !n.startsWith("Vlan") && !n.startsWith("Loopback");
const P_H = 18;

/** High-contrast light-mode status palette */
const LIGHT_STATUS: Record<LinkStatus, string> = {
  up: "#16a34a",
  wait: "#d97706",
  down: "#dc2626",
};

const LIGHT_FILL: Record<LinkStatus, string> = {
  up: "#f0fdf4",
  wait: "#fffbeb",
  down: "#fef2f2",
};

/** Neutral text lines under a device name */
function facts(s: State, d: Dev): string[] {
  if (d.kind === "vpc") {
    const i = d.ifaces.eth0;
    return [i?.ip ? `${i.ip}/${maskLen(i.mask!)}` : "No IP", ...(d.gw ? [`GW ${d.gw}`] : [])];
  }
  if (d.kind === "router") {
    const l = Object.entries(d.ifaces)
      .filter(([n, i]) => i.ip && isPhys(n) && !i.shut)
      .slice(0, 3)
      .map(([n, i]) => `${shortIf(n)} ${i.ip}/${maskLen(i.mask!)}`);
    return l.length ? l : ["No active IPs"];
  }
  return [`${Object.keys(d.vlans).length} VLAN${Object.keys(d.vlans).length === 1 ? "" : "s"}`];
}

/** Place device text where no cable leaves: below by default, above if a cable goes down */
function textSide(state: State, d: Dev): "below" | "above" {
  let down = false;
  let upward = false;
  for (const l of state.links) {
    const other = l.a[0] === d.id ? l.b[0] : l.b[0] === d.id ? l.a[0] : null;
    const o = other && state.devs[other];
    if (!o) continue;
    const L = Math.hypot(o.x - d.x, o.y - d.y) || 1;
    const uy = (o.y - d.y) / L;
    if (uy > 0.55) down = true;
    if (uy < -0.55) upward = true;
  }
  return down && !upward ? "above" : "below";
}

function Icon({ kind, color, bg }: { kind: string; color: string; bg: string }) {
  const stroke = { fill: "none", stroke: color, strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  if (kind === "router")
    return (
      <>
        <circle r={29} fill={bg} stroke={color} strokeWidth={2.2} />
        <path
          {...stroke}
          d="M-14 0H14M-14 0l5-5M-14 0l5 5M14 0l-5-5M14 0l-5 5M0-14V14M0-14l-5 5M0-14l5 5M0 14l-5-5M0 14l5-5"
        />
      </>
    );
  if (kind === "switch")
    return (
      <>
        <rect x={-31} y={-19} width={62} height={38} rx={9} fill={bg} stroke={color} strokeWidth={2.2} />
        <path {...stroke} d="M-17-6H17M17-6l-5-4M17-6l-5 4M17 6H-17M-17 6l5-4M-17 6l5 4" />
      </>
    );
  return (
    <>
      <rect x={-22} y={-17} width={44} height={28} rx={6} fill={bg} stroke={color} strokeWidth={2.2} />
      <path {...stroke} d="M-9 19H9M0 11v8" />
    </>
  );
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

/**
 * Light-mode live schematic diagram of one lab: devices, cables coloured and patterned by real state
 * (solid green up, dashed red + X badge down, dotted amber waiting), plus interface pills and subnets.
 */
export function TopologySvg({ state, compact = false, focus, tag, onDevice, label }: Props) {
  const devs = Object.values(state.devs);
  const side: Record<string, "below" | "above"> = {};
  for (const d of devs) side[d.id] = compact ? "below" : textSide(state, d);

  const nodeBox = (d: Dev): PBox => {
    if (compact) return { x: d.x - 34, y: d.y - 34, w: 68, h: 68 };
    const lines = facts(state, d).length + (tag?.(d.id) ? 1 : 0);
    const ext = 62 + 13 * lines + 8;
    return side[d.id] === "below"
      ? { x: d.x - 58, y: d.y - 34, w: 116, h: 34 + ext }
      : { x: d.x - 58, y: d.y - ext, w: 116, h: ext + 34 };
  };

  const plan = useMemo(
    () => (compact || !devs.length ? null : planLabels(state.devs, state.links, undefined, nodeBox)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [state, compact, tag],
  );
  if (!devs.length) return null;

  const boxes: { x: number; y: number; w: number; h: number }[] = devs.map(nodeBox);
  if (plan) {
    for (const l of plan.links) {
      for (const e of [l.a, l.b]) {
        boxes.push(e.pill);
        if (e.tag) boxes.push(e.tag);
      }
    }
    boxes.push(...plan.nets);
  }
  const m = compact ? 10 : 22;
  const minX = Math.min(...boxes.map((b) => b.x)) - m;
  const maxX = Math.max(...boxes.map((b) => b.x + b.w)) + m;
  const minY = Math.min(...boxes.map((b) => b.y)) - m;
  const maxY = Math.max(...boxes.map((b) => b.y + b.h)) + m;

  const links = state.links.map((l) => ({ l, st: linkStatus(state, l) }));
  const devStatus: Record<string, LinkStatus> = {};
  for (const { l, st } of links) {
    for (const id of [l.a[0], l.b[0]]) devStatus[id] = worse(devStatus[id] ?? "up", st);
  }
  for (const d of devs) {
    if (d.kind === "vpc" && !d.ifaces.eth0?.ip) devStatus[d.id] = worse(devStatus[d.id] ?? "up", "wait");
  }

  const endG = (e: EndLabels, st: LinkStatus, key: string) => {
    const col = LIGHT_STATUS[st];
    return (
      <g key={key}>
        <g transform={`translate(${e.pill.x},${e.pill.y})`}>
          <rect width={e.pill.w} height={P_H} rx={9} fill="#ffffff" stroke={col} strokeWidth={1.3} />
          <circle cx={9} cy={9} r={3.2} fill={col} />
          <text x={16} y={12.8} fontSize={10.5} fontWeight={650} fill="#0f2437">
            {e.pill.text}
          </text>
        </g>
        {e.tag && (
          <g transform={`translate(${e.tag.x},${e.tag.y})`}>
            <rect width={e.tag.w} height={e.tag.h} rx={6} fill="#ffffff" stroke={col} strokeWidth={1.3} />
            <text x={e.tag.w / 2} y={15.5} textAnchor="middle" fontSize={12} fontWeight={750} fill="#0f2437">
              {e.tag.text}
            </text>
          </g>
        )}
      </g>
    );
  };

  return (
    <svg
      className={`nm-topo ${compact ? "compact" : ""}`}
      viewBox={`${minX} ${minY} ${maxX - minX} ${maxY - minY}`}
      role="img"
      aria-label={label ?? "Network schematic"}
    >
      {!compact && (
        <defs>
          <pattern id="lw-schem-grid" width="28" height="28" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="1" fill="#c7d9e8" />
          </pattern>
          <filter id="lw-schem-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#0f2437" floodOpacity="0.1" />
          </filter>
        </defs>
      )}

      {!compact && (
        <rect x={minX} y={minY} width={maxX - minX} height={maxY - minY} fill="url(#lw-schem-grid)" />
      )}

      {links.map(({ l, st }, i) => {
        const a = state.devs[l.a[0]];
        const b = state.devs[l.b[0]];
        if (!a || !b) return null;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const c = LIGHT_STATUS[st];
        const p = plan?.links[i];
        return (
          <g key={i} className={`nm-tlink ${st}`}>
            {!compact && (
              <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#ffffff" strokeWidth={5.2} strokeLinecap="round" />
            )}
            <line
              className={`nm-line ${st} ${st === "up" ? "flow" : ""}`}
              x1={a.x}
              y1={a.y}
              x2={b.x}
              y2={b.y}
              stroke={c}
            />
            {st === "down" && !compact && (
              <g transform={`translate(${mx},${my})`}>
                <circle r={10} fill="#ffffff" stroke={c} strokeWidth={1.8} />
                <path d="M-4-4L4 4M4-4L-4 4" stroke={c} strokeWidth={2.2} strokeLinecap="round" />
              </g>
            )}
            {p && endG(p.a, endStatus(state, l.a[0], l.a[1]), "a")}
            {p && endG(p.b, endStatus(state, l.b[0], l.b[1]), "b")}
          </g>
        );
      })}

      {plan?.nets.map((n, i) => (
        <g key={`n${i}`} transform={`translate(${n.x},${n.y})`}>
          <rect width={n.w} height={19} rx={9.5} fill="rgba(255,255,255,0.92)" stroke="#cbd5e1" strokeWidth={1} />
          <text x={n.w / 2} y={13} textAnchor="middle" fontSize={11.5} fontWeight={700} fill="#334e68">
            {n.text}
          </text>
        </g>
      ))}

      {devs.map((d) => {
        const st = devStatus[d.id] ?? "up";
        const color = LIGHT_STATUS[st];
        const bg = compact ? "#ffffff" : LIGHT_FILL[st];
        const dim = focus && !focus(d.id);
        const cap = tag?.(d.id);
        const f = compact ? [] : facts(state, d);
        const go = onDevice ? () => onDevice(d.id) : undefined;
        return (
          <g
            key={d.id}
            transform={`translate(${d.x},${d.y})`}
            opacity={dim ? 0.45 : 1}
            className={`nm-tdev ${st}`}
            filter={compact ? undefined : "url(#lw-schem-shadow)"}
            role={go ? "button" : undefined}
            tabIndex={go ? 0 : undefined}
            onClick={go}
            onKeyDown={
              go
                ? (e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      go();
                    }
                  }
                : undefined
            }
            style={go ? { cursor: "pointer" } : undefined}
          >
            <Icon kind={d.kind} color={color} bg={bg} />
            {!compact &&
              (side[d.id] === "below" ? (
                <>
                  <text y={47} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#0f2437">
                    {d.hostname}
                  </text>
                  {f.map((x, i) => (
                    <text
                      key={i}
                      y={61 + i * 13}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={600}
                      fill={x === "No IP" ? "#b45309" : "#4b647a"}
                    >
                      {x}
                    </text>
                  ))}
                  {cap && (
                    <text y={62 + f.length * 13 + 2} textAnchor="middle" fontSize={9} fontWeight={700} letterSpacing={0.6} fill="#647c92">
                      {cap.toUpperCase()}
                    </text>
                  )}
                </>
              ) : (
                <>
                  <text y={-41} textAnchor="middle" fontSize={12.5} fontWeight={800} fill="#0f2437">
                    {d.hostname}
                  </text>
                  {f.map((x, i) => (
                    <text
                      key={i}
                      y={-54 - i * 13}
                      textAnchor="middle"
                      fontSize={10}
                      fontWeight={600}
                      fill={x === "No IP" ? "#b45309" : "#4b647a"}
                    >
                      {x}
                    </text>
                  ))}
                  {cap && (
                    <text y={-56 - f.length * 13} textAnchor="middle" fontSize={9} fontWeight={700} letterSpacing={0.6} fill="#647c92">
                      {cap.toUpperCase()}
                    </text>
                  )}
                </>
              ))}
          </g>
        );
      })}
    </svg>
  );
}
