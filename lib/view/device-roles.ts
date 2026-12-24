/**
 * device-roles.ts — Pure view-layer hardware classifier & room theming.
 * Infers recognisable hardware silhouettes (PC, laptop, printer, scanner, phone, server,
 * switch, router, firewall) from read-only engine Dev objects without touching lib/engine or lib/scenarios.
 */
import { isDirty, maskLen, type Dev, type State } from "@/lib/engine/netsim";
import { linkStatus, worse, type LinkStatus } from "@/lib/state/net-status";

export type HardwareRole =
  | "router"
  | "firewall"
  | "switch"
  | "server"
  | "pc"
  | "laptop"
  | "printer"
  | "scanner"
  | "phone";

export interface HardwareMeta {
  role: HardwareRole;
  roleLabel: string;
  osLabel: string;
  accent: string;
}

const ROLE_META: Record<HardwareRole, Omit<HardwareMeta, "role">> = {
  router: { roleLabel: "Router", osLabel: "IOS Router CLI", accent: "#0e8876" },
  firewall: { roleLabel: "Firewall", osLabel: "Security Appliance CLI", accent: "#dc2626" },
  switch: { roleLabel: "Switch", osLabel: "IOS Switch CLI", accent: "#4f46e5" },
  server: { roleLabel: "Server", osLabel: "Server Host Console", accent: "#0284c7" },
  pc: { roleLabel: "Desktop PC", osLabel: "Workstation Console", accent: "#2563eb" },
  laptop: { roleLabel: "Laptop", osLabel: "Laptop Console", accent: "#0891b2" },
  printer: { roleLabel: "Printer", osLabel: "Network Printer Console", accent: "#7c3aed" },
  scanner: { roleLabel: "Scanner", osLabel: "Handheld Scanner Console", accent: "#d97706" },
  phone: { roleLabel: "IP Phone", osLabel: "VoIP Endpoint Console", accent: "#059669" },
};

/** Classifies an engine Dev into a recognisable real-world hardware silhouette */
export function classifyHardware(dev: Dev): HardwareMeta {
  const name = `${dev.id} ${dev.hostname}`.toUpperCase();

  if (dev.kind === "router") {
    const looksLikeFirewall =
      /\b(FW|FIREWALL|ASA|NGFW|SEC-GW)\b/.test(name) ||
      Boolean(dev.acls && Object.keys(dev.acls).length > 0) ||
      Boolean(dev.crypto && (dev.crypto.maps.length > 0 || dev.crypto.policies.length > 0));
    const role: HardwareRole = looksLikeFirewall ? "firewall" : "router";
    return { role, ...ROLE_META[role] };
  }

  if (dev.kind === "switch") {
    return { role: "switch", ...ROLE_META.switch };
  }

  // Endpoints (kind === "vpc")
  if (/(PRN|PRINT)/.test(name)) return { role: "printer", ...ROLE_META.printer };
  if (/(SCN|SCAN)/.test(name)) return { role: "scanner", ...ROLE_META.scanner };
  if (/(PHN|PHONE|VOIP)/.test(name)) return { role: "phone", ...ROLE_META.phone };
  if (/(SRV|SERVER|APPS|ERP|WMS|DC-SRV|DNS|WEB|DB|HOST-SRV)/.test(name))
    return { role: "server", ...ROLE_META.server };
  if (/(-LT|LT-|LAPTOP|NEWHIRE|BOOK)/.test(name)) return { role: "laptop", ...ROLE_META.laptop };

  return { role: "pc", ...ROLE_META.pc };
}

/** Computes aggregate carrier status for one device without spoiling hidden config faults */
export function deviceLinkStatus(state: State, dev: Dev): LinkStatus {
  let st: LinkStatus = "up";
  for (const l of state.links) {
    if (l.a[0] === dev.id || l.b[0] === dev.id) {
      st = worse(st, linkStatus(state, l));
    }
  }
  // An unaddressed endpoint (e.g. waiting for DHCP or static IP) is observable as "wait"
  if (dev.kind === "vpc" && !dev.ifaces.eth0?.ip) {
    st = worse(st, "wait");
  }
  return st;
}

/** Neutral observable subtitle for a device card in the Room scene (never reveals root cause) */
export function deviceSubtitle(state: State, dev: Dev): { primary: string; secondary?: string; dirty: boolean } {
  const dirty = isDirty(dev);

  if (dev.kind === "vpc") {
    const eth = dev.ifaces.eth0;
    if (eth?.ip && eth.mask) {
      return {
        primary: `${eth.ip}/${maskLen(eth.mask)}`,
        secondary: dev.gw ? `GW ${dev.gw}` : undefined,
        dirty,
      };
    }
    return { primary: "No IP address", dirty };
  }

  if (dev.kind === "router") {
    const activeIps = Object.entries(dev.ifaces)
      .filter(([n, i]) => i.ip && i.mask && !n.startsWith("Loopback") && !i.shut)
      .map(([, i]) => `${i.ip}/${maskLen(i.mask!)}`);
    return {
      primary: activeIps[0] ?? "Interfaces down",
      secondary: activeIps.length > 1 ? `+${activeIps.length - 1} more` : undefined,
      dirty,
    };
  }

  // Switch: show physical connected count & VLAN count neutrally
  const phys = Object.keys(dev.ifaces).filter(
    (n) => !n.startsWith("Vlan") && !n.startsWith("Loopback") && !n.startsWith("Port-channel"),
  );
  const connected = state.links.filter((l) => l.a[0] === dev.id || l.b[0] === dev.id).length;
  return {
    primary: `${connected}/${phys.length} ports patched`,
    secondary: dev.l3 ? "L3 Switch" : "L2 Switch",
    dirty,
  };
}

export type RoomTheme = "server-room" | "warehouse" | "office" | "guest-wifi";

export function roomThemeFor(deptId?: string): RoomTheme {
  if (!deptId) return "office";
  if (deptId.endsWith("-it")) return "server-room";
  if (deptId.endsWith("-wh")) return "warehouse";
  if (deptId.endsWith("-wifi")) return "guest-wifi";
  return "office";
}
