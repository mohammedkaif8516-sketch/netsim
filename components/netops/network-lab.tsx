"use client";

import { useState, useSyncExternalStore } from "react";
import { ArrowLeft, Eye, Lock, Monitor, Network, Play, RotateCcw, X } from "lucide-react";
import { NetLab, runAfter, type Store } from "@/lib/engine/netsim";
import { useGame } from "@/lib/state/game-store";
import { fmtSla } from "@/lib/state/format";
import { useLabSnapshots } from "@/lib/state/lab-snapshots";
import type { Ticket } from "@/lib/data/tickets";
import { placeOf } from "@/lib/data/world";
import type { Scenario } from "@/lib/scenarios/types";
import { acceptTicket, useAcceptedMap } from "@/lib/view/accepted-store";
import { RoomScene } from "@/components/world/room-scene";

interface Props {
  ticket: Ticket;
  scenario?: Scenario;
  store: Store;
  passed: number;
  total: number;
  onBack: () => void;
}

/**
 * Renders whatever scenario the ticket points at. Remount with key={ticket.id} to reset the lab.
 * Presentation upgraded to the bright Illustrated Room + Floating CLI while keeping <NetLab> mounted
 * so device registration, snapshots, and optional Classic Canvas view remain 100% intact.
 * Enforces read-only inspection until the player accepts the ticket.
 */
