"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, Building2, ChevronRight, Globe2, Network } from "lucide-react";
import type { Store } from "@/lib/engine/netsim";
import { tickets, type Ticket } from "@/lib/data/tickets";
import { allCities, placeOf, world, type City, type Dept } from "@/lib/data/world";
import { GEO_H, GEO_W, LAND_PATH, project } from "@/lib/data/world-geo";
import type { Scenario } from "@/lib/scenarios/types";
import { fmtSla } from "@/lib/state/format";
import { secondsLeft, useGame } from "@/lib/state/game-store";
import { snapshot } from "@/lib/state/health";
import { HEALTH_COLOR, STATUS_COLOR, linkStatus, summarize, useLabViews, wanKey, worstHealth, type DeptInfo, type Health, type LabView, type LinkStatus, type Summary } from "@/lib/state/net-status";
import { TopologySvg } from "./ui/topology-svg";
import { TopologyView } from "./ui/topology-view";

type Path = { country?: string; city?: string; building?: string; dept?: string };
type Level = "world" | "country" | "city" | "building" | "department";
type VB = [number, number, number, number];

const STATUS_WORD: Record<LinkStatus, string> = { up: "up", down: "down", wait: "waiting" };
const HEALTH_WORD: Record<Health, string> = { ok: "healthy", warn: "incident open", bad: "link down" };
const WORLD_VB: VB = [0, 0, GEO_W, GEO_H];

