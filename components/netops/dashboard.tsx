"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  PanelLeftOpen,
  PanelRightOpen,
  Pause,
  Play,
} from "lucide-react";
import { ticketById, tickets, type Ticket } from "@/lib/data/tickets";
import { scenarioFor } from "@/lib/scenarios";
import { useGame } from "@/lib/state/game-store";
import { snapshot } from "@/lib/state/health";
import { useCheckResults, useLabStore } from "@/lib/state/use-lab";
import { useLabRecorder } from "@/lib/state/lab-session";
import { hydrateSnapshots } from "@/lib/state/lab-snapshots";
import { saveTimers } from "@/lib/state/timers";
import { useLayoutState } from "@/lib/view/layout-state";
import { holdUnacceptedDeadlines, hydrateAccepted, useAcceptedVersion } from "@/lib/view/accepted-store";
import { TicketQueue } from "./ticket-queue";
import { NetworkLab } from "./network-lab";
import { WorldMap } from "./world-map";
import { Topbar } from "./ui/topbar";
import { TicketDetail } from "./ui/ticket-detail";
import { HealthPanel } from "./ui/health-panel";
import { KnowledgeDrawer } from "./ui/knowledge-drawer";
import { DebriefModal } from "./ui/debrief-modal";
import { LogbookDrawer } from "./ui/logbook-drawer";

