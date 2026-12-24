"use client";

import { AlertOctagon, AlertTriangle, CheckCircle2 } from "lucide-react";
import type { Building, City } from "@/lib/data/world";
import type { Health } from "@/lib/state/net-status";

interface OfficeMarkerProps {
  city: City;
  building: Building;
  health: Health;
  openCount: number;
  devices: number;
  x: number;
  y: number;
  isSelectedCity?: boolean;
  onSelect: () => void;
}

const HEALTH_TEXT: Record<Health, string> = {
  ok: "Healthy",
  warn: "Incident open",
  bad: "Link down",
};

/** Illustrated architectural mini-buildings tailored to each global office */
function BuildingSprite({ buildingId }: { buildingId: string }) {
  if (buildingId === "northstar") {
    // Austin — Northstar Health: bright healthcare campus with glass atrium & courtyard trees
    return (
      <svg viewBox="0 0 68 62" className="lw-bldg-svg" aria-hidden="true">
        <ellipse cx="34" cy="54" rx="26" ry="7" fill="rgba(15, 36, 55, 0.16)" />
        {/* Courtyard lawn */}
        <polygon points="34,36 60,48 34,58 8,48" fill="#8ad47e" stroke="#5ea856" strokeWidth="1" />
        {/* Left wing */}
        <polygon points="16,44 16,25 32,18 32,37" fill="#e6f2fa" stroke="#5c84a3" strokeWidth="1.1" />
        {/* Right wing */}
        <polygon points="32,18 52,26 52,45 32,37" fill="#c7e2f4" stroke="#5c84a3" strokeWidth="1.1" />
        {/* Roof */}
        <polygon points="32,12 52,20 32,27 16,20" fill="#ffffff" stroke="#5c84a3" strokeWidth="1.1" />
        {/* Healthcare cross emblem on roof */}
        <rect x="30.5" y="16.5" width="3" height="7" rx="0.8" fill="#0e8876" />
        <rect x="28.5" y="18.5" width="7" height="3" rx="0.8" fill="#0e8876" />
        {/* Glass windows */}
        <polygon points="20,28 29,24 29,28 20,32" fill="#4aa7dc" />
        <polygon points="20,35 29,31 29,35 20,39" fill="#4aa7dc" />
        <polygon points="36,24 48,29 48,33 36,28" fill="#3290c9" />
        <polygon points="36,31 48,36 48,40 36,35" fill="#3290c9" />
        {/* Trees */}
        <circle cx="13" cy="44" r="4.5" fill="#4ba856" />
        <circle cx="56" cy="45" r="4" fill="#3d9948" />
      </svg>
    );
  }

  if (buildingId === "aerologix") {
    // Munich — AeroLogix Campus: vaulted logistics depot + contemporary office block
    return (
      <svg viewBox="0 0 68 62" className="lw-bldg-svg" aria-hidden="true">
        <ellipse cx="34" cy="54" rx="26" ry="7" fill="rgba(15, 36, 55, 0.16)" />
        <polygon points="34,37 60,48 34,58 8,48" fill="#9cd889" stroke="#62a655" strokeWidth="1" />
        {/* Warehouse depot */}
        <polygon points="12,44 12,30 34,22 34,36" fill="#f3f4f8" stroke="#636e8a" strokeWidth="1.1" />
        <polygon points="34,22 55,30 55,44 34,36" fill="#d9deec" stroke="#636e8a" strokeWidth="1.1" />
        {/* Sloped pitched roof */}
        <polygon points="34,15 56,24 34,31 11,24" fill="#6366f1" stroke="#4338ca" strokeWidth="1.1" />
        {/* Loading bays */}
        <polygon points="16,42 16,35 22,33 22,40" fill="#475569" />
        <polygon points="25,39 25,32 31,30 31,37" fill="#475569" />
        {/* Office glass strip */}
        <polygon points="38,29 51,34 51,38 38,33" fill="#60a5fa" />
        <circle cx="57" cy="44" r="4.2" fill="#3f9a4b" />
        <circle cx="11" cy="46" r="3.6" fill="#50ad5c" />
      </svg>
    );
  }

  // Bengaluru — Meridian Bank HQ: emerald glass financial tower with stepped crown & palms
  return (
    <svg viewBox="0 0 68 62" className="lw-bldg-svg" aria-hidden="true">
      <ellipse cx="34" cy="54" rx="26" ry="7" fill="rgba(15, 36, 55, 0.16)" />
      <polygon points="34,37 60,48 34,58 8,48" fill="#82cf79" stroke="#539e4c" strokeWidth="1" />
      {/* Tower left face */}
      <polygon points="19,45 19,17 34,11 34,39" fill="#d6f5ee" stroke="#0f766e" strokeWidth="1.1" />
      {/* Tower right face */}
      <polygon points="34,11 49,17 49,45 34,39" fill="#99e2d4" stroke="#0f766e" strokeWidth="1.1" />
      {/* Crown roof */}
      <polygon points="34,6 49,12 34,18 19,12" fill="#14b8a6" stroke="#0f766e" strokeWidth="1.1" />
      {/* Glass bands */}
      <polygon points="22,20 31,16.5 31,20 22,23.5" fill="#0d9488" />
      <polygon points="22,27 31,23.5 31,27 22,30.5" fill="#0d9488" />
      <polygon points="22,34 31,30.5 31,34 22,37.5" fill="#0d9488" />
      <polygon points="37,16.5 46,20 46,23.5 37,20" fill="#0f766e" />
      <polygon points="37,23.5 46,27 46,30.5 37,27" fill="#0f766e" />
      <polygon points="37,30.5 46,34 46,37.5 37,34" fill="#0f766e" />
      {/* Palms */}
      <circle cx="13" cy="45" r="4.5" fill="#2f9e44" />
      <circle cx="55" cy="45" r="4.5" fill="#37b24d" />
    </svg>
  );
}

function StatusGlyph({ health }: { health: Health }) {
  if (health === "bad") return <AlertOctagon size={12} aria-hidden="true" />;
  if (health === "warn") return <AlertTriangle size={12} aria-hidden="true" />;
  return <CheckCircle2 size={12} aria-hidden="true" />;
}

export function OfficeMarker({
  city,
  building,
  health,
  openCount,
  devices,
  x,
  y,
  isSelectedCity,
  onSelect,
}: OfficeMarkerProps) {
  return (
    <button
      type="button"
      className={`lw-office-pin health-${health} ${isSelectedCity ? "is-focus" : ""}`}
      style={{ transform: `translate(${x}px, ${y}px)` }}
      onClick={onSelect}
      aria-label={`Open ${city.name} office (${building.name}): ${openCount} open incidents, ${HEALTH_TEXT[health]}`}
    >
      <span className="lw-pin-building">
        {openCount > 0 && <span className={`lw-pin-pulse health-${health}`} aria-hidden="true" />}
        <BuildingSprite buildingId={building.id} />
        {openCount > 0 && (
          <span className={`lw-pin-count health-${health}`} title={`${openCount} open incident${openCount === 1 ? "" : "s"}`}>
            {openCount}
          </span>
        )}
      </span>

      <span className="lw-pin-card">
        <span className="lw-pin-title">
          <strong>{city.name}</strong>
          <span className={`lw-pin-state health-${health}`}>
            <StatusGlyph health={health} />
          </span>
        </span>
        <span className="lw-pin-sub">{building.name}</span>
        <span className="lw-pin-meta">
          {openCount > 0 ? `${openCount} open` : "All clear"} · {devices} devices
        </span>
      </span>
    </button>
  );
}
