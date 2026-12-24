/**
 * office-layouts.ts — View-only isometric floor plans and architectural themes for each office.
 * Maps directly onto department IDs in lib/data/world.ts without modifying protected data files.
 */

export type RoomArchetype =
  | "finance"
  | "hr"
  | "sales"
  | "warehouse"
  | "server-room"
  | "guest-wifi"
  | "lobby";

export interface RoomBlueprint {
  /** Matches Dept.id in lib/data/world.ts, or null for decorative architectural context */
  deptId: string | null;
  label: string;
  subtitle: string;
  archetype: RoomArchetype;
  /** Normalized [0..1] coordinates on the isometric floor plate */
  u0: number;
  v0: number;
  u1: number;
  v1: number;
  /** Floor tile base & border colours */
  floorFill: string;
  floorAccent: string;
}

export interface FloorBlueprint {
  level: number; // 1 = ground, 2 = second, 3 = third
  code: string;  // "F1", "F2", "F3"
  name: string;
  rooms: RoomBlueprint[];
}

export interface BuildingBlueprint {
  buildingId: string;
  tagline: string;
  treeStyle: "oak" | "pine" | "palm";
  palette: {
    roofTop: string;
    roofEdge: string;
    wallLeft: string;
    wallRight: string;
    slabTop: string;
    slabLeft: string;
    slabRight: string;
    lawn: string;
    lawnEdge: string;
    accent: string;
  };
  /** Ordered bottom-to-top (level 1 first, top floor last) for painter's algorithm rendering */
  floors: FloorBlueprint[];
}

