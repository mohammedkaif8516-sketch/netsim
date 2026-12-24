"use client";

import { useMemo, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Layers,
  Server,
  Wifi,
} from "lucide-react";
import { allCities, type Building, type City, type Country, type Dept } from "@/lib/data/world";
import { wanKey, type DeptInfo, type Health, type LinkStatus, type Summary } from "@/lib/state/net-status";
import {
  getBuildingBlueprint,
  type FloorBlueprint,
  type RoomBlueprint,
} from "@/lib/view/office-layouts";
import type { CityRollup } from "./world-canvas";

interface OfficeCutawayProps {
  country?: Country;
  city: City;
  building: Building;
  cityInfo: CityRollup;
  summary: Summary;
  selectedDeptId?: string;
  onSelectDept: (deptId: string) => void;
  onSelectWanTicket: (ticketId: string) => void;
}

const HEALTH_TEXT: Record<Health, string> = {
  ok: "Healthy",
  warn: "Incident open",
  bad: "Link down",
};

const HEALTH_STROKE: Record<Health, string> = {
  ok: "#16a34a",
  warn: "#d97706",
  bad: "#dc2626",
};

const HEALTH_TINT: Record<Health, string> = {
  ok: "rgba(22, 163, 74, 0.10)",
  warn: "rgba(217, 119, 6, 0.14)",
  bad: "rgba(220, 38, 38, 0.15)",
};

const STATUS_WORD: Record<LinkStatus, string> = { up: "Up", down: "Down", wait: "Waiting" };

function HealthIcon({ h, size = 13 }: { h: Health; size?: number }) {
  if (h === "bad") return <AlertOctagon size={size} aria-hidden="true" />;
  if (h === "warn") return <AlertTriangle size={size} aria-hidden="true" />;
  return <CheckCircle2 size={size} aria-hidden="true" />;
}

/* ═══════════════ ISOMETRIC MATH HELPERS ═══════════════ */
interface IsoCtx {
  cx: number;
  baseY: number;
  W: number;
  H: number;
}

function pt(ctx: IsoCtx, u: number, v: number, z: number): [number, number] {
  return [ctx.cx + (u - v) * ctx.W, ctx.baseY + (u + v) * ctx.H - z];
}

