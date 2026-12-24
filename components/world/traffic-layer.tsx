"use client";

import type { Dev, State } from "@/lib/engine/netsim";
import {
  TRAFFIC_META,
  type LinkFlow,
  type TrafficAnalysis,
  type TrafficType,
} from "@/lib/view/traffic-model";

interface TrafficLayerProps {
  state: State;
  analysis: TrafficAnalysis;
  activeTypes: Set<TrafficType>;
  paused: boolean;
  reducedMotion: boolean;
  /** Must match the exact curve geometry drawn in room-scene.tsx */
  geometryOf: (a: Dev, b: Dev) => { d: string; dRev: string; stopA: string; stopB: string; mid: [number, number] };
}

/** Distinct geometric packet marker per traffic type (never relies on colour alone) */
function PacketGlyph({ shape, color }: { shape: (typeof TRAFFIC_META)[TrafficType]["shape"]; color: string }) {
  switch (shape) {
    case "diamond": // DHCP
      return <polygon points="0,-6 6,0 0,6 -6,0" fill={color} stroke="#ffffff" strokeWidth={1.6} />;
    case "triangle": // DNS
      return <polygon points="0,-6 5.8,4.8 -5.8,4.8" fill={color} stroke="#ffffff" strokeWidth={1.5} strokeLinejoin="round" />;
    case "square": // Routing / Control
      return <rect x={-5} y={-5} width={10} height={10} rx={2} fill={color} stroke="#ffffff" strokeWidth={1.6} />;
    case "pill": // App Data
      return <rect x={-7} y={-4} width={14} height={8} rx={4} fill={color} stroke="#ffffff" strokeWidth={1.5} />;
    case "circle": // ICMP
    default:
      return <circle r={5.2} fill={color} stroke="#ffffff" strokeWidth={1.7} />;
  }
}

/** Static directional marker used when prefers-reduced-motion is on or simulation is paused */
function StaticFlowBadge({
  mid,
  flow,
  idx,
}: {
  mid: [number, number];
  flow: LinkFlow;
  idx: number;
}) {
  const meta = TRAFFIC_META[flow.type];
  const offset = (idx - 0.5) * 16;
  const isBad = flow.behavior !== "flow";
  return (
    <g transform={`translate(${(mid[0] + offset).toFixed(1)}, ${(mid[1] - 12).toFixed(1)})`}>
      <PacketGlyph shape={meta.shape} color={meta.color} />
      {isBad && (
        <circle r={8} fill="none" stroke="#dc2626" strokeWidth={1.4} strokeDasharray="2 2" />
      )}
    </g>
  );
}

/**
 * SVG animated packet layer rendered directly along the Room Scene cables.
 * - Healthy flows glide smoothly in their true direction (with return packet on bidirectional links).
 * - Broken/down links animate packets approaching the break and stopping/bouncing back.
 * - Failed exchanges animate packets reaching the fault hop and bouncing back with a drop ring.
 * - Looping flows (TTL expired) oscillate rapidly back and forth.
 * - Respects prefers-reduced-motion and simulation pause.
 */
export function TrafficLayer({
  state,
  analysis,
  activeTypes,
  paused,
  reducedMotion,
  geometryOf,
}: TrafficLayerProps) {
  const animate = !paused && !reducedMotion;

  return (
    <g className="lw-traffic-layer" pointerEvents="none" aria-hidden="true">
      {state.links.map((link, linkIdx) => {
        const a = state.devs[link.a[0]];
        const b = state.devs[link.b[0]];
        if (!a || !b) return null;

        const flows = (analysis.byLink[linkIdx] ?? []).filter((f) => activeTypes.has(f.type));
        if (!flows.length) return null;

        const geom = geometryOf(a, b);

        return (
          <g key={`tf-${linkIdx}`}>
            {flows.map((flow, fIdx) => {
              const meta = TRAFFIC_META[flow.type];
              if (!animate) {
                return <StaticFlowBadge key={flow.id} mid={geom.mid} flow={flow} idx={fIdx} />;
              }

              const begin = `${(fIdx * 0.55).toFixed(2)}s`;
              const dur = `${flow.durSec.toFixed(2)}s`;

              if (flow.behavior === "stop-mid") {
                // Packet leaves active end, hits the broken midpoint, and bounces back
                const paths =
                  flow.direction === "both"
                    ? [geom.stopA, geom.stopB]
                    : flow.direction === "a2b"
                      ? [geom.stopA]
                      : [geom.stopB];
                return (
                  <g key={flow.id}>
                    {paths.map((p, k) => (
                      <g key={k}>
                        <PacketGlyph shape={meta.shape} color="#dc2626" />
                        <circle r={8} fill="none" stroke="#dc2626" strokeWidth={1.3} opacity={0.75} />
                        <animateMotion
                          dur={dur}
                          begin={k === 0 ? begin : `${(fIdx * 0.55 + 0.9).toFixed(2)}s`}
                          repeatCount="indefinite"
                          path={p}
                        />
                      </g>
                    ))}
                  </g>
                );
              }

              if (flow.behavior === "bounce-end") {
                // Packet traverses toward the destination/switch, fails/drops, and bounces back
                const forward = flow.direction === "b2a" ? geom.dRev : geom.d;
                const reverse = flow.direction === "b2a" ? geom.d : geom.dRev;
                const outAndBack = `${forward} ${reverse.replace(/^M\s+[\d.-]+\s+[\d.-]+\s*/, "")}`;
                return (
                  <g key={flow.id}>
                    <PacketGlyph shape={meta.shape} color={meta.color} />
                    <circle r={8} fill="none" stroke="#d97706" strokeWidth={1.4} strokeDasharray="3 2" />
                    <animateMotion dur={`${(flow.durSec * 1.25).toFixed(2)}s`} begin={begin} repeatCount="indefinite" path={outAndBack} />
                  </g>
                );
              }

              if (flow.behavior === "loop") {
                // Rapid back-and-forth oscillation visualizing a routing loop (TTL exceeded)
                const bounceLoop = `${geom.d} ${geom.dRev.replace(/^M\s+[\d.-]+\s+[\d.-]+\s*/, "")}`;
                return (
                  <g key={flow.id}>
                    <PacketGlyph shape={meta.shape} color="#dc2626" />
                    <circle r={8.5} fill="none" stroke="#dc2626" strokeWidth={1.6} />
                    <animateMotion dur="1.45s" begin={begin} repeatCount="indefinite" path={bounceLoop} />
                  </g>
                );
              }

              // Healthy directional flow (with return packet when bidirectional)
              return (
                <g key={flow.id}>
                  {(flow.direction === "a2b" || flow.direction === "both") && (
                    <g>
                      <PacketGlyph shape={meta.shape} color={meta.color} />
                      <animateMotion dur={dur} begin={begin} repeatCount="indefinite" path={geom.d} />
                    </g>
                  )}
                  {(flow.direction === "b2a" || flow.direction === "both") && (
                    <g>
                      <PacketGlyph shape={meta.shape} color={meta.color} />
                      <animateMotion
                        dur={dur}
                        begin={`${(fIdx * 0.55 + flow.durSec * 0.5).toFixed(2)}s`}
                        repeatCount="indefinite"
                        path={geom.dRev}
                      />
                    </g>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