export const BUILDING_BLUEPRINTS: Record<string, BuildingBlueprint> = {
  /* ───────── AUSTIN · NORTHSTAR HEALTH (2 floors) ───────── */
  northstar: {
    buildingId: "northstar",
    tagline: "Healthcare Operations & Clinical IT Campus",
    treeStyle: "oak",
    palette: {
      roofTop: "#ffffff",
      roofEdge: "#5c8eb2",
      wallLeft: "#e9f3fa",
      wallRight: "#d7e8f5",
      slabTop: "#f4f8fc",
      slabLeft: "#b7cde0",
      slabRight: "#9ab7d0",
      lawn: "#95d687",
      lawnEdge: "#68b05c",
      accent: "#0e8876",
    },
    floors: [
      {
        level: 1,
        code: "F1",
        name: "Ground · Core Infrastructure & Atrium",
        rooms: [
          {
            deptId: "aus-it",
            label: "IT · Server Room",
            subtitle: "Core switches, WAN routers & racks",
            archetype: "server-room",
            u0: 0.04,
            v0: 0.04,
            u1: 0.56,
            v1: 0.94,
            floorFill: "#dce9f2",
            floorAccent: "#94b5cc",
          },
          {
            deptId: null,
            label: "Atrium & Reception",
            subtitle: "Campus lobby & clinical check-in",
            archetype: "lobby",
            u0: 0.60,
            v0: 0.06,
            u1: 0.95,
            v1: 0.94,
            floorFill: "#f5efe6",
            floorAccent: "#d9ccb8",
          },
        ],
      },
      {
        level: 2,
        code: "F2",
        name: "Upper · Finance & People Operations",
        rooms: [
          {
            deptId: "aus-fin",
            label: "Finance",
            subtitle: "ERP workstations & billing ops",
            archetype: "finance",
            u0: 0.04,
            v0: 0.04,
            u1: 0.48,
            v1: 0.94,
            floorFill: "#eef6fb",
            floorAccent: "#b5d3ea",
          },
          {
            deptId: "aus-hr",
            label: "Human Resources",
            subtitle: "Onboarding desks & staff portal",
            archetype: "hr",
            u0: 0.52,
            v0: 0.04,
            u1: 0.96,
            v1: 0.94,
            floorFill: "#edf7f2",
            floorAccent: "#a9dcc4",
          },
        ],
      },
    ],
  },

  /* ───────── MUNICH · AEROLOGIX CAMPUS (2 floors) ───────── */
  aerologix: {
    buildingId: "aerologix",
    tagline: "European Logistics Hub & Automated Depot",
    treeStyle: "pine",
    palette: {
      roofTop: "#eef2ff",
      roofEdge: "#565dc8",
      wallLeft: "#eef0f8",
      wallRight: "#dde1f0",
      slabTop: "#f4f6fb",
      slabLeft: "#bcc3dc",
      slabRight: "#9fa8ca",
      lawn: "#8fd286",
      lawnEdge: "#5ea658",
      accent: "#4f46e5",
    },
    floors: [
      {
        level: 1,
        code: "F1",
        name: "Depot Floor · Warehouse & Scanner Bays",
        rooms: [
          {
            deptId: "muc-wh",
            label: "Warehouse",
            subtitle: "Pallet racks, WMS server & handheld scanners",
            archetype: "warehouse",
            u0: 0.04,
            v0: 0.04,
            u1: 0.95,
            v1: 0.94,
            floorFill: "#ebedf2",
            floorAccent: "#bfc5d4",
          },
        ],
      },
      {
        level: 2,
        code: "F2",
        name: "Mezzanine · Sales & Core IT",
        rooms: [
          {
            deptId: "muc-it",
            label: "IT · Server Room",
            subtitle: "Hub WAN routers & backbone racks",
            archetype: "server-room",
            u0: 0.04,
            v0: 0.04,
            u1: 0.48,
            v1: 0.94,
            floorFill: "#dde7f4",
            floorAccent: "#92aecd",
          },
          {
            deptId: "muc-sales",
            label: "Sales",
            subtitle: "Account desks & dispatch coordination",
            archetype: "sales",
            u0: 0.52,
            v0: 0.04,
            u1: 0.96,
            v1: 0.94,
            floorFill: "#f5f1fb",
            floorAccent: "#c8b9ea",
          },
        ],
      },
    ],
  },

  /* ───────── BENGALURU · MERIDIAN BANK HQ (3 floors) ───────── */
  meridian: {
    buildingId: "meridian",
    tagline: "APAC Financial Services Tower & Operations HQ",
    treeStyle: "palm",
    palette: {
      roofTop: "#e6fbf6",
      roofEdge: "#0f766e",
      wallLeft: "#e3f7f2",
      wallRight: "#cceee6",
      slabTop: "#f1fbf8",
      slabLeft: "#a6d5ca",
      slabRight: "#83bfb1",
      lawn: "#84cf79",
      lawnEdge: "#509c48",
      accent: "#0d9488",
    },
    floors: [
      {
        level: 1,
        code: "F1",
        name: "Ground · Guest Lounge & Banking Hall",
        rooms: [
          {
            deptId: "blr-wifi",
            label: "Guest Wi-Fi",
            subtitle: "Visitor lounge, reception & wireless APs",
            archetype: "guest-wifi",
            u0: 0.04,
            v0: 0.04,
            u1: 0.58,
            v1: 0.94,
            floorFill: "#eef8f6",
            floorAccent: "#a4dcd0",
          },
          {
            deptId: null,
            label: "Main Banking Hall",
            subtitle: "Client concourse & security desk",
            archetype: "lobby",
            u0: 0.62,
            v0: 0.06,
            u1: 0.95,
            v1: 0.94,
            floorFill: "#f6f2e9",
            floorAccent: "#dcd1be",
          },
        ],
      },
      {
        level: 2,
        code: "F2",
        name: "Level 2 · HR & Core Server Room",
        rooms: [
          {
            deptId: "blr-it",
            label: "IT · Server Room",
            subtitle: "Core distribution switches & WAN edge",
            archetype: "server-room",
            u0: 0.04,
            v0: 0.04,
            u1: 0.46,
            v1: 0.94,
            floorFill: "#dae9f2",
            floorAccent: "#8db2ca",
          },
          {
            deptId: "blr-hr",
            label: "Human Resources",
            subtitle: "New-hire onboarding & access switches",
            archetype: "hr",
            u0: 0.50,
            v0: 0.04,
            u1: 0.96,
            v1: 0.94,
            floorFill: "#ecf7f1",
            floorAccent: "#a3dac0",
          },
        ],
      },
      {
        level: 3,
        code: "F3",
        name: "Level 3 · Finance & Sales",
        rooms: [
          {
            deptId: "blr-fin",
            label: "Finance",
            subtitle: "Treasury desks & ledger terminals",
            archetype: "finance",
            u0: 0.04,
            v0: 0.04,
            u1: 0.48,
            v1: 0.94,
            floorFill: "#edf5fc",
            floorAccent: "#adcde8",
          },
          {
            deptId: "blr-sales",
            label: "Sales",
            subtitle: "Client advisory & meeting room printers",
            archetype: "sales",
            u0: 0.52,
            v0: 0.04,
            u1: 0.96,
            v1: 0.94,
            floorFill: "#f2f8ee",
            floorAccent: "#b4d9a5",
          },
        ],
      },
    ],
  },
};

/** Safe fallback blueprint if a building isn't explicitly listed */
export function getBuildingBlueprint(
  buildingId: string,
  deptIds: { id: string; name: string }[],
): BuildingBlueprint {
  const known = BUILDING_BLUEPRINTS[buildingId];
  if (known) return known;

  const cols = Math.max(1, Math.min(3, deptIds.length));
  const rooms: RoomBlueprint[] = deptIds.map((d, idx) => {
    const col = idx % cols;
    const step = 0.92 / cols;
    return {
      deptId: d.id,
      label: d.name,
      subtitle: "Department workspace",
      archetype: d.name.toLowerCase().includes("server") ? "server-room" : "finance",
      u0: 0.04 + col * step,
      v0: 0.06,
      u1: 0.02 + (col + 1) * step,
      v1: 0.94,
      floorFill: "#eef6fb",
      floorAccent: "#b5d3ea",
    };
  });

  return {
    buildingId,
    tagline: "Operations Campus",
    treeStyle: "oak",
    palette: BUILDING_BLUEPRINTS.northstar.palette,
    floors: [{ level: 1, code: "F1", name: "Main Floor", rooms }],
  };
}