function poly(pts: [number, number][]): string {
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

/** True 3D isometric cuboid for desks, racks, crates, sofas, and hardware props */
function IsoBox({
  ctx,
  u0,
  v0,
  u1,
  v1,
  z0,
  z1,
  top,
  left,
  right,
  stroke = "rgba(15, 36, 55, 0.22)",
  sw = 0.7,
}: {
  ctx: IsoCtx;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  z0: number;
  z1: number;
  top: string;
  left: string;
  right: string;
  stroke?: string;
  sw?: number;
}) {
  const t00 = pt(ctx, u0, v0, z1);
  const t10 = pt(ctx, u1, v0, z1);
  const t11 = pt(ctx, u1, v1, z1);
  const t01 = pt(ctx, u0, v1, z1);
  const b10 = pt(ctx, u1, v0, z0);
  const b11 = pt(ctx, u1, v1, z0);
  const b01 = pt(ctx, u0, v1, z0);

  return (
    <g>
      {/* Left front face (v = v1) */}
      <polygon points={poly([t01, t11, b11, b01])} fill={left} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
      {/* Right front face (u = u1) */}
      <polygon points={poly([t10, t11, b11, b10])} fill={right} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
      {/* Top face */}
      <polygon points={poly([t00, t10, t11, t01])} fill={top} stroke={stroke} strokeWidth={sw} strokeLinejoin="round" />
    </g>
  );
}

/** Miniature architectural props inside each room, projected accurately in isometric space */
function RoomInteriorProps({
  ctx,
  room,
  z,
  health,
}: {
  ctx: IsoCtx;
  room: RoomBlueprint;
  z: number;
  health: Health;
}) {
  const du = room.u1 - room.u0;
  const dv = room.v1 - room.v0;
  const U = (f: number) => room.u0 + du * f;
  const V = (f: number) => room.v0 + dv * f;

  if (room.archetype === "server-room") {
    const ledCol = health === "bad" ? "#ef4444" : health === "warn" ? "#f59e0b" : "#22c55e";
    return (
      <g className="lw-iso-props" aria-hidden="true">
        {/* Raised floor grid lines */}
        {[0.25, 0.5, 0.75].map((f) => {
          const a = pt(ctx, U(f), V(0.06), z);
          const b = pt(ctx, U(f), V(0.94), z);
          const c = pt(ctx, U(0.06), V(f), z);
          const d = pt(ctx, U(0.94), V(f), z);
          return (
            <g key={f} stroke="rgba(15, 76, 117, 0.14)" strokeWidth={0.7}>
              <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} />
              <line x1={c[0]} y1={c[1]} x2={d[0]} y2={d[1]} />
            </g>
          );
        })}
        {/* Three tall server racks */}
        {[0.14, 0.40, 0.66].map((ru, idx) => {
          const [lx, ly] = pt(ctx, U(ru + 0.16), V(0.35), z + 26);
          return (
            <g key={idx}>
              <IsoBox
                ctx={ctx}
                u0={U(ru)}
                v0={V(0.14)}
                u1={U(ru + 0.18)}
                v1={V(0.42)}
                z0={z}
                z1={z + 34}
                top="#33546d"
                left="#1e3547"
                right="#152736"
              />
              {/* Status LEDs on rack front */}
              <circle cx={lx - 2} cy={ly} r={2.2} fill={ledCol} />
              <circle cx={lx - 2} cy={ly + 6} r={1.8} fill="#38bdf8" />
              <circle cx={lx - 2} cy={ly + 12} r={1.8} fill={ledCol} opacity={0.85} />
            </g>
          );
        })}
        {/* Core switch / patch rack at front-left */}
        <IsoBox
          ctx={ctx}
          u0={U(0.16)}
          v0={V(0.62)}
          u1={U(0.42)}
          v1={V(0.84)}
          z0={z}
          z1={z + 18}
          top="#0ea58b"
          left="#0b7a68"
          right="#096052"
        />
      </g>
    );
  }

  if (room.archetype === "warehouse") {
    return (
      <g className="lw-iso-props" aria-hidden="true">
        {/* Safety floor lane */}
        <polygon
          points={poly([
            pt(ctx, U(0.06), V(0.56), z + 0.4),
            pt(ctx, U(0.94), V(0.56), z + 0.4),
            pt(ctx, U(0.94), V(0.68), z + 0.4),
            pt(ctx, U(0.06), V(0.68), z + 0.4),
          ])}
          fill="rgba(245, 158, 11, 0.18)"
          stroke="#d97706"
          strokeWidth={0.8}
          strokeDasharray="4 3"
        />
        {/* Tall warehouse pallet shelving with crates */}
        {[0.1, 0.34, 0.58].map((ru, i) => (
          <g key={i}>
            <IsoBox
              ctx={ctx}
              u0={U(ru)}
              v0={V(0.12)}
              u1={U(ru + 0.16)}
              v1={V(0.42)}
              z0={z}
              z1={z + 24}
              top="#e8c38e"
              left="#cf9f63"
              right="#b38246"
            />
            <IsoBox
              ctx={ctx}
              u0={U(ru + 0.03)}
              v0={V(0.16)}
              u1={U(ru + 0.12)}
              v1={V(0.32)}
              z0={z + 24}
              z1={z + 33}
              top="#f3d5a5"
              left="#d9ac72"
              right="#be8f52"
            />
          </g>
        ))}
        {/* Scanner & WMS dispatch console */}
        <IsoBox
          ctx={ctx}
          u0={U(0.78)}
          v0={V(0.16)}
          u1={U(0.92)}
          v1={V(0.46)}
          z0={z}
          z1={z + 15}
          top="#cbd5e1"
          left="#94a3b8"
          right="#64748b"
        />
        {/* Front pallet bay */}
        <IsoBox
          ctx={ctx}
          u0={U(0.14)}
          v0={V(0.74)}
          u1={U(0.32)}
          v1={V(0.90)}
          z0={z}
          z1={z + 11}
          top="#d6a56c"
          left="#b9854c"
          right="#9e6d39"
        />
      </g>
    );
  }

  if (room.archetype === "guest-wifi") {
    const [ax, ay] = pt(ctx, U(0.5), V(0.24), z + 18);
    return (
      <g className="lw-iso-props" aria-hidden="true">
        {/* Lounge area rug */}
        <polygon
          points={poly([
            pt(ctx, U(0.18), V(0.34), z + 0.5),
            pt(ctx, U(0.82), V(0.34), z + 0.5),
            pt(ctx, U(0.82), V(0.84), z + 0.5),
            pt(ctx, U(0.18), V(0.84), z + 0.5),
          ])}
          fill="#d1f2e9"
          stroke="#6ecab6"
          strokeWidth={0.8}
        />
        {/* Lounge sofa */}
        <IsoBox ctx={ctx} u0={U(0.22)} v0={V(0.38)} u1={U(0.72)} v1={V(0.54)} z0={z} z1={z + 10} top="#38bdf8" left="#0284c7" right="#0369a1" />
        {/* Coffee table */}
        <IsoBox ctx={ctx} u0={U(0.34)} v0={V(0.62)} u1={U(0.62)} v1={V(0.76)} z0={z} z1={z + 6} top="#f8fafc" left="#cbd5e1" right="#94a3b8" />
        {/* Wireless AP beacon */}
        <circle cx={ax} cy={ay} r={5} fill="#0e8876" stroke="#ffffff" strokeWidth={1.6} />
        <circle cx={ax} cy={ay} r={11} fill="none" stroke="#0e8876" strokeWidth={1.2} strokeDasharray="3 3" opacity={0.65} />
      </g>
    );
  }

  if (room.archetype === "lobby") {
    return (
      <g className="lw-iso-props" aria-hidden="true">
        {/* Curved-style reception desk */}
        <IsoBox ctx={ctx} u0={U(0.22)} v0={V(0.32)} u1={U(0.76)} v1={V(0.54)} z0={z} z1={z + 13} top="#ffffff" left="#cbd5e1" right="#94a3b8" />
        {/* Decorative indoor plant */}
        <IsoBox ctx={ctx} u0={U(0.16)} v0={V(0.68)} u1={U(0.32)} v1={V(0.82)} z0={z} z1={z + 7} top="#c08457" left="#9a643d" right="#7c4e2e" />
        {(() => {
          const [px, py] = pt(ctx, U(0.24), V(0.75), z + 14);
          return <circle cx={px} cy={py} r={8} fill="#3ea85c" stroke="#287a3f" strokeWidth={0.8} />;
        })()}
      </g>
    );
  }

  // Standard office desks (Finance / HR / Sales)
  const screenCol = health === "bad" ? "#f87171" : health === "warn" ? "#fbbf24" : "#38bdf8";
  return (
    <g className="lw-iso-props" aria-hidden="true">
      {/* Row of two isometric workstations */}
      {[0.14, 0.54].map((ru, i) => (
        <g key={i}>
          {/* Desk */}
          <IsoBox
            ctx={ctx}
            u0={U(ru)}
            v0={V(0.18)}
            u1={U(ru + 0.30)}
            v1={V(0.44)}
            z0={z}
            z1={z + 11}
            top="#ffffff"
            left="#d5e2ed"
            right="#b5c9db"
          />
          {/* Monitor */}
          <IsoBox
            ctx={ctx}
            u0={U(ru + 0.08)}
            v0={V(0.22)}
            u1={U(ru + 0.22)}
            v1={V(0.29)}
            z0={z + 11}
            z1={z + 20}
            top="#334155"
            left={screenCol}
            right="#1e293b"
          />
        </g>
      ))}
      {/* Second desk or printer / meeting table at front */}
      <IsoBox
        ctx={ctx}
        u0={U(0.18)}
        v0={V(0.62)}
        u1={U(0.56)}
        v1={V(0.82)}
        z0={z}
        z1={z + 10}
        top="#f8fafc"
        left="#cbd5e1"
        right="#a3b5c9"
      />
      {/* Corner office plant */}
      {(() => {
        const [px, py] = pt(ctx, U(0.82), V(0.74), z + 11);
        return (
          <g>
            <IsoBox ctx={ctx} u0={U(0.76)} v0={V(0.68)} u1={U(0.88)} v1={V(0.80)} z0={z} z1={z + 6} top="#d69c6d" left="#b3784a" right="#8f5d36" />
            <circle cx={px} cy={py} r={6.5} fill="#46ae5d" />
          </g>
        );
      })()}
    </g>
  );
}

