"use client";

import type { LinkStatus } from "@/lib/state/net-status";
import type { HardwareRole } from "@/lib/view/device-roles";

interface DeviceSpriteProps {
  role: HardwareRole;
  status: LinkStatus;
  size?: number;
}

const LED: Record<LinkStatus, string> = {
  up: "#22c55e",
  wait: "#f59e0b",
  down: "#ef4444",
};

const SCREEN_GLOW: Record<LinkStatus, string> = {
  up: "#bae6fd",
  wait: "#fef3c7",
  down: "#fecaca",
};

/**
 * Recognisable, sunlit illustrated hardware sprites for Zoom Level 3 (Room View).
 * Covers PCs, laptops, printers, scanners, IP phones, servers, switches, routers, and firewalls.
 */
export function DeviceSprite({ role, status, size = 72 }: DeviceSpriteProps) {
  const led = LED[status];
  const screen = SCREEN_GLOW[status];
  const h = Math.round(size * 0.82);

  switch (role) {
    case "router":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="58" rx="34" ry="8" fill="rgba(15, 36, 55, 0.14)" />
          {/* Dual subtle antennas */}
          <line x1="22" y1="24" x2="18" y2="8" stroke="#476075" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="18" cy="7" r="2.2" fill="#0e8876" />
          <line x1="62" y1="24" x2="66" y2="8" stroke="#476075" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="66" cy="7" r="2.2" fill="#0e8876" />
          {/* Cylindrical-bevel enterprise router chassis */}
          <ellipse cx="42" cy="49" rx="31" ry="10" fill="#136f63" stroke="#0c4c44" strokeWidth="1.4" />
          <rect x="11" y="29" width="62" height="20" fill="#168375" />
          <line x1="11" y1="29" x2="11" y2="49" stroke="#0c4c44" strokeWidth="1.4" />
          <line x1="73" y1="29" x2="73" y2="49" stroke="#0c4c44" strokeWidth="1.4" />
          <ellipse cx="42" cy="29" rx="31" ry="10" fill="#2cc2ac" stroke="#0c4c44" strokeWidth="1.4" />
          {/* Routing cross arrows on top */}
          <g stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" fill="none">
            <path d="M27 29h30M52 26l5 3-5 3M32 26l-5 3 5 3" />
            <path d="M42 23v12M39 25l3-2.5 3 2.5M39 33l3 2.5 3-2.5" />
          </g>
          {/* Front LED strip */}
          <rect x="20" y="42" width="44" height="5" rx="2.5" fill="#0d3d37" />
          <circle cx="26" cy="44.5" r="2" fill={led} />
          <circle cx="33" cy="44.5" r="1.6" fill="#38bdf8" />
          <circle cx="39" cy="44.5" r="1.6" fill={led} opacity="0.8" />
          <rect x="48" y="43.5" width="12" height="2" rx="1" fill="#4fd1c5" opacity="0.55" />
        </svg>
      );

    case "firewall":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="58" rx="34" ry="7.5" fill="rgba(15, 36, 55, 0.15)" />
          {/* Isometric security appliance box */}
          <polygon points="10,24 21,14 74,14 63,24" fill="#fca5a5" stroke="#991b1b" strokeWidth="1.3" strokeLinejoin="round" />
          <rect x="10" y="24" width="53" height="28" rx="2" fill="#dc2626" stroke="#991b1b" strokeWidth="1.3" />
          <polygon points="63,24 74,14 74,42 63,52" fill="#b91c1c" stroke="#991b1b" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Brick motif */}
          <g stroke="rgba(255,255,255,0.35)" strokeWidth="1">
            <line x1="12" y1="33" x2="61" y2="33" />
            <line x1="12" y1="42" x2="61" y2="42" />
            <line x1="27" y1="24" x2="27" y2="33" />
            <line x1="46" y1="24" x2="46" y2="33" />
            <line x1="36" y1="33" x2="36" y2="42" />
          </g>
          {/* Shield crest */}
          <path d="M36.5 27 L44 30 V37 C44 41.5 40.5 44.5 36.5 46 C32.5 44.5 29 41.5 29 37 V30 Z" fill="#ffffff" stroke="#7f1d1d" strokeWidth="1.3" />
          <circle cx="17" cy="47" r="2.2" fill={led} stroke="#ffffff" strokeWidth="0.8" />
        </svg>
      );

    case "switch":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="57" rx="36" ry="7.5" fill="rgba(15, 36, 55, 0.14)" />
          {/* Top angled metal lid */}
          <polygon points="7,26 18,15 77,15 66,26" fill="#818cf8" stroke="#3730a3" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Front rack faceplate */}
          <rect x="7" y="26" width="59" height="24" rx="2" fill="#4338ca" stroke="#312e81" strokeWidth="1.3" />
          {/* Right side panel */}
          <polygon points="66,26 77,15 77,39 66,50" fill="#3730a3" stroke="#312e81" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Directional switch arrows on top */}
          <g stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" opacity="0.9">
            <path d="M26 19h26M48 17l4 2-4 2" />
            <path d="M52 23H26M30 21l-4 2 4 2" />
          </g>
          {/* RJ45 Port bank */}
          <rect x="11" y="31" width="38" height="14" rx="2" fill="#1e1b4b" />
          {[14, 21, 28, 35, 42].map((px, i) => (
            <g key={px}>
              <rect x={px} y="35" width="4.5" height="6" rx="0.8" fill="#6366f1" opacity="0.55" />
              <circle cx={px + 2.25} cy="33" r="1.2" fill={i < 3 ? led : "#94a3b8"} />
            </g>
          ))}
          {/* SFP uplinks */}
          <rect x="52" y="33" width="10" height="10" rx="1.5" fill="#1e1b4b" />
          <circle cx="57" cy="38" r="2.2" fill={led} />
        </svg>
      );

    case "server":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="59" rx="26" ry="7" fill="rgba(15, 36, 55, 0.16)" />
          {/* Enterprise tower/rack cabinet */}
          <polygon points="22,12 32,6 62,6 52,12" fill="#93c5fd" stroke="#1e3a8a" strokeWidth="1.3" strokeLinejoin="round" />
          <rect x="22" y="12" width="30" height="44" rx="2" fill="#1e3a5f" stroke="#172554" strokeWidth="1.3" />
          <polygon points="52,12 62,6 62,50 52,56" fill="#152a45" stroke="#172554" strokeWidth="1.3" strokeLinejoin="round" />
          {/* 3U Blade bays */}
          {[16, 27, 38].map((ry) => (
            <g key={ry}>
              <rect x="26" y={ry} width="22" height="8" rx="1.5" fill="#2c4f7c" stroke="#60a5fa" strokeWidth="0.7" />
              <line x1="29" y1={ry + 4} x2="39" y2={ry + 4} stroke="#93c5fd" strokeWidth="1.4" strokeLinecap="round" />
              <circle cx="44" cy={ry + 4} r="1.8" fill={led} />
            </g>
          ))}
          {/* Bottom ventilation grille */}
          <rect x="26" y="49" width="22" height="3.5" rx="1" fill="#0f172a" />
        </svg>
      );

    case "laptop":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="57" rx="33" ry="7" fill="rgba(15, 36, 55, 0.14)" />
          {/* Screen lid */}
          <rect x="19" y="11" width="46" height="31" rx="3.5" fill="#334155" stroke="#1e293b" strokeWidth="1.4" />
          <rect x="22.5" y="14.5" width="39" height="24" rx="1.5" fill={screen} />
          {/* UI lines on screen */}
          <rect x="25.5" y="18" width="18" height="3" rx="1" fill="#0284c7" opacity="0.6" />
          <rect x="25.5" y="23.5" width="31" height="2.4" rx="1" fill="#334155" opacity="0.28" />
          <rect x="25.5" y="28" width="24" height="2.4" rx="1" fill="#334155" opacity="0.28" />
          <circle cx="57" cy="34" r="2.2" fill={led} />
          {/* Aluminum keyboard base */}
          <polygon points="15,43 69,43 75,54 9,54" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.3" strokeLinejoin="round" />
          <rect x="24" y="46" width="36" height="3" rx="1" fill="#94a3b8" />
          <rect x="36" y="50.5" width="12" height="2" rx="1" fill="#94a3b8" />
        </svg>
      );

    case "printer":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="57" rx="31" ry="7" fill="rgba(15, 36, 55, 0.14)" />
          {/* Top paper input tray */}
          <rect x="26" y="9" width="32" height="17" rx="2" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.3" />
          <line x1="31" y1="15" x2="53" y2="15" stroke="#cbd5e1" strokeWidth="1.5" />
          <line x1="31" y1="19" x2="48" y2="19" stroke="#cbd5e1" strokeWidth="1.5" />
          {/* Printer main body */}
          <rect x="13" y="24" width="58" height="24" rx="5" fill="#f1f5f9" stroke="#475569" strokeWidth="1.5" />
          <rect x="18" y="29" width="34" height="5" rx="2" fill="#7c3aed" opacity="0.85" />
          <circle cx="62" cy="31.5" r="2.6" fill={led} stroke="#ffffff" strokeWidth="0.9" />
          {/* Output tray & printed page */}
          <rect x="23" y="42" width="38" height="13" rx="1.5" fill="#ffffff" stroke="#64748b" strokeWidth="1.3" />
          <line x1="28" y1="47" x2="55" y2="47" stroke="#94a3b8" strokeWidth="1.4" />
          <line x1="28" y1="51" x2="48" y2="51" stroke="#cbd5e1" strokeWidth="1.4" />
        </svg>
      );

    case "scanner":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="58" rx="26" ry="6.5" fill="rgba(15, 36, 55, 0.15)" />
          {/* Charging cradle */}
          <polygon points="22,47 62,47 66,56 18,56" fill="#475569" stroke="#1e293b" strokeWidth="1.3" strokeLinejoin="round" />
          {/* Rugged industrial yellow/amber handheld scanner body */}
          <rect x="29" y="10" width="26" height="39" rx="5" fill="#f59e0b" stroke="#92400e" strokeWidth="1.5" />
          <rect x="33" y="15" width="18" height="14" rx="2" fill={screen} stroke="#78350f" strokeWidth="1" />
          {/* Laser barcode scan beam hint */}
          <line x1="35" y1="22" x2="49" y2="22" stroke="#dc2626" strokeWidth="1.6" />
          {/* Keypad dots */}
          {[34, 39, 44].map((ky) => (
            <g key={ky} fill="#78350f">
              <circle cx="36" cy={ky} r="1.4" />
              <circle cx="42" cy={ky} r="1.4" />
              <circle cx="48" cy={ky} r="1.4" />
            </g>
          ))}
          <circle cx="58" cy="51.5" r="2.2" fill={led} />
        </svg>
      );

    case "phone":
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="57" rx="29" ry="7" fill="rgba(15, 36, 55, 0.14)" />
          {/* VoIP desk phone base */}
          <rect x="16" y="18" width="52" height="36" rx="6" fill="#334155" stroke="#1e293b" strokeWidth="1.4" />
          {/* Handset */}
          <rect x="20" y="14" width="11" height="42" rx="5" fill="#475569" stroke="#0f172a" strokeWidth="1.3" />
          {/* LCD screen */}
          <rect x="35" y="23" width="28" height="12" rx="2" fill={screen} />
          <circle cx="60" cy="27" r="2" fill={led} />
          {/* Dial pad */}
          {[40, 45, 50].map((ky) => (
            <g key={ky} fill="#cbd5e1">
              <rect x="37" y={ky} width="5" height="3" rx="0.8" />
              <rect x="46" y={ky} width="5" height="3" rx="0.8" />
              <rect x="55" y={ky} width="5" height="3" rx="0.8" />
            </g>
          ))}
        </svg>
      );

    case "pc":
    default:
      return (
        <svg width={size} height={h} viewBox="0 0 84 68" className="lw-hw-svg" aria-hidden="true">
          <ellipse cx="42" cy="58" rx="34" ry="7" fill="rgba(15, 36, 55, 0.14)" />
          {/* Mini tower beside monitor */}
          <rect x="61" y="22" width="14" height="30" rx="2.5" fill="#475569" stroke="#1e293b" strokeWidth="1.3" />
          <circle cx="68" cy="28" r="2" fill={led} />
          <rect x="64.5" y="34" width="7" height="2" rx="0.8" fill="#94a3b8" />
          <rect x="64.5" y="38" width="7" height="2" rx="0.8" fill="#94a3b8" />
          {/* Monitor */}
          <rect x="11" y="10" width="46" height="32" rx="3.5" fill="#334155" stroke="#1e293b" strokeWidth="1.4" />
          <rect x="14.5" y="13.5" width="39" height="24" rx="1.5" fill={screen} />
          {/* Crisp desktop window silhouette on screen */}
          <rect x="18" y="17" width="16" height="9" rx="1.5" fill="#ffffff" opacity="0.85" />
          <rect x="37" y="17" width="13" height="16" rx="1.5" fill="#2563eb" opacity="0.3" />
          <rect x="18" y="29" width="16" height="4" rx="1" fill="#0e8876" opacity="0.45" />
          {/* Stand */}
          <rect x="31" y="42" width="6" height="7" fill="#64748b" />
          <rect x="23" y="48" width="22" height="3.5" rx="1.5" fill="#475569" />
          {/* Keyboard */}
          <polygon points="15,53 53,53 56,57 12,57" fill="#e2e8f0" stroke="#64748b" strokeWidth="1.1" />
        </svg>
      );
  }
}
