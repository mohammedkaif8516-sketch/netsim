"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertOctagon,
  CheckCircle2,
  Clock3,
  LocateFixed,
  Minus,
  Network,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { AttributionControl, Map as MapLibreMap } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { allCities, type Building, type City } from "@/lib/data/world";
import { GEO_H, GEO_W, LAND_PATH, project as geoProject } from "@/lib/data/world-geo";
import { wanKey, type Health, type LinkStatus, type Summary } from "@/lib/state/net-status";
import {
  MAP_ATTRIBUTION_TEXT,
  WORLD_BOUNDS,
  computeWanArc,
  getLivingWorldStyle,
  supportsWebGL,
} from "@/lib/view/map-style";
import { OfficeMarker } from "./office-marker";

export interface CityRollup {
  city: City;
  building: Building;
  devices: number;
  open: number;
  links: { up: number; down: number; wait: number };
  health: Health;
}

interface WorldCanvasProps {
  cities: Record<string, CityRollup>;
  summary: Summary;
  openAll: number;
  selectedCityId?: string;
  onSelectOffice: (city: City, building: Building) => void;
  onSelectWanTicket: (ticketId: string) => void;
}

const STATUS_WORD: Record<LinkStatus, string> = { up: "Up", down: "Down", wait: "Waiting" };
const WAN_COLORS: Record<LinkStatus, string> = {
  up: "#0f9f82",
  down: "#dc2626",
  wait: "#d97706",
};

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

function StatusIcon({ st }: { st: LinkStatus }) {
  if (st === "down") return <AlertOctagon size={12} aria-hidden="true" />;
  if (st === "wait") return <Clock3 size={12} aria-hidden="true" />;
  return <CheckCircle2 size={12} aria-hidden="true" />;
}