export function NetworkLab({ ticket, scenario, store, passed, total, onBack }: Props) {
  const hints = useGame((g) => g.hints[ticket.id] ?? 0);
  const takeHint = useGame((g) => g.takeHint);
  const resolved = useGame((g) => g.resolved);
  const accepted = useAcceptedMap();
  const place = placeOf(ticket.deptId);

  const isAccepted = !!resolved[ticket.id] || !!accepted[ticket.id];

  // keeps this ticket's lab saved, and restores it if you've been here before
  const [restored, dismissRestored] = useLabSnapshots(ticket.id, store);
  const [labMode, setLabMode] = useState<"room" | "classic">("room");
  const [classicWarn, setClassicWarn] = useState(false);
  const liveState = useSyncExternalStore(store.subscribe, store.get, store.get);

  const handleReset = () => {
    store.reset();
    runAfter(store);
    dismissRestored();
  };

  const siteTag = scenario?.sites
    ? (id: string) => {
        const dId = scenario.sites?.[id];
        return dId ? placeOf(dId).city.name : undefined;
      }
    : undefined;

  return (
    <section className="lab-panel" aria-label="Department network lab">
      <div className="lab-heading">
        <button type="button" className="quiet-button" onClick={onBack}>
          <ArrowLeft size={14} aria-hidden="true" /> Back to map
        </button>

        <div className="lab-head-title">
          <span className={`priority-tag priority-${ticket.priority.toLowerCase()}`}>
            <i />
            {ticket.priority}
          </span>
          <strong>{ticket.id}</strong>
          <span className="lab-head-sep">·</span>
          <span>{place.dept.name}</span>
          <span className="lab-head-sep">·</span>
          <span className="lab-head-sc">{scenario?.title ?? ticket.category}</span>
        </div>

        <div className="lab-head-right">
          {scenario && (
            <div className="map-view-toggle" role="group" aria-label="Lab presentation mode">
              <button
                type="button"
                className={`view-button ${labMode === "room" ? "selected" : ""}`}
                onClick={() => setLabMode("room")}
                aria-pressed={labMode === "room"}
              >
                <Monitor size={13} /> Room
              </button>
              <button
                type="button"
                className={`view-button ${labMode === "classic" ? "selected" : ""}`}
                onClick={() => setLabMode("classic")}
                aria-pressed={labMode === "classic"}
              >
                <Network size={13} /> Classic
              </button>
            </div>
          )}
          {isAccepted ? (
            <span className="live-label">
              <i /> {scenario ? "SIMULATION READY" : "NO SCENARIO"}
            </span>
          ) : (
            <span className="lw-ro-pill">
              <Eye size={12} aria-hidden="true" /> READ-ONLY
            </span>
          )}
        </div>
      </div>

      {restored && isAccepted && (
        <div className="lab-restored" role="status">
          <span>
            ↺ Picked up where you left off · {restored.commands} command{restored.commands === 1 ? "" : "s"} typed so far
          </span>
          <button type="button" className="quiet-button" onClick={handleReset}>
            <RotateCcw size={12} aria-hidden="true" /> Start over
          </button>
        </div>
      )}

      {!scenario ? (
        <div className="lab-empty">
          <b>Lab not built yet</b>
          <span>
            Add <code>scenarios/&lt;id&gt;.tsx</code> and set <code>scenarioId</code> on {ticket.id} in{" "}
            <code>data/tickets.ts</code>.
          </span>
        </div>
      ) : (
        <>
          {/* Living-World Illustrated Room + Floating CLI Window (Default) */}
          {labMode === "room" && (
            <div className="lw-lab-room-host">
              <RoomScene
                state={liveState}
                store={store}
                scenario={scenario}
                deptId={ticket.deptId}
                siteTag={siteTag}
                hintsRevealed={hints}
                onTakeHint={() => takeHint(ticket.id)}
                onResetLab={handleReset}
                passed={passed}
                total={total}
                isAccepted={isAccepted}
                onAcceptTicket={() => acceptTicket(ticket.id)}
                ticketId={ticket.id}
                slaBudgetLabel={fmtSla(ticket.slaSec)}
              />
            </div>
          )}

          {/* Engine Mount: always mounted so <scenario.Topology /> registers devices & cables into `store`.
              In Classic mode while unaccepted, capture-phase click guard blocks opening device consoles and warns the user. */}
          <div
            className={`simulator-frame ${!isAccepted ? "is-readonly" : ""}`}
            style={{ display: labMode === "classic" ? "block" : "none", position: "relative" }}
            onClickCapture={(e) => {
              if (isAccepted) return;
              const target = e.target as HTMLElement;
              if (target.closest(".ns-node")) {
                e.preventDefault();
                e.stopPropagation();
                setClassicWarn(true);
              }
            }}
          >
            {labMode === "classic" && !isAccepted && (
              <div className="lw-readonly-banner" role="status">
                <div className="lw-ro-copy">
                  <Eye size={14} aria-hidden="true" />
                  <strong>Read-only inspection</strong>
                  <span>
                    SLA timer is paused ({fmtSla(ticket.slaSec)}). Accept {ticket.id} to open device consoles and edit configuration.
                  </span>
                </div>
                <button
                  type="button"
                  className="lw-ro-accept-btn"
                  onClick={() => {
                    acceptTicket(ticket.id);
                    setClassicWarn(false);
                  }}
                >
                  <Play size={12} aria-hidden="true" /> Accept ticket
                </button>
              </div>
            )}

            <NetLab
              title={scenario.canvas.title}
              width={scenario.canvas.width}
              height={scenario.canvas.height}
              store={store}
              autoLabels
            >
              <scenario.Topology />
            </NetLab>

            {labMode === "classic" && classicWarn && !isAccepted && (
              <div className="lw-lock-backdrop" onClick={() => setClassicWarn(false)}>
                <div className="lw-lock-modal" role="alertdialog" onClick={(e) => e.stopPropagation()}>
                  <div className="lw-lock-head">
                    <span className="lw-lock-ico" aria-hidden="true">
                      <Lock size={18} />
                    </span>
                    <div>
                      <h3>Accept ticket to open device console</h3>
                      <small>Console access is restricted in read-only mode</small>
                    </div>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setClassicWarn(false)}
                      aria-label="Dismiss warning"
                    >
                      <X size={15} />
                    </button>
                  </div>
                  <p>
                    Accept <strong>{ticket.id}</strong> to unlock device consoles, make configuration changes, and start
                    its SLA timer ({fmtSla(ticket.slaSec)}).
                  </p>
                  <div className="lw-lock-actions">
                    <button type="button" className="quiet-button" onClick={() => setClassicWarn(false)}>
                      Keep inspecting
                    </button>
                    <button
                      type="button"
                      className="primary-action accept-action"
                      onClick={() => {
                        acceptTicket(ticket.id);
                        setClassicWarn(false);
                      }}
                    >
                      <Play size={14} aria-hidden="true" /> Accept ticket
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
