"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  ChevronRight,
  Clock3,
  ExternalLink,
  Globe2,
  Lock,
  Network,
} from "lucide-react";
import { runAfter, type Store } from "@/lib/engine/netsim";
import { tickets, type Ticket } from "@/lib/data/tickets";
import { allCities, placeOf, world, type Building, type City, type Dept } from "@/lib/data/world";
import type { Scenario } from "@/lib/scenarios/types";
import { fmtSla } from "@/lib/state/format";
import { secondsLeft, useGame } from "@/lib/state/game-store";
import { snapshot } from "@/lib/state/health";
import {
  summarize,
  useLabViews,
  wanKey,
  worstHealth,
  type DeptInfo,
  type LinkStatus,
  type Summary,
} from "@/lib/state/net-status";
import { acceptTicket, useAcceptedMap } from "@/lib/view/accepted-store";
import { WorldCanvas, type CityRollup } from "@/components/world/world-canvas";
import { OfficeCutaway } from "@/components/world/office-cutaway";
import { RoomScene } from "@/components/world/room-scene";
import { TopologyView } from "./ui/topology-view";

type Path = { city?: string; building?: string; dept?: string };
type ZoomLevel = "world" | "office" | "room";

const STATUS_WORD: Record<LinkStatus, string> = { up: "Up", down: "Down", wait: "Waiting" };
const PRIO = { P1: 0, P2: 1, P3: 2 } as const;

function buildCityRollups(sum: Summary): Record<string, CityRollup> {
  const out: Record<string, CityRollup> = {};
  for (const { city } of allCities()) {
    const building = city.buildings[0];
    const depts = city.buildings.flatMap((b) => b.departments);
    const infos = depts.map((d) => sum.depts[d.id]).filter(Boolean) as DeptInfo[];
    out[city.id] = {
      city,
      building,
      devices: infos.reduce((a, d) => a + d.devices, 0),
      open: infos.reduce((a, d) => a + d.open, 0),
      links: {
        up: infos.reduce((a, d) => a + d.links.up, 0),
        down: infos.reduce((a, d) => a + d.links.down, 0),
        wait: infos.reduce((a, d) => a + d.links.wait, 0),
      },
      health: worstHealth(infos.map((d) => d.health)),
    };
  }
  return out;
}

interface WorldMapProps {
  ticket: Ticket;
  onOpenTicket: (t: Ticket) => void;
  /** the selected ticket's live lab: the map reads its state, and the Room/Topology views draw it */
  store: Store;
  scenario?: Scenario;
  results: boolean[];
  /** Incrementing this returns the map to Zoom Level 1 (Global World) */
  resetSignal?: number;
}

