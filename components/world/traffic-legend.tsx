"use client";

import { useState } from "react";
import { Eye, EyeOff, Info, X } from "lucide-react";
import {
  TRAFFIC_META,
  TRAFFIC_ORDER,
  type TrafficType,
} from "@/lib/view/traffic-model";

interface TrafficLegendProps {
  activeTypes: Set<TrafficType>;
  presentTypes: Set<TrafficType>;
  paused: boolean;
  onToggleType: (t: TrafficType) => void;
  onTogglePaused: () => void;
}

function LegendShape({ shape, color }: { shape: (typeof TRAFFIC_META)[TrafficType]["shape"]; color: string }) {
  return (
    <svg width="14" height="14" viewBox="-8 -8 16 16" aria-hidden="true" className="lw-leg-shape">
      {shape === "diamond" && <polygon points="0,-6 6,0 0,6 -6,0" fill={color} />}
      {shape === "triangle" && <polygon points="0,-6 6,5 -6,5" fill={color} />}
      {shape === "square" && <rect x="-5" y="-5" width="10" height="10" rx="2" fill={color} />}
      {shape === "pill" && <rect x="-7" y="-4" width="14" height="8" rx="4" fill={color} />}
      {shape === "circle" && <circle r="5.2" fill={color} />}
    </svg>
  );
}

export function TrafficLegend({
  activeTypes,
  presentTypes,
  paused,
  onToggleType,
  onTogglePaused,
}: TrafficLegendProps) {
  const [showInfo, setShowInfo] = useState(false);

  return (
    <div className="lw-traffic-legend-wrap">
      <div className="lw-traffic-legend" role="group" aria-label="Traffic flow legend and filters">
        <button
          type="button"
          className={`lw-leg-motion ${paused ? "is-off" : ""}`}
          onClick={onTogglePaused}
          title={paused ? "Show packet animations" : "Pause packet animations"}
          aria-pressed={!paused}
        >
          {paused ? <EyeOff size={12} aria-hidden="true" /> : <Eye size={12} aria-hidden="true" />}
          <span>{paused ? "Paused" : "Traffic"}</span>
        </button>

        {TRAFFIC_ORDER.map((type) => {
          const meta = TRAFFIC_META[type];
          const on = activeTypes.has(type);
          const activeNow = presentTypes.has(type);
          return (
            <button
              key={type}
              type="button"
              className={`lw-leg-chip ${on ? "on" : "off"} ${activeNow ? "has-flow" : "idle"}`}
              onClick={() => onToggleType(type)}
              aria-pressed={on}
              title={`${meta.label} (${meta.defaultSource === "illustrative" ? "Illustrative" : "Simulated"}): ${meta.description}`}
            >
              <LegendShape shape={meta.shape} color={on ? meta.color : "#94a3b8"} />
              <span>{meta.shortLabel}</span>
              {meta.defaultSource === "illustrative" && <em className="lw-leg-illus">illus.</em>}
            </button>
          );
        })}

        <button
          type="button"
          className="lw-leg-info-btn"
          onClick={() => setShowInfo((s) => !s)}
          aria-expanded={showInfo}
          aria-label="About simulated vs illustrative traffic"
          title="What is engine-simulated vs illustrative?"
        >
          <Info size={13} />
        </button>
      </div>

      {showInfo && (
        <div className="lw-leg-popover" role="dialog" aria-label="Traffic data sources">
          <div className="lw-leg-pop-head">
            <strong>Simulated vs. Illustrative Traffic</strong>
            <button type="button" className="icon-button" onClick={() => setShowInfo(false)} aria-label="Close info">
              <X size={13} />
            </button>
          </div>
          <ul>
            <li>
              <strong>Simulated (Engine-verified):</strong> ICMP reachability, drops, timeouts, and TTL loops come directly from <code>route()</code> / <code>probe()</code>. DHCP reflects real host leases and pools. Routing/Control appears only when OSPF, EIGRP, RIP, or VTP is active.
            </li>
            <li>
              <strong>Illustrative (illus.):</strong> DNS queries and Application Data pulses are ambient visualizers gated on real engine reachability—they never cross a down or unreachable path.
            </li>
          </ul>
        </div>
      )}
    </div>
  );
}