/** Stylized campus tree around the building base */
function CampusTree({ x, y, style }: { x: number; y: number; style: "oak" | "pine" | "palm" }) {
  if (style === "pine") {
    return (
      <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} aria-hidden="true">
        <ellipse cx="0" cy="4" rx="11" ry="4.5" fill="rgba(15, 36, 55, 0.14)" />
        <rect x="-2" y="-6" width="4" height="10" fill="#7c5334" />
        <polygon points="0,-32 12,-10 -12,-10" fill="#2f855a" />
        <polygon points="0,-24 14,-4 -14,-4" fill="#38a169" />
      </g>
    );
  }
  if (style === "palm") {
    return (
      <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} aria-hidden="true">
        <ellipse cx="0" cy="4" rx="11" ry="4.5" fill="rgba(15, 36, 55, 0.14)" />
        <path d="M0 4 Q 3 -10 1 -22" stroke="#8d6240" strokeWidth="3.2" fill="none" strokeLinecap="round" />
        <ellipse cx="-8" cy="-21" rx="9" ry="3.2" transform="rotate(-22 -8 -21)" fill="#34a853" />
        <ellipse cx="10" cy="-21" rx="9" ry="3.2" transform="rotate(20 10 -21)" fill="#2d9448" />
        <ellipse cx="0" cy="-27" rx="8" ry="3.4" fill="#46bd63" />
      </g>
    );
  }
  return (
    <g transform={`translate(${x.toFixed(1)}, ${y.toFixed(1)})`} aria-hidden="true">
      <ellipse cx="0" cy="4" rx="12" ry="4.8" fill="rgba(15, 36, 55, 0.14)" />
      <rect x="-2.2" y="-8" width="4.4" height="12" fill="#825838" />
      <circle cx="-5" cy="-16" r="9.5" fill="#48a856" />
      <circle cx="6" cy="-15" r="8.5" fill="#389448" />
      <circle cx="0" cy="-22" r="9" fill="#5cc068" />
    </g>
  );
}

