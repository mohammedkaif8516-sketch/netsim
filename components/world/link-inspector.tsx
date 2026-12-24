"use client";

import {
  AlertOctagon,
  ArrowLeftRight,
  ArrowRight,
  Cable,
  CheckCircle2,
  Clock3,
  Terminal,
  X,
} from "lucide-react";
import type { LinkStatus } from "@/lib/state/net-status";
import {
  TRAFFIC_META,
  type FlowBehavior,
  type LinkInspection,
} from "@/lib/view/traffic-model";

interface LinkInspectorProps {
  info: LinkInspection;
  onClose: () => void;
  onOpenDeviceCli: (devId: string) => void;
}

const STATUS_LABEL: Record<LinkStatus, string> = {
  up: "Link Up",
  down: "Link Down",
  wait: "Waiting",
};

const BEHAVIOR_BADGE: Record<FlowBehavior, { text: string; tone: string }> = {
  flow: { text: "Flowing", tone: "good" },
  "stop-mid": { text: "Stopped (link down)", tone: "bad" },
  "bounce-end": { text: "No reply / dropped", tone: "warn" },
  loop: { text: "Looping (TTL)", tone: "bad" },
};

function StatusGlyph({ st }: { st: LinkStatus }) {
  if (st === "down") return <AlertOctagon size={13} aria-hidden="true" />;
  if (st === "wait") return <Clock3 size={13} aria-hidden="true" />;
  return <CheckCircle2 size={13} aria-hidden="true" />;
}

/**
 * Clickable cable inspector popover.
 * Displays endpoints, carrier status, interfaces, neutral VLANs, protocols, and live traffic flows.
 * Intentionally neutral: never diagnoses or highlights hidden config root causes.
 */
export function LinkInspector({ info, onClose, onOpenDeviceCli }: LinkInspectorProps) {
  return (
    <aside className="lw-link-pop" role="dialog" aria-label={`Link details: ${info.a.hostname} to ${info.b.hostname}`}>
      <header className="lw-lp-head">
        <div className="lw-lp-title">
          <Cable size={15} className="lw-lp-ico" aria-hidden="true" />
          <strong>
            {info.a.hostname} ↔ {info.b.hostname}
          </strong>
        </div>
        <span className={`lw-lp-status st-${info.status}`}>
          <StatusGlyph st={info.status} />
          {STATUS_LABEL[info.status]}
        </span>
        <button type="button" className="icon-button" onClick={onClose} aria-label="Close link inspector">
          <X size={14} />
        </button>
      </header>

      {/* Endpoints & Interfaces */}
      <div className="lw-lp-endpoints">
        {[info.a, info.b].map((ep) => (
          <div key={`${ep.devId}-${ep.iface}`} className="lw-lp-ep">
            <div className="lw-lp-ep-top">
              <strong>{ep.hostname}</strong>
              <span className={`lw-lp-carrier st-${ep.status}`}>
                {ep.adminShut ? "admin down" : ep.status === "up" ? "up/up" : "down"}
              </span>
            </div>
            <div className="lw-lp-ep-if">
              <code>{ep.iface}</code>
              {ep.l2Mode && <span className="lw-lp-mode">{ep.l2Mode}</span>}
            </div>
            {ep.ipCidr && <div className="lw-lp-ep-meta">IP: {ep.ipCidr}</div>}
            {ep.vlanSummary && <div className="lw-lp-ep-meta">{ep.vlanSummary}</div>}
            <button
              type="button"
              className="lw-lp-cli-btn"
              onClick={() => onOpenDeviceCli(ep.devId)}
            >
              <Terminal size={11} aria-hidden="true" /> Open {ep.hostname} CLI
            </button>
          </div>
        ))}
      </div>

      {/* VLANs & Protocols */}
      <dl className="lw-lp-facts">
        <div>
          <dt>VLANs</dt>
          <dd>{info.vlansSummary}</dd>
        </div>
        <div>
          <dt>Protocols</dt>
          <dd className="lw-lp-protos">
            {info.protocols.map((p) => (
              <span key={p} className={`lw-lp-proto ${p.includes("illustrative") ? "is-illus" : ""}`}>
                {p}
              </span>
            ))}
          </dd>
        </div>
      </dl>

      {/* What is flowing */}
      <div className="lw-lp-flows">
        <div className="lw-lp-section">Traffic on this link</div>
        {info.flows.length === 0 ? (
          <p className="lw-lp-empty">No active traffic detected on this link.</p>
        ) : (
          <ul>
            {info.flows.map((f) => {
              const meta = TRAFFIC_META[f.type];
              const beh = BEHAVIOR_BADGE[f.behavior];
              const dirText =
                f.direction === "both"
                  ? `${info.a.hostname} ↔ ${info.b.hostname}`
                  : f.direction === "a2b"
                    ? `${info.a.hostname} → ${info.b.hostname}`
                    : `${info.b.hostname} → ${info.a.hostname}`;
              return (
                <li key={f.id}>
                  <div className="lw-lp-flow-top">
                    <span className="lw-lp-type" style={{ background: meta.bg, color: meta.color }}>
                      {meta.shortLabel}
                    </span>
                    <span className="lw-lp-dir">
                      {f.direction === "both" ? (
                        <ArrowLeftRight size={11} aria-hidden="true" />
                      ) : (
                        <ArrowRight size={11} aria-hidden="true" />
                      )}
                      {dirText}
                    </span>
                    <span className={`lw-lp-beh tone-${beh.tone}`}>{beh.text}</span>
                  </div>
                  <div className="lw-lp-flow-sub">
                    <span>{f.summary}</span>
                    <em className={`lw-lp-src src-${f.source}`}>
                      {f.source === "illustrative" ? "Illustrative" : "Simulated"}
                    </em>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
}