export function WorldMap({ ticket, onOpenTicket, store, scenario, results, resetSignal = 0 }: WorldMapProps) {
  const { resolved, now, deadlines, mapMode, setMapMode, select, hints, takeHint } = useGame();
  const accepted = useAcceptedMap();
  const [path, setPath] = useState<Path>({});
  const [roomTicketId, setRoomTicketId] = useState<string | null>(null);
  const [pendingDeviceId, setPendingDeviceId] = useState<string | null>(null);

  const views = useLabViews(store, ticket.id);
  const sum = useMemo(() => summarize(views, resolved), [views, resolved]);
  const cities = useMemo(() => buildCityRollups(sum), [sum]);
  const health = snapshot(resolved);
  const selectedPlace = useMemo(() => placeOf(ticket.deptId), [ticket.deptId]);

  // Return cleanly to Global World when requested from the Topbar
  useEffect(() => {
    if (resetSignal > 0) setPath({});
  }, [resetSignal]);

  // When a ticket is picked from the queue, focus its office (unless the map itself changed selection)
  const first = useRef(true);
  const fromMap = useRef(false);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (fromMap.current) {
      fromMap.current = false;
      return;
    }
    const p = placeOf(ticket.deptId);
    setPath({ city: p.city.id, building: p.building.id });
    setRoomTicketId(ticket.id);
  }, [ticket.id, ticket.deptId]);

  const cityEntry = allCities().find((x) => x.city.id === path.city);
  const country = cityEntry?.country;
  const city = cityEntry?.city;
  const building: Building | undefined = city?.buildings.find((b) => b.id === path.building) ?? city?.buildings[0];
  const dept: Dept | undefined = building?.departments.find((d) => d.id === path.dept);

  // Clean 3-level zoom hierarchy: World -> Office -> Room
  const level: ZoomLevel = dept ? "room" : city && building ? "office" : "world";

  // Sorted incidents for the currently open Room
  const roomViews = useMemo(() => {
    if (!dept) return [];
    const info = sum.depts[dept.id];
    return (info?.views ?? [])
      .slice()
      .sort((a, b) => Number(a.resolved) - Number(b.resolved) || PRIO[a.ticket.priority] - PRIO[b.ticket.priority]);
  }, [dept, sum.depts]);

  // Active lab view shown inside Zoom Level 3
  const activeRoomView = useMemo(() => {
    if (!roomViews.length) return undefined;
    if (roomTicketId) {
      const exact = roomViews.find((v) => v.ticket.id === roomTicketId);
      if (exact) return exact;
    }
    const sel = roomViews.find((v) => v.ticket.id === ticket.id);
    return sel ?? roomViews[0];
  }, [roomViews, roomTicketId, ticket.id]);

  const crumbs: { label: string; to: Path }[] = [{ label: "World", to: {} }];
  if (city && building) crumbs.push({ label: `${city.name} · ${building.name}`, to: { city: city.id, building: building.id } });
  if (dept) crumbs.push({ label: dept.name, to: path });

  const up = () => setPath(crumbs[Math.max(crumbs.length - 2, 0)].to);

  const title =
    mapMode === "topology"
      ? "Network topology"
      : level === "room" && dept
        ? dept.name
        : level === "office" && building && city
          ? `${building.name} · ${city.name}`
          : "Global Operations World";

  const subtitle =
    mapMode === "topology"
      ? `${ticket.id} · ${selectedPlace.dept.name}. Live schematic of the affected network.`
      : level === "world"
        ? "Select an office building to inspect its floors, or click a WAN arc to investigate cross-site links."
        : level === "office"
          ? `${country?.name ?? ""} · Click any department or the server room in the cutaway to inspect its hardware.`
          : "Click any device in the room to open its CLI console directly over the scene.";

  const selectInPlace = (id: string) => {
    if (id !== ticket.id) {
      fromMap.current = true;
      select(id);
    }
    setRoomTicketId(id);
  };

  const showTicket = (id: string) => {
    const t = tickets.find((x) => x.id === id);
    if (!t) return;
    const p = placeOf(t.deptId);
    if (id !== ticket.id) fromMap.current = true;
    select(id);
    setRoomTicketId(id);
    setPath({ city: p.city.id, building: p.building.id, dept: p.dept.id });
  };

  const openFromMap = (t: Ticket) => {
    if (t.id !== ticket.id) fromMap.current = true;
    onOpenTicket(t);
  };

  const openOffice = (c: City, b: Building) => setPath({ city: c.id, building: b.id });

  const wanStatus = (key: string): LinkStatus | undefined => sum.wan[key]?.status;
  const openAll = tickets.filter((t) => !resolved[t.id]).length;

  return (
    <section className="map-panel" aria-label="Network operations world map">
      <div className="map-header">
        <div>
          <p className="eyebrow">
            {level === "world" ? "Zoom 1 · World Map" : level === "office" ? "Zoom 2 · Office Cutaway" : "Zoom 3 · Room"} ·{" "}
            <span className="live-label">
              <i /> LIVE
            </span>
          </p>
          <h1>{title}</h1>
          <p className="map-subtitle">{subtitle}</p>
        </div>

        <div className="map-view-toggle">
          <button
            type="button"
            className={`view-button ${mapMode === "map" ? "selected" : ""}`}
            onClick={() => setMapMode("map")}
            aria-pressed={mapMode === "map"}
          >
            <Globe2 /> World
          </button>
          <button
            type="button"
            className={`view-button ${mapMode === "topology" ? "selected" : ""}`}
            onClick={() => setMapMode("topology")}
            aria-pressed={mapMode === "topology"}
          >
            <Network /> Schematic
          </button>
        </div>
      </div>

      {mapMode === "topology" ? (
        <TopologyView store={store} ticketId={ticket.id} scenario={scenario} results={results} />
      ) : (
        <>
          <nav className="breadcrumbs" aria-label="Location breadcrumbs">
            {level !== "world" && (
              <button type="button" className="back-button" onClick={up} aria-label="Zoom out one level" title="Back">
                <ArrowLeft />
              </button>
            )}
            {crumbs.map((c, i) => (
              <span className="crumb-wrap" key={c.label}>
                <button
                  type="button"
                  className={i === crumbs.length - 1 ? "current" : ""}
                  onClick={() => setPath(c.to)}
                >
                  {c.label}
                </button>
                {i < crumbs.length - 1 && <ChevronRight aria-hidden="true" />}
              </span>
            ))}
            <span className="crumb-hint">
              {level === "world" ? (
                <>
                  {allCities().length} global offices <span className="status-dot" />
                </>
              ) : (
                <button type="button" className="crumb-world-btn" onClick={() => setPath({})}>
                  <Globe2 size={12} aria-hidden="true" /> Global view
                </button>
              )}
            </span>
          </nav>

          <div className={`nm-stage nm-level-${level}`}>
            {/* Zoom Level 1: Living World Map */}
            {level === "world" && (
              <WorldCanvas
                cities={cities}
                summary={sum}
                openAll={openAll}
                selectedCityId={selectedPlace.city.id}
                onSelectOffice={openOffice}
                onSelectWanTicket={showTicket}
              />
            )}

            {/* Zoom Level 2: Isometric Office Building Cutaway */}
            {level === "office" && city && building && cities[city.id] && (
              <OfficeCutaway
                country={country}
                city={city}
                building={building}
                cityInfo={cities[city.id]}
                summary={sum}
                selectedDeptId={selectedPlace.dept.id}
                onSelectDept={(deptId) => {
                  setRoomTicketId(null);
                  setPath({ city: city.id, building: building.id, dept: deptId });
                }}
                onSelectWanTicket={showTicket}
              />
            )}

            {/* Zoom Level 3: Illustrated Room View + Floating CLI Window */}
            {level === "room" && dept && city && (
              <div className="lw-room-level">
                {/* Room Incident Switcher Strip */}
                <div className="lw-room-tabs-bar">
                  <div className="lw-room-tabs" role="tablist" aria-label={`Incidents in ${dept.name}`}>
                    {roomViews.map((v) => {
                      const t = v.ticket;
                      const isActive = activeRoomView?.ticket.id === t.id;
                      const isAcc = v.resolved || !!accepted[t.id];
                      const secs = isAcc ? secondsLeft(deadlines[t.id], now, t.slaSec) : t.slaSec;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          role="tab"
                          aria-selected={isActive}
                          className={`lw-room-tab ${isActive ? "active" : ""} ${v.resolved ? "is-done" : ""}`}
                          onClick={() => selectInPlace(t.id)}
                        >
                          <span className={`priority-tag priority-${t.priority.toLowerCase()}`}>{t.priority}</span>
                          <strong>{t.id}</strong>
                          <span className="lw-rtab-subj">{t.subject}</span>
                          <span className="lw-rtab-sla">
                            {v.resolved ? (
                              <>
                                <CheckCircle2 size={11} aria-hidden="true" /> Done
                              </>
                            ) : !isAcc ? (
                              <>
                                <Lock size={11} aria-hidden="true" /> {fmtSla(t.slaSec)}
                              </>
                            ) : (
                              <>
                                <Clock3 size={11} aria-hidden="true" /> {fmtSla(secs)}
                              </>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {activeRoomView && (
                    <button
                      type="button"
                      className="quiet-button lw-expand-lab-btn"
                      onClick={() => openFromMap(activeRoomView.ticket)}
                      title="Open dedicated full-screen lab view"
                    >
                      <ExternalLink size={13} aria-hidden="true" /> Full lab
                    </button>
                  )}
                </div>

                {!activeRoomView ? (
                  <div className="lw-room-empty-card">
                    <CheckCircle2 size={28} className="ico-up" aria-hidden="true" />
                    <strong>{dept.name} is all clear</strong>
                    <p>No active incident labs touch this room right now. All {dept.devices} devices are healthy.</p>
                    <div className="nm-uplinks" style={{ justifyContent: "center" }}>
                      {allCities()
                        .filter((x) => x.city.id !== city.id)
                        .map(({ city: o }) => {
                          const st = wanStatus(wanKey(city.id, o.id));
                          return (
                            <span key={o.id} className={`nm-up ${st ?? "up"}`}>
                              <i />
                              {o.name}
                              <small>{st ? STATUS_WORD[st] : "Monitored"}</small>
                            </span>
                          );
                        })}
                    </div>
                  </div>
                ) : (
                  <div className="lw-room-scene-host">
                    <RoomScene
                      state={activeRoomView.state}
                      store={activeRoomView.ticket.id === ticket.id ? store : null}
                      scenario={activeRoomView.scenario}
                      deptId={dept.id}
                      focus={
                        activeRoomView.scenario.sites
                          ? (id) => activeRoomView.siteOf(id) === dept.id
                          : undefined
                      }
                      siteTag={
                        activeRoomView.scenario.sites
                          ? (id) => placeOf(activeRoomView.siteOf(id)).city.name
                          : undefined
                      }
                      onActivateForDevice={(devId) => {
                        setPendingDeviceId(devId);
                        selectInPlace(activeRoomView.ticket.id);
                      }}
                      pendingDeviceId={activeRoomView.ticket.id === ticket.id ? pendingDeviceId : null}
                      onClearPendingDevice={() => setPendingDeviceId(null)}
                      hintsRevealed={hints[activeRoomView.ticket.id] ?? 0}
                      onTakeHint={() => {
                        selectInPlace(activeRoomView.ticket.id);
                        takeHint(activeRoomView.ticket.id);
                      }}
                      onResetLab={
                        activeRoomView.ticket.id === ticket.id
                          ? () => {
                              store.reset();
                              runAfter(store);
                            }
                          : undefined
                      }
                      passed={activeRoomView.passed}
                      total={activeRoomView.total}
                      isAccepted={activeRoomView.resolved || !!accepted[activeRoomView.ticket.id]}
                      onAcceptTicket={() => {
                        selectInPlace(activeRoomView.ticket.id);
                        acceptTicket(activeRoomView.ticket.id);
                      }}
                      ticketId={activeRoomView.ticket.id}
                      slaBudgetLabel={fmtSla(activeRoomView.ticket.slaSec)}
                    />
                  </div>
                )}
              </div>
            )}
          </div>
        </>
      )}

      <div className="map-bottom">
        <span>
          <span className="status-dot" />{" "}
          {mapMode === "topology"
            ? "Schematic · live from simulator"
            : `${health.sitesConnected} of ${health.sitesTotal} sites reporting · ${health.availability.toFixed(2)}% availability`}
        </span>
        <span>
          {mapMode === "topology"
            ? `${world.length} regions monitored`
            : level === "world"
              ? "Drag to pan · Scroll to zoom · Click a building to enter"
              : level === "office"
                ? "Click any room or floor button to inspect its network"
                : "Click any device in the room to open its floating CLI window"}
        </span>
      </div>
    </section>
  );
}