/* ───────── small hooks ───────── */
function useReducedMotion() {
  const [r, setR] = useState(false);
  useEffect(() => { setR(!!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches); }, []);
  return r;
}
/** eases the SVG viewBox from wherever it is to the target: the map "flies" between levels */
function useViewBox(target: VB, instant: boolean): VB {
  const [vb, setVb] = useState<VB>(target);
  const cur = useRef<VB>(target);
  const key = target.join(",");
  useEffect(() => {
    const from = cur.current, to = target;
    if (instant) { cur.current = to; setVb(to); return; }
    let raf = 0;
    const t0 = performance.now(), D = 650;
    const step = () => {
      const p = Math.min(1, (performance.now() - t0) / D), e = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
      const next = from.map((f, i) => f + (to[i] - f) * e) as VB;
      cur.current = next; setVb(next);
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, instant]);
  return vb;
}

/* ───────── geometry ───────── */
const pos = (c: City): [number, number] => project(c.lat, c.lon);
function zoomTo(c: City, w = 300): VB {
  const [x, y] = pos(c), h = (w * GEO_H) / GEO_W;
  return [Math.max(0, Math.min(GEO_W - w, x - w / 2)), Math.max(0, Math.min(GEO_H - h, y - h / 2)), w, h];
}
/** arcs bulge away from each other so the three links stay readable */
function arc(a: [number, number], b: [number, number], key: string) {
  const dist = Math.hypot(b[0] - a[0], b[1] - a[1]), mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const bulge = (key === "blr|muc" ? 0.2 : -0.2) * dist;
  const c: [number, number] = [mx, my + bulge];
  return { d: `M${a[0]} ${a[1]}Q${c[0]} ${c[1]} ${b[0]} ${b[1]}`, mid: [(a[0] + 2 * c[0] + b[0]) / 4, (a[1] + 2 * c[1] + b[1]) / 4] as [number, number] };
}

/* ───────── roll-ups ───────── */
interface CityInfo { city: City; devices: number; open: number; links: { up: number; down: number; wait: number }; health: Health; depts: Dept[] }
function cityInfos(sum: Summary): Record<string, CityInfo> {
  const out: Record<string, CityInfo> = {};
  for (const { city } of allCities()) {
    const depts = city.buildings.flatMap((b) => b.departments);
    const infos = depts.map((d) => sum.depts[d.id]).filter(Boolean) as DeptInfo[];
    out[city.id] = {
      city, depts,
      devices: infos.reduce((a, d) => a + d.devices, 0),
      open: infos.reduce((a, d) => a + d.open, 0),
      links: { up: infos.reduce((a, d) => a + d.links.up, 0), down: infos.reduce((a, d) => a + d.links.down, 0), wait: infos.reduce((a, d) => a + d.links.wait, 0) },
      health: worstHealth(infos.map((d) => d.health)),
    };
  }
  return out;
}
const PRIO = { P1: 0, P2: 1, P3: 2 } as const;

/* ═════════════════════════════ component ═════════════════════════════ */
interface WorldMapProps {
  ticket: Ticket;
  onOpenTicket: (t: Ticket) => void;
  /** the selected ticket's live lab: the map reads its state, and the Topology view draws it */
  store: Store;
  scenario?: Scenario;
  results: boolean[];
}

export function WorldMap({ ticket, onOpenTicket, store, scenario, results }: WorldMapProps) {
  const { resolved, now, deadlines, mapMode, setMapMode, select } = useGame();
  const [path, setPath] = useState<Path>({});
  const reduce = useReducedMotion();

  const views = useLabViews(store, ticket.id);
  const sum = useMemo(() => summarize(views, resolved), [views, resolved]);
  const cities = useMemo(() => cityInfos(sum), [sum]);
  const health = snapshot(resolved);

  // when a ticket is picked in the queue, move the map to its department (unless the map itself picked it)
  const first = useRef(true), fromMap = useRef(false);
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (fromMap.current) { fromMap.current = false; return; }
    const p = placeOf(ticket.deptId);
    setPath({ country: p.country.id, city: p.city.id, building: p.building.id });
  }, [ticket.id, ticket.deptId]);

  const country = world.find((c) => c.id === path.country);
  const city = country?.cities.find((c) => c.id === path.city);
  const building = city?.buildings.find((b) => b.id === path.building);
  const dept = building?.departments.find((d) => d.id === path.dept);
  const focusCity = city ?? country?.cities[0]; // the city the country view zooms to
  const level: Level = dept ? "department" : building ? "building" : city ? "city" : country ? "country" : "world";

  const crumbs: { label: string; to: Path }[] = [{ label: "World", to: {} }];
  if (country) crumbs.push({ label: country.name, to: { country: country.id } });
  if (city) crumbs.push({ label: city.name, to: { country: country!.id, city: city.id } });
  if (building) crumbs.push({ label: building.name, to: { country: country!.id, city: city!.id, building: building.id } });
  if (dept) crumbs.push({ label: dept.name, to: path });
  const up = () => setPath(crumbs[Math.max(crumbs.length - 2, 0)].to);
  const title = dept?.name ?? building?.name ?? (city ? `${country!.name} / ${city.name}` : country?.name ?? "Operations world");

  /** jump to the department a ticket lives in without opening its lab */
  const showTicket = (id: string) => {
    const t = tickets.find((x) => x.id === id);
    if (!t) return;
    const p = placeOf(t.deptId);
    if (id !== ticket.id) fromMap.current = true; // the selection effect below must not undo the drill-down
    select(id);
    setPath({ country: p.country.id, city: p.city.id, building: p.building.id, dept: p.dept.id });
  };
  /** open a ticket's lab from the map: stay where we are when the player comes back */
  const openFromMap = (t: Ticket) => { if (t.id !== ticket.id) fromMap.current = true; onOpenTicket(t); };
  const countryOf = (c: City) => world.find((x) => x.cities.includes(c))!;
  const goCity = (c: City) => setPath({ country: countryOf(c).id, city: c.id });
  /** from the world a click zooms to the country first; once zoomed, it goes into the city */
  const clickCity = (c: City) => (level === "world" ? setPath({ country: countryOf(c).id }) : goCity(c));

  /* ───── map (world + country levels) ───── */
  const target: VB = level === "country" && focusCity ? zoomTo(focusCity) : WORLD_VB;
  const vb = useViewBox(target, reduce);
  const k = vb[2] / GEO_W;
  const showMap = level === "world" || level === "country";

  const wanPairs = useMemo(() => {
    const cs = allCities().map((x) => x.city), out: { key: string; a: City; b: City }[] = [];
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) out.push({ key: wanKey(cs[i].id, cs[j].id), a: cs[i], b: cs[j] });
    return out;
  }, []);
  const wanStatus = (key: string): LinkStatus | undefined => sum.wan[key]?.status;

  const totals = sum.totals;
  const openAll = tickets.filter((t) => !resolved[t.id]).length;

  const svg = (
    <svg className="nm-svg" viewBox={vb.map((n) => +n.toFixed(2)).join(" ")} preserveAspectRatio="xMidYMid meet" role="img" aria-label="World map of the network">
      <defs>
        <radialGradient id="nm-ocean" cx="50%" cy="45%" r="75%"><stop offset="0" stopColor="#10222c" /><stop offset="1" stopColor="#070d13" /></radialGradient>
        <filter id="nm-glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3" /></filter>
      </defs>
      <rect x={-300} y={-300} width={GEO_W + 600} height={GEO_H + 600} fill="url(#nm-ocean)" />
      {[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((lon) => <line key={lon} className="nm-grat" x1={((lon + 180) / 360) * GEO_W} y1={0} x2={((lon + 180) / 360) * GEO_W} y2={GEO_H} />)}
      {[-30, 0, 30, 60].map((lat) => <line key={lat} className="nm-grat" x1={0} y1={project(lat, 0)[1]} x2={GEO_W} y2={project(lat, 0)[1]} />)}
      <path className="nm-land" d={LAND_PATH} />

      {/* WAN links between the cities: colour = the real state of the cables in the labs that cross sites */}
      {wanPairs.map(({ key, a, b }) => {
        const st = wanStatus(key), known = !!st, shown: LinkStatus = st ?? "up";
        const { d, mid } = arc(pos(a), pos(b), key), color = STATUS_COLOR[shown], info = sum.wan[key];
        const go = info?.tickets[0] ? () => showTicket(info.tickets[0]) : undefined;
        return (
          <g key={key} className={`nm-wan ${shown} ${known ? "" : "idle"}`} role={go ? "button" : undefined} tabIndex={go ? 0 : undefined} onClick={go}
            onKeyDown={go ? (e) => { if (e.key === "Enter" || e.key === " ") go(); } : undefined} style={go ? { cursor: "pointer" } : undefined}>
            <title>{`${a.name} ↔ ${b.name}: ${known ? STATUS_WORD[shown] : "monitored"}${info ? ` · ${info.links} link${info.links === 1 ? "" : "s"} in ${info.tickets.join(", ")}` : ""}`}</title>
            <path className="nm-glow" d={d} stroke={color} filter="url(#nm-glow)" />
            <path className={`nm-wanline ${shown} ${shown === "up" ? "flow" : ""}`} d={d} stroke={color} />
            <path className="nm-hit" d={d} />
            {shown === "up" && !reduce && known && <circle r={2.6 * Math.max(k, 0.35) + 0.8} fill={color}><animateMotion dur={`${3 + (key.length % 3)}s`} repeatCount="indefinite" path={d} /></circle>}
            {shown === "down" && <g transform={`translate(${mid[0]},${mid[1]}) scale(${Math.max(k, 0.3)})`}><circle r={10} fill="#2a1316" stroke={color} strokeWidth={1.6} /><path d="M-4.5-4.5L4.5 4.5M4.5-4.5L-4.5 4.5" stroke={color} strokeWidth={2.2} strokeLinecap="round" /></g>}
          </g>
        );
      })}

      {/* cities */}
      {allCities().map(({ city: c }) => {
        const info = cities[c.id], [x, y] = pos(c), col = HEALTH_COLOR[info.health], focus = level === "country" && c.id === focusCity?.id;
        const go = () => clickCity(c);
        return (
          <g key={c.id} transform={`translate(${x},${y}) scale(${k})`} className={`nm-city ${info.health}`} role="button" tabIndex={0} onClick={go}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") go(); }} aria-label={`${c.name}: ${info.open} open tickets, ${HEALTH_WORD[info.health]}`}>
            <circle r={26} fill={col} opacity={0.14} />
            {info.open > 0 && !reduce && <circle className="nm-pulse" r={11} fill="none" stroke={col} strokeWidth={1.5} />}
            <circle r={11} fill="#0d1a22" stroke={col} strokeWidth={2.4} />
            <circle r={4.2} fill={col} />
            {focus && info.depts.map((d, i) => {
              const ang = (-90 + (360 / info.depts.length) * i) * (Math.PI / 180), dh = sum.depts[d.id]?.health ?? "ok";
              return <g key={d.id}><circle cx={Math.cos(ang) * 34} cy={Math.sin(ang) * 34} r={5.5} fill="#0d1a22" stroke={HEALTH_COLOR[dh]} strokeWidth={2} /><title>{`${d.name}: ${HEALTH_WORD[dh]}`}</title></g>;
            })}
            <g transform="translate(0,30)">
              <rect x={-52} y={0} width={104} height={focus ? 30 : 34} rx={8} className="nm-chip" />
              <text className="nm-cname" y={14} textAnchor="middle">{c.name}</text>
              <text className="nm-csub" y={27} textAnchor="middle">{info.open ? `${info.open} open` : "all clear"} · {info.devices} devices</text>
            </g>
            {info.open > 0 && <g transform="translate(12,-14)"><circle r={8} fill="#ff5d5d" /><text className="nm-badge" textAnchor="middle" y={3.4}>{info.open}</text></g>}
          </g>
        );
      })}
    </svg>
  );

  /* ───── panels (city, building, department) ───── */
  const uplinks = (c: City) => (
    <div className="nm-uplinks" aria-label="WAN uplinks">
      <span className="nm-lbl">WAN uplinks</span>
      {allCities().filter((x) => x.city.id !== c.id).map(({ city: o }) => {
        const st = wanStatus(wanKey(c.id, o.id));
        return <span key={o.id} className={`nm-up ${st ?? "up"}`}><i />{o.name}<small>{st ? STATUS_WORD[st] : "monitored"}</small></span>;
      })}
    </div>
  );

  const primary = (d: DeptInfo | undefined): LabView | undefined =>
    d?.views.slice().sort((a, b) => Number(a.resolved) - Number(b.resolved) || PRIO[a.ticket.priority] - PRIO[b.ticket.priority])[0];

  const panel = (() => {
    if (level === "city" && city) {
      const here = (v: LabView) => !!v.state && Object.keys(v.state.devs).some((id) => placeOf(v.siteOf(id)).city.id === city.id);
      const labs = views.filter(here).sort((a, b) => Number(a.resolved) - Number(b.resolved) || PRIO[a.ticket.priority] - PRIO[b.ticket.priority]);
      const ci = cities[city.id];
      return (
        <div className="nm-panel">
          {uplinks(city)}
          <div className="nm-chips">
            <span><b>{ci.devices}</b> devices</span><span><i className="up" /><b>{ci.links.up}</b> links up</span>
            <span className={ci.links.down ? "bad" : ""}><i className="down" /><b>{ci.links.down}</b> down</span><span><b>{ci.open}</b> open incidents</span><span><b>{labs.length}</b> live labs</span>
          </div>
          <div className="nm-cards">
            {city.buildings.map((b) => {
              const infos = b.departments.map((d) => sum.depts[d.id]).filter(Boolean) as DeptInfo[];
              const h = worstHealth(infos.map((d) => d.health)), open = infos.reduce((a, d) => a + d.open, 0);
              return (
                <button key={b.id} className={`nm-bcard ${h}`} onClick={() => setPath({ ...path, building: b.id })}>
                  <span className="nm-bicon" style={{ borderColor: HEALTH_COLOR[h] }}><Building2 /></span>
                  <b>{b.name}</b><small>{b.kind}</small>
                  <span className="nm-dots">{b.departments.map((d) => <i key={d.id} title={`${d.name}: ${HEALTH_WORD[sum.depts[d.id]?.health ?? "ok"]}`} style={{ background: HEALTH_COLOR[sum.depts[d.id]?.health ?? "ok"] }} />)}</span>
                  <span className="nm-bstat">{b.departments.length} departments · {open ? `${open} open` : "all clear"}</span>
                </button>
              );
            })}
          </div>
          <h3 className="nm-h">Live labs in {city.name}</h3>
          <div className="nm-labs">
            {labs.map((v) => {
              const downs = v.state!.links.filter((l) => linkStatus(v.state!, l) === "down").length;
              const h: Health = downs ? "bad" : v.resolved ? "ok" : "warn", t = v.ticket;
              const multi = v.scenario.sites ? new Set(Object.values(v.scenario.sites).map((id) => placeOf(id).city.id)).size : 1;
              return (
                <button key={t.id} className={`nm-lab ${h} ${v.resolved ? "done" : ""}`} onClick={() => showTicket(t.id)}>
                  <span className="nm-thumb"><TopologySvg state={v.state!} compact focus={(id) => placeOf(v.siteOf(id)).city.id === city.id} /></span>
                  <span className="nm-lhead"><span className={`priority-tag priority-${t.priority.toLowerCase()}`}><i />{t.priority}</span><b>{t.id}</b>{multi > 1 && <em>{multi} sites</em>}</span>
                  <span className="nm-ltitle">{t.subject}</span>
                  <small>{v.scenario.title} · {v.resolved ? "resolved" : `${v.passed}/${v.total} checks`}{downs ? ` · ${downs} link${downs === 1 ? "" : "s"} down` : ""}</small>
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    if (level === "building" && building && city) {
      return (
        <div className="nm-panel">
          {uplinks(city)}
          <div className="nm-rooms">
            {building.departments.map((d) => {
              const info = sum.depts[d.id], v = primary(info), h = info?.health ?? "ok", open = info?.open ?? 0;
              return (
                <button key={d.id} className={`nm-room ${h}`} onClick={() => setPath({ ...path, dept: d.id })}>
                  <span className="nm-rhead"><b>{d.name}</b>{open > 0 && <em>{open}</em>}</span>
                  <span className="nm-thumb">{v?.state ? <TopologySvg state={v.state} compact focus={(id) => v.siteOf(id) === d.id} /> : <Network className="nm-empty" />}</span>
                  <span className="nm-rstat">
                    <i className="up" />{info?.links.up ?? 0}<i className="down" />{info?.links.down ?? 0}<i className="wait" />{info?.links.wait ?? 0}
                    <small>{info?.devices ? `${info.devices} devices` : `${d.devices} devices`}</small>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      );
    }
    if (level === "department" && dept) {
      const info = sum.depts[dept.id];
      const list = (info?.views ?? []).slice().sort((a, b) => Number(a.resolved) - Number(b.resolved) || PRIO[a.ticket.priority] - PRIO[b.ticket.priority]);
      return (
        <div className="nm-panel">
          {city && uplinks(city)}
          {list.length === 0 && <p className="nm-none">No labs touch {dept.name}. Nothing is being investigated here.</p>}
          {list.map((v) => {
            const t = v.ticket, secs = secondsLeft(deadlines[t.id], now, t.slaSec);
            const sites = v.scenario.sites ? [...new Set(Object.values(v.scenario.sites).map((id) => placeOf(id).city.name))] : null;
            const siteName = (id: string) => (v.scenario.sites ? placeOf(v.siteOf(id)).city.name : undefined);
            return (
              <section key={t.id} className={`nm-tpanel ${v.resolved ? "done" : ""}`}>
                <header>
                  <span className={`priority-tag priority-${t.priority.toLowerCase()}`}><i />{t.priority}</span>
                  <b>{t.id} · {t.subject}</b>
                  <small>{v.scenario.title}{sites ? ` · ${sites.length} sites: ${sites.join(", ")}` : ""}</small>
                  <span className="nm-tmeta">
                    {v.state && <em title="checks passing">{v.passed}/{v.total} checks</em>}
                    <em>{v.resolved ? "resolved" : `SLA ${fmtSla(secs)}`}</em>
                    <button className="quiet-button" onClick={() => openFromMap(t)}>Open lab →</button>
                  </span>
                </header>
                <div className="nm-tbody">
                  {v.state ? <TopologySvg state={v.state} focus={(id) => v.siteOf(id) === dept.id} tag={v.scenario.sites ? siteName : undefined} onDevice={() => openFromMap(t)} label={`Topology for ${t.id}`} /> : <p className="nm-none">Loading the network…</p>}
                </div>
              </section>
            );
          })}
        </div>
      );
    }
    return null;
  })();

  const cInfo = focusCity ? cities[focusCity.id] : undefined;

  return (
    <section className="map-panel" aria-label="Network operations world map">
      <div className="map-header">
        <div>
          <p className="eyebrow">GLOBAL NETWORK · <span className="live-label"><i /> LIVE</span></p>
          <h1>{mapMode === "topology" ? "Network topology" : title}</h1>
          <p className="map-subtitle">
            {mapMode === "topology" ? `${ticket.id} · ${placeOf(ticket.deptId).dept.name}. Live state of the affected network.`
              : level === "world" ? "Every cable in every lab, live. Select a region to investigate its network." : "Drill down to the affected team and open the network lab."}
          </p>
        </div>
        <div className="map-view-toggle">
          <button className={`view-button ${mapMode === "map" ? "selected" : ""}`} onClick={() => setMapMode("map")} aria-pressed={mapMode === "map"}><Globe2 /> Map</button>
          <button className={`view-button ${mapMode === "topology" ? "selected" : ""}`} onClick={() => setMapMode("topology")} aria-pressed={mapMode === "topology"}><Network /> Topology</button>
        </div>
      </div>

      {mapMode === "topology" ? (
        <TopologyView store={store} ticketId={ticket.id} scenario={scenario} results={results} />
      ) : (
        <>
          <nav className="breadcrumbs" aria-label="Map breadcrumbs">
            {level !== "world" && <button className="back-button" onClick={up} aria-label="Go back"><ArrowLeft /></button>}
            {crumbs.map((c, i) => (
              <span className="crumb-wrap" key={c.label}>
                <button className={i === crumbs.length - 1 ? "current" : ""} onClick={() => setPath(c.to)}>{c.label}</button>
                {i < crumbs.length - 1 && <ChevronRight />}
              </span>
            ))}
            {level === "world" && <span className="crumb-hint">{allCities().length} sites online <span className="status-dot" /></span>}
          </nav>

          <div className={`nm-stage nm-level-${level}`}>
            {showMap && svg}
            {showMap && (
              <>
                <div className="nm-hud" aria-label="Network totals">
                  <span><i className="up" />{totals.links.up} links up</span>
                  <span className={totals.links.down ? "bad" : ""}><i className="down" />{totals.links.down} down</span>
                  <span><i className="wait" />{totals.links.wait} waiting</span>
                  <span>{totals.devices} devices</span>
                  <span className={openAll ? "warn" : ""}>{openAll} open incidents</span>
                </div>
                <div className="nm-legend"><span><i className="up" />Link up</span><span><i className="down" />Link down</span><span><i className="wait" />Waiting</span><span><b />Open incident</span></div>
                {level === "world" && (
                  <div className="nm-wanlist" aria-label="WAN links">
                    <b>WAN backbone</b>
                    {wanPairs.map(({ key, a, b }) => {
                      const st = wanStatus(key), info = sum.wan[key];
                      return (
                        <button key={key} className={`nm-wrow ${st ?? "up"}`} disabled={!info} onClick={() => info && showTicket(info.tickets[0])}>
                          <i />{a.name} ↔ {b.name}<small>{st ? STATUS_WORD[st] : "monitored"}</small>
                        </button>
                      );
                    })}
                  </div>
                )}
                {level === "country" && cInfo && (
                  <div className="nm-citycard">
                    <b>{cInfo.city.name}</b><small>{HEALTH_WORD[cInfo.health]}</small>
                    <span>{cInfo.devices} devices · {cInfo.links.up} up · {cInfo.links.down} down</span>
                    <button className="primary-action" onClick={() => goCity(cInfo.city)}>Open {cInfo.city.name} <ChevronRight /></button>
                  </div>
                )}
              </>
            )}
            {!showMap && panel}
          </div>
        </>
      )}
      <div className="map-bottom">
        <span><span className="status-dot" /> {mapMode === "topology" ? "Topology · live" : `${health.sitesConnected} of ${health.sitesTotal} sites reporting · ${health.availability.toFixed(2)}% availability`}</span>
        <span>{mapMode === "topology" ? "" : "Network map · live from the labs"}</span>
      </div>
    </section>
  );
}