/* ═══════════════════════════ MAIN COMPONENT ═══════════════════════════ */
export function OfficeCutaway({
  country,
  city,
  building,
  cityInfo,
  summary,
  selectedDeptId,
  onSelectDept,
  onSelectWanTicket,
}: OfficeCutawayProps) {
  const blueprint = useMemo(
    () => getBuildingBlueprint(building.id, building.departments),
    [building.id, building.departments],
  );

  // null = All floors (exploded isometric stack), number = isolate a single floor close-up
  const [activeFloor, setActiveFloor] = useState<number | null>(null);
  const [hoveredDeptId, setHoveredDeptId] = useState<string | null>(null);

  const deptMap = useMemo(() => {
    const m: Record<string, Dept> = {};
    for (const d of building.departments) m[d.id] = d;
    return m;
  }, [building.departments]);

  const visibleFloors: FloorBlueprint[] = useMemo(() => {
    if (activeFloor === null) return blueprint.floors;
    const hit = blueprint.floors.find((f) => f.level === activeFloor);
    return hit ? [hit] : blueprint.floors;
  }, [blueprint.floors, activeFloor]);

  // Isometric canvas geometry — tuned so floors never occlude each other
  const isSingle = visibleFloors.length === 1;
  const floorCount = visibleFloors.length;
  const W = isSingle ? 280 : floorCount >= 3 ? 226 : 244;
  const H = isSingle ? 124 : floorCount >= 3 ? 92 : 106;
  const floorStep = isSingle ? 0 : floorCount >= 3 ? 200 : 226;
  const wallH = isSingle ? 52 : floorCount >= 3 ? 40 : 46;
  const slabT = 13;

  const vbW = 760;
  const topPad = 68;
  const bottomPad = 56;
  const stackH = (floorCount - 1) * floorStep + wallH + 2 * H + slabT;
  const vbH = Math.max(410, topPad + stackH + bottomPad);
  const baseY = topPad + (floorCount - 1) * floorStep + wallH;
  const ctx: IsoCtx = { cx: vbW / 2 + 12, baseY, W, H };

  // Find hovered or focused department details for the floating preview pill
  const focusDeptId = hoveredDeptId ?? (selectedDeptId && deptMap[selectedDeptId] ? selectedDeptId : null);
  const focusDept = focusDeptId ? deptMap[focusDeptId] : null;
  const focusInfo: DeptInfo | undefined = focusDeptId ? summary.depts[focusDeptId] : undefined;

  // WAN uplinks to other global cities
  const otherCities = useMemo(
    () => allCities().filter((x) => x.city.id !== city.id),
    [city.id],
  );

  // Riser coordinates along back corner (u = 0.02, v = 0.02)
  const riserTopZ = (floorCount - 1) * floorStep + wallH + 14;
  const [riserBotX, riserBotY] = pt(ctx, 0.02, 0.02, 4);
  const [riserTopX, riserTopY] = pt(ctx, 0.02, 0.02, riserTopZ);
  const pal = blueprint.palette;

  return (
    <div className="lw-office-wrap">
      {/* Top Floating Office Header + Floor Switcher + WAN Uplinks */}
      <div className="lw-office-topbar">
        <div className="lw-office-id">
          <span className={`lw-office-emblem health-${cityInfo.health}`}>
            <Building2 size={18} aria-hidden="true" />
          </span>
          <div>
            <div className="lw-office-name-row">
              <strong>{building.name}</strong>
              <span className={`lw-health-pill health-${cityInfo.health}`}>
                <HealthIcon h={cityInfo.health} size={12} />
                {HEALTH_TEXT[cityInfo.health]}
              </span>
            </div>
            <small>
              {city.name}, {country?.name} · {blueprint.tagline}
            </small>
          </div>
        </div>

        {/* Floor Controls */}
        <div className="lw-floor-switcher" role="group" aria-label="Floor view selector">
          <button
            type="button"
            className={activeFloor === null ? "active" : ""}
            onClick={() => setActiveFloor(null)}
            aria-pressed={activeFloor === null}
          >
            <Layers size={13} aria-hidden="true" /> All floors
          </button>
          {blueprint.floors
            .slice()
            .reverse()
            .map((fl) => {
              const flOpen = fl.rooms.reduce((acc, r) => acc + (r.deptId ? summary.depts[r.deptId]?.open ?? 0 : 0), 0);
              return (
                <button
                  key={fl.level}
                  type="button"
                  className={activeFloor === fl.level ? "active" : ""}
                  onClick={() => setActiveFloor(fl.level)}
                  aria-pressed={activeFloor === fl.level}
                >
                  {fl.code}
                  {flOpen > 0 && <span className="lw-floor-dot" title={`${flOpen} open`} />}
                </button>
              );
            })}
        </div>

        {/* Live WAN Uplinks */}
        <div className="lw-office-wan" aria-label="WAN uplinks">
          {otherCities.map(({ city: peer }) => {
            const k = wanKey(city.id, peer.id);
            const info = summary.wan[k];
            const st: LinkStatus = info?.status ?? "up";
            const clickable = !!info?.tickets[0];
            return (
              <button
                key={peer.id}
                type="button"
                className={`lw-wan-chip st-${st}`}
                disabled={!clickable}
                onClick={() => info?.tickets[0] && onSelectWanTicket(info.tickets[0])}
                title={clickable ? `Inspect WAN link to ${peer.name}` : `WAN uplink to ${peer.name}`}
              >
                <span className={`lw-wan-dot st-${st}`} aria-hidden="true" />
                <span>WAN ↔ {peer.name}</span>
                <small>{info ? STATUS_WORD[st] : "Monitored"}</small>
              </button>
            );
          })}
        </div>
      </div>

      {/* Center Isometric Architectural Cutaway Canvas */}
      <div className="lw-iso-stage">
        <svg
          className="lw-iso-svg"
          viewBox={`0 0 ${vbW} ${vbH}`}
          preserveAspectRatio="xMidYMid meet"
          role="img"
          aria-label={`Isometric cutaway of ${building.name} showing ${blueprint.floors.length} floors and ${building.departments.length} departments`}
        >
          <defs>
            <linearGradient id="lw-iso-sky" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#dff1fc" />
              <stop offset="55%" stopColor="#eef7fc" />
              <stop offset="100%" stopColor="#e3f2e7" />
            </linearGradient>
            <filter id="lw-floor-shadow" x="-15%" y="-15%" width="130%" height="140%">
              <feDropShadow dx="0" dy="10" stdDeviation="8" floodColor="#0f2437" floodOpacity="0.11" />
            </filter>
          </defs>

          {/* Soft sky-to-campus backdrop */}
          <rect x="0" y="0" width={vbW} height={vbH} fill="url(#lw-iso-sky)" />

          {/* Campus manicured lawn pad beneath the ground floor */}
          <g className="lw-campus-base" aria-hidden="true">
            <polygon
              points={poly([
                pt(ctx, -0.18, -0.18, -slabT - 6),
                pt(ctx, 1.18, -0.18, -slabT - 6),
                pt(ctx, 1.18, 1.18, -slabT - 6),
                pt(ctx, -0.18, 1.18, -slabT - 6),
              ])}
              fill={pal.lawn}
              stroke={pal.lawnEdge}
              strokeWidth={1.6}
            />
            {/* Front entrance footpath */}
            <polygon
              points={poly([
                pt(ctx, 0.72, 1.0, -slabT - 5),
                pt(ctx, 0.88, 1.0, -slabT - 5),
                pt(ctx, 0.88, 1.18, -slabT - 5),
                pt(ctx, 0.72, 1.18, -slabT - 5),
              ])}
              fill="#e2e8f0"
            />
            {/* Stylized trees framing the campus */}
            {(() => {
              const [t1x, t1y] = pt(ctx, -0.1, 0.88, -slabT - 2);
              const [t2x, t2y] = pt(ctx, 1.08, 0.14, -slabT - 2);
              const [t3x, t3y] = pt(ctx, 1.07, 0.98, -slabT - 2);
              return (
                <>
                  <CampusTree x={t1x} y={t1y} style={blueprint.treeStyle} />
                  <CampusTree x={t2x} y={t2y} style={blueprint.treeStyle} />
                  <CampusTree x={t3x} y={t3y} style={blueprint.treeStyle} />
                </>
              );
            })()}
          </g>

          {/* Vertical Structural Corner Guides & Fiber Riser Conduit */}
          {floorCount > 1 && (
            <g className="lw-building-riser" aria-hidden="true">
              {/* Architectural corner tie-rods */}
              {[
                [0, 1],
                [1, 0],
              ].map(([cu, cv], idx) => {
                const [bx, by] = pt(ctx, cu, cv, 0);
                const [tx, ty] = pt(ctx, cu, cv, (floorCount - 1) * floorStep);
                return (
                  <line
                    key={idx}
                    x1={bx}
                    y1={by}
                    x2={tx}
                    y2={ty}
                    stroke="rgba(71, 108, 138, 0.25)"
                    strokeWidth={2}
                    strokeDasharray="4 4"
                  />
                );
              })}

              {/* Main vertical fiber riser spine */}
              <line x1={riserBotX} y1={riserBotY} x2={riserTopX} y2={riserTopY} stroke="#ffffff" strokeWidth={7} strokeLinecap="round" opacity={0.8} />
              <line
                x1={riserBotX}
                y1={riserBotY}
                x2={riserTopX}
                y2={riserTopY}
                stroke={HEALTH_STROKE[cityInfo.health]}
                strokeWidth={3}
                strokeLinecap="round"
                className={cityInfo.health === "bad" ? "lw-riser-down" : "lw-riser-flow"}
              />
              {/* Rooftop WAN fiber dish emblem */}
              <g transform={`translate(${riserTopX.toFixed(1)}, ${(riserTopY - 8).toFixed(1)})`}>
                <circle r={9} fill="#ffffff" stroke={pal.accent} strokeWidth={1.8} />
                <circle r={3.5} fill={HEALTH_STROKE[cityInfo.health]} />
              </g>
            </g>
          )}

          {/* Render Floors bottom-to-top (painter's algorithm) */}
          {visibleFloors.map((floor, floorIdx) => {
            const z = floorIdx * floorStep;
            const [lblX, lblY] = pt(ctx, -0.08, 0.52, z + 6);

            return (
              <g key={floor.level} className="lw-iso-floor">
                {/* 1. 3D Floor Slab */}
                <g filter="url(#lw-floor-shadow)">
                  <IsoBox
                    ctx={ctx}
                    u0={0}
                    v0={0}
                    u1={1}
                    v1={1}
                    z0={z - slabT}
                    z1={z}
                    top={pal.slabTop}
                    left={pal.slabLeft}
                    right={pal.slabRight}
                    stroke="rgba(15, 36, 55, 0.18)"
                    sw={1}
                  />
                </g>

                {/* 2. Cutaway Back Walls (along u=0 and v=0) with modern glass mullions */}
                <g aria-hidden="true">
                  {/* Left back wall (u = 0, v: 0..1) */}
                  <polygon
                    points={poly([
                      pt(ctx, 0, 0, z),
                      pt(ctx, 0, 1, z),
                      pt(ctx, 0, 1, z + wallH),
                      pt(ctx, 0, 0, z + wallH),
                    ])}
                    fill={pal.wallLeft}
                    stroke={pal.roofEdge}
                    strokeWidth={0.9}
                    opacity={0.92}
                  />
                  {/* Right back wall (v = 0, u: 0..1) */}
                  <polygon
                    points={poly([
                      pt(ctx, 0, 0, z),
                      pt(ctx, 1, 0, z),
                      pt(ctx, 1, 0, z + wallH),
                      pt(ctx, 0, 0, z + wallH),
                    ])}
                    fill={pal.wallRight}
                    stroke={pal.roofEdge}
                    strokeWidth={0.9}
                    opacity={0.92}
                  />
                  {/* Window strips on back walls */}
                  {[0.18, 0.56].map((f) => (
                    <g key={f}>
                      <polygon
                        points={poly([
                          pt(ctx, 0.005, f, z + 12),
                          pt(ctx, 0.005, f + 0.28, z + 12),
                          pt(ctx, 0.005, f + 0.28, z + wallH - 10),
                          pt(ctx, 0.005, f, z + wallH - 10),
                        ])}
                        fill="#bce3f9"
                        opacity={0.7}
                      />
                      <polygon
                        points={poly([
                          pt(ctx, f, 0.005, z + 12),
                          pt(ctx, f + 0.28, 0.005, z + 12),
                          pt(ctx, f + 0.28, 0.005, z + wallH - 10),
                          pt(ctx, f, 0.005, z + wallH - 10),
                        ])}
                        fill="#9fd6f6"
                        opacity={0.7}
                      />
                    </g>
                  ))}
                  {/* Roofline trim on top floor */}
                  {floorIdx === visibleFloors.length - 1 && (
                    <polyline
                      points={poly([pt(ctx, 0, 1, z + wallH), pt(ctx, 0, 0, z + wallH), pt(ctx, 1, 0, z + wallH)])}
                      fill="none"
                      stroke={pal.roofEdge}
                      strokeWidth={3}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                </g>

                {/* 3. Floor Level Tag on the left edge */}
                <g transform={`translate(${(lblX - 42).toFixed(1)}, ${(lblY - 12).toFixed(1)})`} aria-hidden="true">
                  <rect width={38} height={22} rx={7} fill="#ffffff" stroke={pal.roofEdge} strokeWidth={1.3} />
                  <text x={19} y={15} textAnchor="middle" fontSize={11} fontWeight={800} fill="#0f2437">
                    {floor.code}
                  </text>
                </g>

                {/* 4. Interactive Department Rooms on this floor */}
                {floor.rooms.map((room) => {
                  const isInteractive = !!room.deptId && !!deptMap[room.deptId];
                  const dept = room.deptId ? deptMap[room.deptId] : undefined;
                  const info = room.deptId ? summary.depts[room.deptId] : undefined;
                  const health: Health = info?.health ?? "ok";
                  const open = info?.open ?? 0;
                  const isHovered = !!room.deptId && hoveredDeptId === room.deptId;
                  const isSelected = !!room.deptId && selectedDeptId === room.deptId;

                  const floorPts = [
                    pt(ctx, room.u0, room.v0, z + 0.6),
                    pt(ctx, room.u1, room.v0, z + 0.6),
                    pt(ctx, room.u1, room.v1, z + 0.6),
                    pt(ctx, room.u0, room.v1, z + 0.6),
                  ];

                  // Label anchor centered toward the front of the room so props stay clear
                  const [cx, cy] = pt(ctx, (room.u0 + room.u1) / 2, (room.v0 + room.v1) / 2 + 0.14, z + 4);
                  // Riser connection point on room back corner
                  const [rx, ry] = pt(ctx, room.u0 + 0.04, room.v0 + 0.04, z + 2);
                  const [bx, by] = pt(ctx, 0.02, 0.02, z + 2);

                  const strokeCol = !isInteractive
                    ? room.floorAccent
                    : isHovered || isSelected
                      ? pal.accent
                      : health === "ok"
                        ? room.floorAccent
                        : HEALTH_STROKE[health];

                  const labelWidth = Math.max(108, room.label.length * 7.2 + (open > 0 ? 34 : 18));

                  return (
                    <g
                      key={room.deptId ?? room.label}
                      className={`lw-iso-room ${isInteractive ? `interactive health-${health}` : "decorative"} ${
                        isHovered ? "is-hover" : ""
                      } ${isSelected ? "is-selected" : ""}`}
                      role={isInteractive ? "button" : undefined}
                      tabIndex={isInteractive ? 0 : undefined}
                      aria-label={
                        isInteractive && dept
                          ? `Enter ${dept.name} (${floor.code}): ${open} open incidents, ${HEALTH_TEXT[health]}, ${info?.devices ?? dept.devices} devices`
                          : undefined
                      }
                      onMouseEnter={() => isInteractive && room.deptId && setHoveredDeptId(room.deptId)}
                      onMouseLeave={() => setHoveredDeptId((prev) => (prev === room.deptId ? null : prev))}
                      onFocus={() => isInteractive && room.deptId && setHoveredDeptId(room.deptId)}
                      onBlur={() => setHoveredDeptId((prev) => (prev === room.deptId ? null : prev))}
                      onClick={() => isInteractive && room.deptId && onSelectDept(room.deptId)}
                      onKeyDown={(e) => {
                        if (isInteractive && room.deptId && (e.key === "Enter" || e.key === " ")) {
                          e.preventDefault();
                          onSelectDept(room.deptId);
                        }
                      }}
                    >
                      {/* Room floor plate */}
                      <polygon
                        points={poly(floorPts)}
                        fill={room.floorFill}
                        stroke={strokeCol}
                        strokeWidth={isHovered || isSelected ? 2.4 : health !== "ok" && isInteractive ? 2 : 1.1}
                        strokeDasharray={isInteractive && health === "bad" ? "6 4" : undefined}
                      />

                      {/* Live status overlay tint for alert/hover */}
                      {isInteractive && (health !== "ok" || isHovered || isSelected) && (
                        <polygon
                          points={poly(floorPts)}
                          fill={isHovered ? "rgba(14, 136, 118, 0.12)" : HEALTH_TINT[health]}
                          pointerEvents="none"
                        />
                      )}

                      {/* Floor branch cable from building fiber riser to room */}
                      {isInteractive && (
                        <line
                          x1={bx}
                          y1={by}
                          x2={rx}
                          y2={ry}
                          stroke={HEALTH_STROKE[health]}
                          strokeWidth={1.8}
                          strokeDasharray={health === "bad" ? "4 3" : undefined}
                          opacity={0.75}
                        />
                      )}

                      {/* Miniature 3D isometric furniture & hardware */}
                      <RoomInteriorProps ctx={ctx} room={room} z={z + 0.8} health={isInteractive ? health : "ok"} />

                      {/* Crisp room name & live badge */}
                      <g transform={`translate(${cx.toFixed(1)}, ${cy.toFixed(1)})`} className="lw-iso-tag">
                        <rect
                          x={-labelWidth / 2}
                          y={-12}
                          width={labelWidth}
                          height={24}
                          rx={12}
                          fill={isInteractive ? "rgba(255, 255, 255, 0.96)" : "rgba(255, 255, 255, 0.78)"}
                          stroke={isSelected ? pal.accent : isInteractive && health !== "ok" ? HEALTH_STROKE[health] : "#cbd5e1"}
                          strokeWidth={isSelected ? 2 : 1.2}
                        />
                        {isInteractive && (
                          <circle
                            cx={-labelWidth / 2 + 12}
                            cy={0}
                            r={4.2}
                            fill={HEALTH_STROKE[health]}
                          />
                        )}
                        <text
                          x={isInteractive ? (open > 0 ? -4 : 5) : 0}
                          y={4}
                          textAnchor="middle"
                          fontSize={11}
                          fontWeight={isInteractive ? 750 : 600}
                          fill={isInteractive ? "#0f2437" : "#647c92"}
                        >
                          {room.label}
                        </text>
                        {isInteractive && open > 0 && (
                          <g transform={`translate(${(labelWidth / 2 - 13).toFixed(1)}, 0)`}>
                            <circle r={8.5} fill={health === "bad" ? "#dc2626" : "#d97706"} />
                            <text y={3.5} textAnchor="middle" fontSize={9.5} fontWeight={800} fill="#ffffff">
                              {open}
                            </text>
                          </g>
                        )}
                      </g>
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>

        {/* Bottom-Left Room Inspector Preview Callout */}
        {focusDept && (
          <div className="lw-iso-callout" role="status" aria-live="polite">
            <div className="lw-callout-main">
              <span className={`lw-callout-icon health-${focusInfo?.health ?? "ok"}`}>
                {focusDept.id.endsWith("-it") ? (
                  <Server size={15} />
                ) : focusDept.id.endsWith("-wifi") ? (
                  <Wifi size={15} />
                ) : (
                  <HealthIcon h={focusInfo?.health ?? "ok"} size={15} />
                )}
              </span>
              <div>
                <strong>{focusDept.name}</strong>
                <small>
                  {focusInfo?.devices ?? focusDept.devices} devices ·{" "}
                  {focusInfo?.links.up ?? 0} up · {focusInfo?.links.down ?? 0} down
                  {(focusInfo?.open ?? 0) > 0 ? ` · ${focusInfo?.open} open` : " · all clear"}
                </small>
              </div>
            </div>
            <button type="button" className="lw-callout-enter" onClick={() => onSelectDept(focusDept.id)}>
              Enter room <ArrowRight size={13} />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Quick-Access Department Cards (1-click + non-colour status metrics) */}
      <div className="lw-dept-strip" aria-label="Departments in this office">
        {building.departments.map((d) => {
          const info = summary.depts[d.id];
          const h: Health = info?.health ?? "ok";
          const open = info?.open ?? 0;
          const isSelected = selectedDeptId === d.id;
          return (
            <button
              key={d.id}
              type="button"
              className={`lw-dept-pill health-${h} ${isSelected ? "is-selected" : ""} ${hoveredDeptId === d.id ? "is-hover" : ""}`}
              onMouseEnter={() => setHoveredDeptId(d.id)}
              onMouseLeave={() => setHoveredDeptId((prev) => (prev === d.id ? null : prev))}
              onClick={() => onSelectDept(d.id)}
            >
              <span className={`lw-dept-ico health-${h}`}>
                <HealthIcon h={h} size={14} />
              </span>
              <span className="lw-dept-copy">
                <strong>{d.name}</strong>
                <small>
                  {info?.links.up ?? 0} up · {info?.links.down ?? 0} down
                  {(info?.links.wait ?? 0) > 0 ? ` · ${info?.links.wait} wait` : ""}
                </small>
              </span>
              {open > 0 ? (
                <span className={`lw-dept-badge health-${h}`}>{open}</span>
              ) : (
                <span className="lw-dept-ok" title="All clear">
                  OK
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