export function WorldCanvas({
  cities,
  summary,
  openAll,
  selectedCityId,
  onSelectOffice,
  onSelectWanTicket,
}: WorldCanvasProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapElRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MapLibreMap | null>(null);
  const mapLoadedRef = useRef(false);
  const flyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reducedMotion = useReducedMotion();

  const [mode, setMode] = useState<"loading" | "maplibre" | "fallback">("loading");
  const [points, setPoints] = useState<Record<string, [number, number]>>({});
  const [size, setSize] = useState<{ w: number; h: number }>({ w: 960, h: 520 });
  const [flyingTo, setFlyingTo] = useState<string | null>(null);
  const [wanDrawerOpen, setWanDrawerOpen] = useState(false);

  const cityList = useMemo(() => allCities().map((x) => x.city), []);
  const wanPairs = useMemo(() => {
    const out: { key: string; a: City; b: City }[] = [];
    for (let i = 0; i < cityList.length; i++) {
      for (let j = i + 1; j < cityList.length; j++) {
        out.push({ key: wanKey(cityList[i].id, cityList[j].id), a: cityList[i], b: cityList[j] });
      }
    }
    return out;
  }, [cityList]);

  /** Projects city lat/lon to container pixel coords (works for both MapLibre and SVG fallback) */
  const syncProjections = useCallback(() => {
    const host = containerRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    setSize({ w: rect.width, h: rect.height });

    const map = mapRef.current;
    if (map && mapLoadedRef.current) {
      const next: Record<string, [number, number]> = {};
      for (const c of cityList) {
        const p = map.project([c.lon, c.lat]);
        next[c.id] = [p.x, p.y];
      }
      setPoints(next);
    } else {
      // Fallback projection matching preserveAspectRatio="xMidYMid meet" on GEO_W x GEO_H
      const scale = Math.min(rect.width / GEO_W, rect.height / GEO_H);
      const ox = (rect.width - GEO_W * scale) / 2;
      const oy = (rect.height - GEO_H * scale) / 2;
      const next: Record<string, [number, number]> = {};
      for (const c of cityList) {
        const [gx, gy] = geoProject(c.lat, c.lon);
        next[c.id] = [ox + gx * scale, oy + gy * scale];
      }
      setPoints(next);
    }
  }, [cityList]);

  const fitWorld = useCallback(
    (animate = true) => {
      const map = mapRef.current;
      if (!map) return;
      const width = containerRef.current?.clientWidth ?? 900;
      const compact = width <= 780;
      map.fitBounds(WORLD_BOUNDS, {
        padding: compact
          ? { top: 64, bottom: 64, left: 28, right: 28 }
          : { top: 82, bottom: 72, left: 82, right: 250 },
        duration: animate && !reducedMotion ? 600 : 0,
        maxZoom: compact ? 2.4 : 3.2,
      });
    },
    [reducedMotion],
  );

  // Initialize MapLibre GL JS with restyled OpenFreeMap vector tiles
  useEffect(() => {
    let cancelled = false;

    async function boot() {
      if (!mapElRef.current || !supportsWebGL()) {
        if (!cancelled) {
          setMode("fallback");
          syncProjections();
        }
        return;
      }

      try {
        const style = await getLivingWorldStyle();
        if (cancelled || !mapElRef.current) return;

        const map = new MapLibreMap({
          container: mapElRef.current,
          style,
          center: [8, 28],
          zoom: 1.5,
          minZoom: 1.1,
          maxZoom: 9.5,
          renderWorldCopies: false,
          attributionControl: false,
          dragRotate: false,
          pitchWithRotate: false,
        });

        map.addControl(
          new AttributionControl({
            compact: true,
            customAttribution: "OpenFreeMap",
          }),
          "bottom-right",
        );

        mapRef.current = map;

        let raf = 0;
        const onMove = () => {
          if (raf) return;
          raf = requestAnimationFrame(() => {
            raf = 0;
            syncProjections();
          });
        };

        map.on("move", onMove);
        map.on("zoom", onMove);
        map.on("resize", onMove);
        map.on("load", () => {
          if (cancelled) return;
          mapLoadedRef.current = true;
          setMode("maplibre");
          fitWorld(false);
          syncProjections();
        });
        map.on("error", () => {
          // If tiles fail before first render, degrade cleanly to the bright SVG world
          if (!cancelled && !map.loaded()) {
            mapLoadedRef.current = false;
            map.remove();
            mapRef.current = null;
            setMode("fallback");
            syncProjections();
          }
        });
      } catch {
        if (!cancelled) {
          setMode("fallback");
          syncProjections();
        }
      }
    }

    void boot();

    return () => {
      cancelled = true;
      if (flyTimerRef.current) clearTimeout(flyTimerRef.current);
      mapLoadedRef.current = false;
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, [fitWorld, syncProjections]);

  // Keep MapLibre and projected overlays synchronized when side panels collapse/expand
  // or when returning from Full Lab view (display: none -> flex)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    let wasHidden = el.clientWidth === 0 || el.clientHeight === 0;
    let rafId = 0;

    if (!wasHidden) syncProjections();

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect ?? el.getBoundingClientRect();
      if (!rect.width || !rect.height) {
        wasHidden = true;
        return;
      }
      const justReappeared = wasHidden;
      wasHidden = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        rafId = 0;
        const map = mapRef.current;
        if (map) {
          map.resize();
          if (justReappeared) {
            map.triggerRepaint();
          }
        }
        syncProjections();
      });
    });
    ro.observe(el);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [syncProjections, mode]);

  const handleOfficeClick = (city: City, building: Building) => {
    if (flyingTo) return;
    const map = mapRef.current;
    if (!map || reducedMotion || mode !== "maplibre") {
      onSelectOffice(city, building);
      return;
    }
    setFlyingTo(building.name);
    map.flyTo({
      center: [city.lon, city.lat],
      zoom: 6.1,
      pitch: 36,
      duration: 650,
      essential: false,
    });
    flyTimerRef.current = setTimeout(() => {
      setFlyingTo(null);
      onSelectOffice(city, building);
    }, 520);
  };

  const wanStatus = (key: string): LinkStatus | undefined => summary.wan[key]?.status;
  const totals = summary.totals;

  return (
    <div className={`lw-world-wrap ${flyingTo ? "is-flying" : ""}`} ref={containerRef}>
      {/* Live MapLibre GL JS container */}
      <div
        ref={mapElRef}
        className="lw-map-canvas"
        style={{ opacity: mode === "maplibre" ? 1 : 0 }}
        aria-hidden={mode !== "maplibre"}
      />

      {/* Bright Living-World SVG fallback (shown while loading or if WebGL/tiles are offline) */}
      {mode !== "maplibre" && (
        <svg
          className="lw-fallback-svg"
          viewBox={`0 0 ${GEO_W} ${GEO_H}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label="Global map of office locations"
        >
          <defs>
            <linearGradient id="lw-sea" x1="0%" y1="0%" x2="0%" y2="100%">
              <stop offset="0%" stopColor="#7cc9f2" />
              <stop offset="55%" stopColor="#5fb5e6" />
              <stop offset="100%" stopColor="#4da3d8" />
            </linearGradient>
            <linearGradient id="lw-land-grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#9cd68d" />
              <stop offset="100%" stopColor="#72be6d" />
            </linearGradient>
          </defs>
          <rect x={-300} y={-300} width={GEO_W + 600} height={GEO_H + 600} fill="url(#lw-sea)" />
          {[-120, -60, 0, 60, 120].map((lon) => (
            <line
              key={lon}
              x1={((lon + 180) / 360) * GEO_W}
              y1={0}
              x2={((lon + 180) / 360) * GEO_W}
              y2={GEO_H}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={0.7}
            />
          ))}
          {[-30, 0, 30, 60].map((lat) => (
            <line
              key={lat}
              x1={0}
              y1={geoProject(lat, 0)[1]}
              x2={GEO_W}
              y2={geoProject(lat, 0)[1]}
              stroke="rgba(255,255,255,0.22)"
              strokeWidth={0.7}
            />
          ))}
          <path d={LAND_PATH} fill="url(#lw-land-grad)" stroke="#4c9752" strokeWidth={0.9} strokeLinejoin="round" />
        </svg>
      )}

      {/* Projected Screen-Space WAN Arcs Overlay */}
      <svg
        className="lw-wan-overlay"
        width={size.w}
        height={size.h}
        viewBox={`0 0 ${size.w} ${size.h}`}
        aria-label="Global WAN backbone links"
      >
        {wanPairs.map(({ key, a, b }) => {
          const pa = points[a.id];
          const pb = points[b.id];
          if (!pa || !pb) return null;

          const st = wanStatus(key);
          const known = !!st;
          const shown: LinkStatus = st ?? "up";
          const color = WAN_COLORS[shown];
          const info = summary.wan[key];
          const { d, mid } = computeWanArc(pa, pb, key);
          const ticketId = info?.tickets[0];
          const clickable = !!ticketId;

          return (
            <g
              key={key}
              className={`lw-wan-arc st-${shown} ${known ? "" : "is-idle"}`}
              role={clickable ? "button" : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={`${a.name} to ${b.name} WAN link: ${known ? STATUS_WORD[shown] : "Monitored"}`}
              onClick={clickable ? () => onSelectWanTicket(ticketId) : undefined}
              onKeyDown={
                clickable
                  ? (e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onSelectWanTicket(ticketId);
                      }
                    }
                  : undefined
              }
            >
              <title>
                {`${a.name} ↔ ${b.name}: ${known ? STATUS_WORD[shown] : "Monitored"}${
                  info ? ` · ${info.links} link${info.links === 1 ? "" : "s"} (${info.tickets.join(", ")})` : ""
                }`}
              </title>
              {/* Soft white halo so lines stay super legible over both green land and blue ocean */}
              <path d={d} className="lw-wan-halo" />
              <path d={d} className={`lw-wan-line st-${shown}`} stroke={color} />
              <path d={d} className="lw-wan-hit" />

              {/* Animated packet dot on live healthy WAN arcs */}
              {shown === "up" && known && !reducedMotion && (
                <circle r={4} fill="#ffffff" stroke={color} strokeWidth={2.2}>
                  <animateMotion dur="3.4s" repeatCount="indefinite" path={d} />
                </circle>
              )}

              {/* Broken-link emblem at midpoint (non-colour indicator) */}
              {shown === "down" && (
                <g transform={`translate(${mid[0]}, ${mid[1]})`} className="lw-wan-break">
                  <circle r={12} fill="#ffffff" stroke={color} strokeWidth={2.2} />
                  <path d="M-4.5 -4.5 L4.5 4.5 M4.5 -4.5 L-4.5 4.5" stroke={color} strokeWidth={2.4} strokeLinecap="round" />
                </g>
              )}
            </g>
          );
        })}
      </svg>

      {/* Projected Illustrated Office Buildings */}
      <div className="lw-pins-layer">
        {cityList.map((c) => {
          const pt = points[c.id];
          const info = cities[c.id];
          if (!pt || !info) return null;
          return (
            <OfficeMarker
              key={c.id}
              city={c}
              building={info.building}
              health={info.health}
              openCount={info.open}
              devices={info.devices}
              x={pt[0]}
              y={pt[1]}
              isSelectedCity={selectedCityId === c.id}
              onSelect={() => handleOfficeClick(c, info.building)}
            />
          );
        })}
      </div>

      {/* Top-Left Live Totals HUD */}
      <div className="lw-world-hud" aria-label="Global network summary">
        <span className="lw-hud-pill good">
          <CheckCircle2 size={13} aria-hidden="true" />
          <strong>{totals.links.up}</strong> links up
        </span>
        <span className={`lw-hud-pill ${totals.links.down ? "bad" : ""}`}>
          <AlertOctagon size={13} aria-hidden="true" />
          <strong>{totals.links.down}</strong> down
        </span>
        {totals.links.wait > 0 && (
          <span className="lw-hud-pill warn">
            <Clock3 size={13} aria-hidden="true" />
            <strong>{totals.links.wait}</strong> waiting
          </span>
        )}
        <span className="lw-hud-pill">
          <strong>{totals.devices}</strong> devices · <strong>{openAll}</strong> open
        </span>
      </div>

      {/* Mobile WAN toggle button (shown <= 780px when card is collapsed) */}
      <button
        type="button"
        className={`lw-wan-mobile-btn ${wanDrawerOpen ? "open" : ""}`}
        onClick={() => setWanDrawerOpen((o) => !o)}
        aria-expanded={wanDrawerOpen}
        aria-label="Toggle WAN backbone links"
      >
        <Network size={14} aria-hidden="true" />
        <span>WAN</span>
        {Object.values(summary.wan).some((w) => w.status === "down") && <i className="lw-wan-alert-dot" aria-hidden="true" />}
      </button>

      {/* Top-Right WAN Backbone Quick Card (always shown desktop; toggled on mobile) */}
      <aside className={`lw-wan-card ${wanDrawerOpen ? "mobile-open" : ""}`} aria-label="WAN backbone links">
        <div className="lw-wan-card-head">
          <span>WAN Backbone</span>
          <small>Tap link to inspect</small>
          <button
            type="button"
            className="lw-wan-close-mobile"
            onClick={() => setWanDrawerOpen(false)}
            aria-label="Close WAN links"
          >
            <X size={14} />
          </button>
        </div>
        {wanPairs.map(({ key, a, b }) => {
          const st = wanStatus(key);
          const shown: LinkStatus = st ?? "up";
          const info = summary.wan[key];
          return (
            <button
              key={key}
              type="button"
              className={`lw-wan-row st-${shown}`}
              disabled={!info}
              onClick={() => { if (info) { setWanDrawerOpen(false); onSelectWanTicket(info.tickets[0]); } }}
            >
              <span className={`lw-wan-ico st-${shown}`}>
                <StatusIcon st={shown} />
              </span>
              <span className="lw-wan-route">{a.name} ↔ {b.name}</span>
              <span className={`lw-wan-tag st-${shown}`}>{st ? STATUS_WORD[st] : "Monitored"}</span>
            </button>
          );
        })}
      </aside>

      {/* Bottom-Left Map Legend (colour + icon/pattern) */}
      <div className="lw-world-legend" aria-label="Map legend">
        <span><CheckCircle2 size={12} className="ico-up" aria-hidden="true" /> Link up</span>
        <span><AlertOctagon size={12} className="ico-down" aria-hidden="true" /> Link down</span>
        <span><Clock3 size={12} className="ico-wait" aria-hidden="true" /> Waiting</span>
        {mode === "fallback" && <span className="lw-fallback-pill">Offline atlas mode</span>}
      </div>

      {/* Bottom-Right Map Controls (Zoom + Reset + Fallback Attribution) */}
      <div className="lw-map-controls">
        {mode === "maplibre" && (
          <div className="lw-zoom-stack" role="group" aria-label="Map zoom controls">
            <button type="button" onClick={() => mapRef.current?.zoomIn({ duration: 220 })} aria-label="Zoom in" title="Zoom in">
              <Plus size={15} />
            </button>
            <button type="button" onClick={() => mapRef.current?.zoomOut({ duration: 220 })} aria-label="Zoom out" title="Zoom out">
              <Minus size={15} />
            </button>
            <button type="button" onClick={() => fitWorld(true)} aria-label="Fit all offices" title="Fit all offices">
              <LocateFixed size={15} />
            </button>
          </div>
        )}
        {mode !== "maplibre" && <div className="lw-fallback-attr">{MAP_ATTRIBUTION_TEXT}</div>}
      </div>

      {/* Smooth fly-in veil when diving into an office */}
      {flyingTo && (
        <div className="lw-fly-veil" role="status" aria-live="polite">
          <Sparkles size={16} aria-hidden="true" />
          <span>Entering {flyingTo}…</span>
        </div>
      )}
    </div>
  );
}