/** Composition only: state lives in state/, data in data/, labs in scenarios/. */
export function NetOpsDashboard() {
  const { selectedId, view, setView, setMapMode, select, paused, togglePause, resolved } = useGame();
  const [homeSeq, setHomeSeq] = useState(0);
  const acceptedVersion = useAcceptedVersion();
  const { leftOpen, rightOpen, healthOpen, toggleLeft, toggleRight, toggleHealth, setRightOpen } = useLayoutState();

  const ticket = ticketById(selectedId) ?? tickets[0];
  const scenario = scenarioFor(ticket);
  const store = useLabStore(ticket.id);
  const results = useCheckResults(store, scenario?.checks ?? []);
  useLabRecorder(ticket.id, store, () => useGame.getState().paused); // records console commands for the debrief

  // hydrate persisted XP / resolved tickets, accepted flags, deadlines, and run the 1s clock
  useEffect(() => {
    void useGame.persist.rehydrate();
    hydrateSnapshots(); // saved labs from earlier visits, so the queue can show your progress
    hydrateAccepted();
    useGame.getState().init();
    holdUnacceptedDeadlines();
    const id = setInterval(() => {
      useGame.getState().tick();
      holdUnacceptedDeadlines();
    }, 1000);
    useGame.getState().tick();
    holdUnacceptedDeadlines();
    return () => clearInterval(id);
  }, []);

  // Re-pin unaccepted deadlines whenever pause state or accepted list changes
  useEffect(() => {
    holdUnacceptedDeadlines();
  }, [paused, acceptedVersion]);

  // keep the saved timers fresh, and write them again the moment the page is hidden or closed
  useEffect(() => {
    const save = () => {
      holdUnacceptedDeadlines();
      saveTimers(useGame.getState());
    };
    const onHide = () => { if (document.visibilityState === "hidden") save(); };
    const iv = setInterval(save, 5000);
    window.addEventListener("pagehide", save);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(iv);
      window.removeEventListener("pagehide", save);
      document.removeEventListener("visibilitychange", onHide);
      save();
    };
  }, []);

  const openTicket = (t: Ticket) => {
    select(t.id);
    setView("lab");
  };

  const goToWorldMap = () => {
    setView("map");
    setMapMode("map");
    setHomeSeq((n) => n + 1);
  };

  const openCount = tickets.length - Object.keys(resolved).length;
  const health = snapshot(resolved);
  const healthTone = health.open.P1 > 0 ? "bad" : health.open.P2 > 0 ? "warn" : "good";

  return (
    <main className="netops-shell">
      <Topbar onGoHome={goToWorldMap} />

      {paused && (
        <div className="paused-banner" role="status">
          <Pause aria-hidden="true" />
          <strong>Simulation paused</strong>
          <span>Ticket SLA timers are frozen until you resume.</span>
          <button onClick={togglePause}><Play size={13} /> Resume</button>
        </div>
      )}

      <div className={`workspace-shell ${leftOpen ? "has-left" : "no-left"} ${rightOpen ? "has-right" : "no-right"}`}>
        {/* Left collapsible panel: Ticket Queue */}
        <div className={`side-dock side-left ${leftOpen ? "open" : "closed"}`}>
          {leftOpen && <TicketQueue onCollapse={toggleLeft} />}
        </div>

        {/* Hero Center Stage: World Map / Network Lab */}
        <section className="hero-stage" aria-label="Operations workspace">
          {!leftOpen && (
            <button
              className="dock-handle dock-handle-left"
              onClick={toggleLeft}
              aria-label={`Open ticket queue (${openCount} open incidents)`}
              aria-expanded={false}
            >
              <PanelLeftOpen size={16} aria-hidden="true" />
              <span>Queue</span>
              <span className="handle-badge">{openCount}</span>
            </button>
          )}

          {!rightOpen && (
            <button
              className="dock-handle dock-handle-right"
              onClick={() => setRightOpen(true)}
              aria-label={`Open ticket details for ${ticket.id}`}
              aria-expanded={false}
            >
              <span className={`handle-prio prio-${ticket.priority.toLowerCase()}`}>{ticket.priority}</span>
              <span>{ticket.id}</span>
              <PanelRightOpen size={16} aria-hidden="true" />
            </button>
          )}

          <div className="stage-viewport">
            <div className="stage-pane" style={{ display: view === "map" ? "flex" : "none" }}>
              <WorldMap ticket={ticket} onOpenTicket={openTicket} store={store} scenario={scenario} results={results} resetSignal={homeSeq} />
            </div>
            {/* the lab stays mounted while its ticket is selected, so progress survives a trip to the map */}
            <div className="stage-pane" style={{ display: view === "lab" ? "flex" : "none" }}>
              <NetworkLab
                key={ticket.id}
                ticket={ticket}
                scenario={scenario}
                store={store}
                passed={results.filter(Boolean).length}
                total={results.length}
                onBack={() => setView("map")}
              />
            </div>
          </div>

          {/* Collapsible global health strip pinned cleanly at the bottom of the hero */}
          <div className={`health-dock ${healthOpen ? "open" : "collapsed"}`}>
            <button
              className="health-dock-bar"
              onClick={toggleHealth}
              aria-expanded={healthOpen}
              aria-controls="global-health-drawer"
            >
              <span className={`health-dot ${healthTone}`} aria-hidden="true" />
              <Activity size={14} className="health-ico" aria-hidden="true" />
              <span className="health-bar-metric">
                <strong>{health.availability.toFixed(2)}%</strong> availability
              </span>
              <span className="health-sep" aria-hidden="true">·</span>
              <span className="health-bar-metric">
                <strong>{health.sitesConnected}/{health.sitesTotal}</strong> sites online
              </span>
              <span className="health-sep" aria-hidden="true">·</span>
              <span className="health-bar-metric">
                <strong>{health.latencyMs} ms</strong> avg latency
              </span>
              <span className="health-toggle-label">
                {healthOpen ? "Hide trend" : "Network health"}
                {healthOpen ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
              </span>
            </button>
            {healthOpen && (
              <div id="global-health-drawer" className="health-dock-body">
                <HealthPanel />
              </div>
            )}
          </div>
        </section>

        {/* Right collapsible panel: Ticket Details */}
        <div className={`side-dock side-right ${rightOpen ? "open" : "closed"}`}>
          {rightOpen && <TicketDetail ticket={ticket} scenario={scenario} results={results} onCollapse={toggleRight} />}
        </div>
      </div>

      <KnowledgeDrawer ticket={ticket} />
      <LogbookDrawer />
      <DebriefModal />
    </main>
  );
}
