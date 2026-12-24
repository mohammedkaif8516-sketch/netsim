/**
 * traffic-model.ts — Engine-derived live traffic analyzer & neutral link inspector.
 *
 * Strictly read-only against lib/engine/netsim (passes dummy fx=[] and never mutates State).
 * Separates 100% engine-verified traffic ("simulated") from gated ambient visualization ("illustrative"),
 * and never exposes hidden root-cause diagnoses in the UI.
 */
import {
  findIf,
  getDyn,
  ifUp,
  isL3,
  l2domain,
  maskLen,
  operMode,
  probe,
  route,
  shortIf,
  type Dev,
  type Link,
  type State,
} from "@/lib/engine/netsim";
import { endStatus, linkStatus, type LinkStatus } from "@/lib/state/net-status";

export type TrafficType = "dhcp" | "dns" | "icmp" | "routing" | "app";
export type TrafficSource = "simulated" | "illustrative";
export type FlowDirection = "a2b" | "b2a" | "both";
export type FlowBehavior = "flow" | "stop-mid" | "bounce-end" | "loop";

export interface TrafficMeta {
  type: TrafficType;
  label: string;
  shortLabel: string;
  color: string;
  bg: string;
  shape: "diamond" | "triangle" | "circle" | "square" | "pill";
  defaultSource: TrafficSource;
  description: string;
}

export const TRAFFIC_META: Record<TrafficType, TrafficMeta> = {
  icmp: {
    type: "icmp",
    label: "ICMP (Ping / Reachability)",
    shortLabel: "ICMP",
    color: "#0d9488",
    bg: "#ccfbf1",
    shape: "circle",
    defaultSource: "simulated",
    description: "Derived directly from the simulator's route() & probe() engine.",
  },
  dhcp: {
    type: "dhcp",
    label: "DHCP (Leasing)",
    shortLabel: "DHCP",
    color: "#d97706",
    bg: "#fef3c7",
    shape: "diamond",
    defaultSource: "simulated",
    description: "Derived from host IP lease status and configured router DHCP pools.",
  },
  routing: {
    type: "routing",
    label: "Routing / Control",
    shortLabel: "Routing",
    color: "#4f46e5",
    bg: "#e0e7ff",
    shape: "square",
    defaultSource: "simulated",
    description: "Active only when OSPF, EIGRP, RIP, or VTP is configured on a link.",
  },
  dns: {
    type: "dns",
    label: "DNS Queries",
    shortLabel: "DNS",
    color: "#7c3aed",
    bg: "#ede9fe",
    shape: "triangle",
    defaultSource: "illustrative",
    description: "Illustrative ambient queries; only flows where real gateway reachability succeeds.",
  },
  app: {
    type: "app",
    label: "Application Data",
    shortLabel: "App Data",
    color: "#2563eb",
    bg: "#dbeafe",
    shape: "pill",
    defaultSource: "illustrative",
    description: "Illustrative client↔server sessions; strictly gated on real engine probe() reachability.",
  },
};

export const TRAFFIC_ORDER: TrafficType[] = ["icmp", "dhcp", "routing", "dns", "app"];

export interface LinkFlow {
  id: string;
  linkIndex: number;
  type: TrafficType;
  source: TrafficSource;
  direction: FlowDirection;
  behavior: FlowBehavior;
  /** Human-readable neutral summary shown inside the Link Inspector */
  summary: string;
  /** Speed duration in seconds */
  durSec: number;
}

export interface EndpointDetail {
  devId: string;
  hostname: string;
  kind: Dev["kind"];
  iface: string;
  shortIface: string;
  status: LinkStatus;
  adminShut: boolean;
  ipCidr?: string;
  l2Mode?: string;
  vlanSummary?: string;
}

export interface LinkInspection {
  linkIndex: number;
  status: LinkStatus;
  a: EndpointDetail;
  b: EndpointDetail;
  vlansSummary: string;
  protocols: string[];
  flows: LinkFlow[];
}

export interface TrafficAnalysis {
  /** Flows indexed by physical link index */
  byLink: Record<number, LinkFlow[]>;
  /** All flows across the room */
  allFlows: LinkFlow[];
  /** Which traffic types are currently present in this scene */
  presentTypes: Set<TrafficType>;
  /** True if any active exchange is failing/dropping/looping */
  hasFailures: boolean;
}

/* ───────── Helpers ───────── */

function findLinkBetween(state: State, u: string, v: string): { idx: number; dir: "a2b" | "b2a" } | null {
  for (let i = 0; i < state.links.length; i++) {
    const l = state.links[i];
    if (l.a[0] === u && l.b[0] === v) return { idx: i, dir: "a2b" };
    if (l.b[0] === u && l.a[0] === v) return { idx: i, dir: "b2a" };
  }
  return null;
}

/**
 * Expands a single L3 hop (u -> v) into physical cable segments (idx + direction),
 * traversing any intermediate switches via BFS over physical links.
 */
function expandPhysicalPath(
  state: State,
  u: string,
  v: string,
): { idx: number; dir: "a2b" | "b2a" }[] {
  const direct = findLinkBetween(state, u, v);
  if (direct) return [direct];

  // BFS across intermediate switches
  const queue: { id: string; segs: { idx: number; dir: "a2b" | "b2a" }[] }[] = [{ id: u, segs: [] }];
  const visited = new Set<string>([u]);

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (let i = 0; i < state.links.length; i++) {
      const l = state.links[i];
      let next: string | null = null;
      let dir: "a2b" | "b2a" = "a2b";
      if (l.a[0] === cur.id) {
        next = l.b[0];
        dir = "a2b";
      } else if (l.b[0] === cur.id) {
        next = l.a[0];
        dir = "b2a";
      }
      if (!next || visited.has(next)) continue;

      const segs = [...cur.segs, { idx: i, dir }];
      if (next === v) return segs;

      // Only traverse through intermediate switches
      if (state.devs[next]?.kind === "switch" && linkStatus(state, l) === "up") {
        visited.add(next);
        queue.push({ id: next, segs });
      }
    }
  }
  return [];
}

/** Returns the first physical link attached to a host/device (used when a packet fails right at the edge) */
function firstLinkOf(state: State, devId: string, ifaceHint?: string): { idx: number; dir: "a2b" | "b2a" } | null {
  for (let i = 0; i < state.links.length; i++) {
    const l = state.links[i];
    if (l.a[0] === devId && (!ifaceHint || l.a[1] === ifaceHint)) return { idx: i, dir: "a2b" };
    if (l.b[0] === devId && (!ifaceHint || l.b[1] === ifaceHint)) return { idx: i, dir: "b2a" };
  }
  for (let i = 0; i < state.links.length; i++) {
    const l = state.links[i];
    if (l.a[0] === devId) return { idx: i, dir: "a2b" };
    if (l.b[0] === devId) return { idx: i, dir: "b2a" };
  }
  return null;
}

function isServerLike(d: Dev): boolean {
  const n = `${d.id} ${d.hostname}`.toUpperCase();
  return d.kind === "vpc" && /(SRV|SERVER|APPS|ERP|WMS|DC-SRV|PRN|PRINT|WEB|DB)/.test(n);
}

/** Picks realistic communication targets for a host from devices actually present in the lab */
function pickTargetsForHost(state: State, host: Dev): { ip: string; label: string; isApp: boolean }[] {
  const targets: { ip: string; label: string; isApp: boolean }[] = [];
  const allDevs = Object.values(state.devs);

  // 1. Server / printer targets present in the topology
  for (const other of allDevs) {
    if (other.id === host.id || other.kind !== "vpc") continue;
    const ip = other.ifaces.eth0?.ip;
    if (!ip) continue;
    if (isServerLike(other)) {
      targets.push({ ip, label: other.hostname, isApp: true });
    }
  }

  // 2. If multi-site (e.g. AUS-PC / MUC-PC / BLR-PC) or no dedicated server, pair with another remote host
  if (targets.length === 0) {
    for (const other of allDevs) {
      if (other.id === host.id || other.kind !== "vpc") continue;
      const ip = other.ifaces.eth0?.ip;
      if (!ip) continue;
      targets.push({ ip, label: other.hostname, isApp: true });
      break;
    }
  }

  // 3. Default gateway check (always relevant for ICMP reachability)
  if (host.gw && !targets.some((t) => t.ip === host.gw)) {
    targets.push({ ip: host.gw, label: `gateway ${host.gw}`, isApp: false });
  }

  return targets.slice(0, 2);
}

/**
 * Analyzes the live simulator State and produces truthful per-link traffic flows.
 */
export function analyzeTraffic(state: State): TrafficAnalysis {
  const byLink: Record<number, LinkFlow[]> = {};
  const allFlows: LinkFlow[] = [];
  const presentTypes = new Set<TrafficType>();
  let hasFailures = false;

  const pushFlow = (f: Omit<LinkFlow, "id">) => {
    const list = (byLink[f.linkIndex] ??= []);
    // Deduplicate same traffic type + behavior on a link (merge opposite directions into "both")
    const existing = list.find((x) => x.type === f.type && x.behavior === f.behavior);
    if (existing) {
      if (existing.direction !== f.direction) existing.direction = "both";
      return;
    }
    const flow: LinkFlow = { ...f, id: `${f.linkIndex}-${f.type}-${list.length}` };
    list.push(flow);
    allFlows.push(flow);
    presentTypes.add(f.type);
    if (f.behavior !== "flow") hasFailures = true;
  };

  const devs = Object.values(state.devs);
  const vpcs = devs.filter((d) => d.kind === "vpc");
  const routers = devs.filter((d) => isL3(d));
  const hasAnyDhcpRouter = routers.some((r) => !!r.dhcp && Object.keys(r.dhcp.pools).length > 0);

  // 1. Physical carrier-down links: explicitly show blocked carrier attempts on down links
  for (let i = 0; i < state.links.length; i++) {
    const l = state.links[i];
    const st = linkStatus(state, l);
    if (st === "down") {
      const aUp = !state.devs[l.a[0]]?.ifaces[l.a[1]]?.shut;
      const bUp = !state.devs[l.b[0]]?.ifaces[l.b[1]]?.shut;
      const dir: FlowDirection = aUp && !bUp ? "a2b" : bUp && !aUp ? "b2a" : "both";
      pushFlow({
        linkIndex: i,
        type: "icmp",
        source: "simulated",
        direction: dir,
        behavior: "stop-mid",
        summary: "Carrier down — frames cannot cross this cable",
        durSec: 2.2,
      });
    }
  }

  // 2. DHCP traffic (Engine-derived from host IP status + router DHCP pools)
  for (const host of vpcs) {
    const ip = host.ifaces.eth0?.ip;
    const edge = firstLinkOf(state, host.id);
    if (!edge) continue;
    const edgeSt = linkStatus(state, state.links[edge.idx]);

    if (!ip) {
      // Unaddressed host: broadcasting DHCP Discover (stops/bounces if no lease acquired)
      pushFlow({
        linkIndex: edge.idx,
        type: "dhcp",
        source: "simulated",
        direction: edge.dir,
        behavior: edgeSt === "down" ? "stop-mid" : "bounce-end",
        summary: `${host.hostname} broadcasting DHCP Discover (no address leased)`,
        durSec: 2.3,
      });
      // If connected through a switch to a router, also show Discover reaching the switch->router uplink if L2 up
      const l = state.links[edge.idx];
      const peerId = l.a[0] === host.id ? l.b[0] : l.a[0];
      if (state.devs[peerId]?.kind === "switch" && edgeSt === "up") {
        for (const r of routers) {
          if (!r.dhcp) continue;
          const upSegs = expandPhysicalPath(state, peerId, r.id);
          for (const seg of upSegs) {
            const sst = linkStatus(state, state.links[seg.idx]);
            pushFlow({
              linkIndex: seg.idx,
              type: "dhcp",
              source: "simulated",
              direction: seg.dir,
              behavior: sst === "down" ? "stop-mid" : "bounce-end",
              summary: `DHCP Discover from ${host.hostname} awaiting server offer`,
              durSec: 2.5,
            });
          }
        }
      }
    } else if (hasAnyDhcpRouter && edgeSt === "up") {
      // Leased host with a DHCP server in the topology: gentle periodic lease renewal check
      const dhcpRouter = routers.find((r) => !!r.dhcp && !r.dhcp.off);
      if (dhcpRouter) {
        const segs = expandPhysicalPath(state, host.id, dhcpRouter.id);
        const canReachGw = host.gw ? probe(state, host.id, host.gw, []).kind === "reply" : false;
        if (canReachGw && segs.length > 0) {
          for (const seg of segs) {
            pushFlow({
              linkIndex: seg.idx,
              type: "dhcp",
              source: "simulated",
              direction: "both",
              behavior: "flow",
              summary: `DHCP lease active for ${host.hostname} (${ip})`,
              durSec: 3.6,
            });
          }
        }
      }
    }
  }

  // 3. ICMP & Gated Illustrative App/DNS flows (Engine-derived via route() & probe())
  for (const host of vpcs) {
    if (!host.ifaces.eth0?.ip) continue;
    const targets = pickTargetsForHost(state, host);

    for (const target of targets) {
      const tr = route(state, host.id, target.ip, 16, []);
      const pr = probe(state, host.id, target.ip, []);

      // Expand every L3 hop in tr.hops into physical links
      const forwardSegs: { idx: number; dir: "a2b" | "b2a" }[] = [];
      for (let h = 0; h < tr.hops.length - 1; h++) {
        const segs = expandPhysicalPath(state, tr.hops[h], tr.hops[h + 1]);
        forwardSegs.push(...segs);
      }

      if (pr.kind === "reply" && forwardSegs.length > 0) {
        // Real end-to-end reachability confirmed by engine!
        for (const seg of forwardSegs) {
          pushFlow({
            linkIndex: seg.idx,
            type: "icmp",
            source: "simulated",
            direction: "both",
            behavior: "flow",
            summary: `ICMP echo & reply: ${host.hostname} ↔ ${target.label}`,
            durSec: 2.4,
          });
          if (target.isApp) {
            pushFlow({
              linkIndex: seg.idx,
              type: "app",
              source: "illustrative",
              direction: "both",
              behavior: "flow",
              summary: `Illustrative app session: ${host.hostname} ↔ ${target.label}`,
              durSec: 2.9,
            });
          } else {
            // Gateway reachable -> illustrative DNS lookup flow
            pushFlow({
              linkIndex: seg.idx,
              type: "dns",
              source: "illustrative",
              direction: "both",
              behavior: "flow",
              summary: `Illustrative DNS query via ${target.label}`,
              durSec: 3.2,
            });
          }
        }
      } else if (tr.status === "ttl" && forwardSegs.length > 0) {
        // Routing loop detected by engine (e.g. INC-2794): animate looping ICMP packets on repeated segments!
        const counts = new Map<number, number>();
        for (const seg of forwardSegs) counts.set(seg.idx, (counts.get(seg.idx) ?? 0) + 1);
        for (const seg of forwardSegs) {
          const isLoopSeg = (counts.get(seg.idx) ?? 0) > 1;
          pushFlow({
            linkIndex: seg.idx,
            type: "icmp",
            source: "simulated",
            direction: isLoopSeg ? "both" : seg.dir,
            behavior: isLoopSeg ? "loop" : "flow",
            summary: isLoopSeg
              ? `ICMP packet looping (TTL expired) toward ${target.label}`
              : `ICMP toward ${target.label} entering forwarding loop`,
            durSec: isLoopSeg ? 1.5 : 2.3,
          });
        }
      } else if (tr.status === "ok" && pr.kind === "timeout" && forwardSegs.length > 0) {
        // Forward path reached destination, but reply failed to return (e.g. missing return route / bad dest gateway)
        for (let k = 0; k < forwardSegs.length; k++) {
          const seg = forwardSegs[k];
          const isLast = k === forwardSegs.length - 1;
          pushFlow({
            linkIndex: seg.idx,
            type: "icmp",
            source: "simulated",
            direction: seg.dir,
            behavior: isLast ? "bounce-end" : "flow",
            summary: isLast
              ? `ICMP request reached ${target.label}, reply timed out`
              : `ICMP request forwarded toward ${target.label} (no reply returned)`,
            durSec: 2.5,
          });
        }
      } else {
        // Forward path failed at tr.at (noroute, unreach, noip, acl, drop)
        if (forwardSegs.length > 0) {
          for (let k = 0; k < forwardSegs.length; k++) {
            const seg = forwardSegs[k];
            const isLast = k === forwardSegs.length - 1;
            pushFlow({
              linkIndex: seg.idx,
              type: "icmp",
              source: "simulated",
              direction: seg.dir,
              behavior: isLast ? "bounce-end" : "flow",
              summary: isLast
                ? `ICMP to ${target.label} stopped at ${state.devs[tr.at]?.hostname ?? tr.at}`
                : `ICMP attempt toward ${target.label}`,
              durSec: 2.4,
            });
          }
        } else {
          // Failed on the very first hop (e.g. L2 VLAN/trunk issue or bad host mask/gateway)
          const edge = firstLinkOf(state, host.id);
          if (edge) {
            const st = linkStatus(state, state.links[edge.idx]);
            pushFlow({
              linkIndex: edge.idx,
              type: "icmp",
              source: "simulated",
              direction: edge.dir,
              behavior: st === "down" ? "stop-mid" : "bounce-end",
              summary: `${host.hostname} cannot reach ${target.label} (${pr.kind})`,
              durSec: 2.3,
            });
          }
        }
      }
    }
  }

  // 4. Routing & Control-Plane Updates (Strictly engine-derived: OSPF / EIGRP / RIP / VTP)
  const dyn = getDyn(state);
  for (let i = 0; i < state.links.length; i++) {
    const l = state.links[i];
    if (linkStatus(state, l) !== "up") continue;
    const da = state.devs[l.a[0]];
    const db = state.devs[l.b[0]];
    if (!da || !db) continue;

    // Dynamic routing adjacencies between routers
    const ospfAdj =
      (dyn.ospfNbrs[da.id]?.some((n) => n.iface === l.a[1]) ?? false) ||
      (dyn.ospfNbrs[db.id]?.some((n) => n.iface === l.b[1]) ?? false);
    const eigrpAdj =
      (dyn.eigrpNbrs[da.id]?.some((n) => n.iface === l.a[1]) ?? false) ||
      (dyn.eigrpNbrs[db.id]?.some((n) => n.iface === l.b[1]) ?? false);
    const ripActive = Boolean(da.rip && db.rip);

    if (ospfAdj || eigrpAdj || ripActive) {
      const proto = ospfAdj ? "OSPF" : eigrpAdj ? "EIGRP" : "RIP";
      pushFlow({
        linkIndex: i,
        type: "routing",
        source: "simulated",
        direction: "both",
        behavior: "flow",
        summary: `${proto} hello & routing updates active`,
        durSec: 3.1,
      });
    }

    // VTP control frames on switch-to-switch trunks when VTP is configured
    if (da.kind === "switch" && db.kind === "switch" && (da.vtp || db.vtp)) {
      const trunking = operMode(state, da.id, l.a[1]) === "trunk" && operMode(state, db.id, l.b[1]) === "trunk";
      if (trunking) {
        const synced = da.vtp?.domain && db.vtp?.domain && da.vtp.domain === db.vtp.domain;
        const fromA = da.vtp?.mode === "server";
        pushFlow({
          linkIndex: i,
          type: "routing",
          source: "simulated",
          direction: synced ? "both" : fromA ? "a2b" : "b2a",
          behavior: synced ? "flow" : "bounce-end",
          summary: synced ? "VTP summary advertisements active" : "VTP advertisements sent across trunk",
          durSec: 3.0,
        });
      }
    }
  }

  return { byLink, allFlows, presentTypes, hasFailures };
}

/* ───────── Neutral Link Inspector Builder (Zero Root-Cause Spoilers) ───────── */

function describeEndpoint(state: State, devId: string, rawPort: string): EndpointDetail {
  const dev = state.devs[devId];
  const ifaceName = findIf(dev, rawPort) ?? rawPort;
  const iface = dev?.ifaces[ifaceName];
  const st = endStatus(state, devId, ifaceName);

  let ipCidr: string | undefined;
  if (iface?.ip && iface?.mask) {
    ipCidr = `${iface.ip}/${maskLen(iface.mask)}`;
  } else if (dev?.kind === "router") {
    // Check for dot1q sub-interfaces on this physical port
    const subs = Object.entries(dev.ifaces).filter(([n]) => n.startsWith(ifaceName + "."));
    if (subs.length > 0) {
      ipCidr = `${subs.length} sub-interface${subs.length === 1 ? "" : "s"}`;
    }
  }

  let l2Mode: string | undefined;
  let vlanSummary: string | undefined;
  if (dev?.kind === "switch" && iface) {
    if ((iface as { routed?: boolean }).routed) {
      l2Mode = "Routed (L3)";
    } else {
      const op = operMode(state, devId, ifaceName);
      if (op === "trunk") {
        l2Mode = "802.1Q Trunk";
        const allowed = !iface.allowed || iface.allowed === "all" ? "1-4094" : iface.allowed;
        vlanSummary = `Native ${iface.native ?? 1} · Allowed ${allowed}`;
      } else {
        l2Mode = "Access";
        vlanSummary = `VLAN ${iface.vlan ?? 1}`;
      }
    }
  } else if (dev?.kind === "router") {
    const subs = Object.entries(dev.ifaces).filter(([n]) => n.startsWith(ifaceName + "."));
    if (subs.length > 0) {
      l2Mode = "Router-on-a-stick";
      const tags = subs.map(([, subIf]) => subIf.enc).filter((x): x is number => typeof x === "number");
      vlanSummary = tags.length ? `dot1q tags: ${tags.join(", ")}` : "Sub-interfaces";
    } else {
      l2Mode = "Routed (L3)";
    }
  } else {
    l2Mode = "Host NIC";
  }

  return {
    devId,
    hostname: dev?.hostname ?? devId,
    kind: dev?.kind ?? "vpc",
    iface: ifaceName,
    shortIface: shortIf(ifaceName),
    status: st,
    adminShut: !!iface?.shut,
    ipCidr,
    l2Mode,
    vlanSummary,
  };
}

/**
 * Inspects one physical link neutrally (endpoints, carrier status, interfaces, VLANs, protocols, flows).
 * Never flags or diagnoses config faults so the player still performs troubleshooting themselves.
 */
export function inspectLink(state: State, linkIndex: number, flows: LinkFlow[]): LinkInspection | null {
  const link: Link | undefined = state.links[linkIndex];
  if (!link) return null;

  const a = describeEndpoint(state, link.a[0], link.a[1]);
  const b = describeEndpoint(state, link.b[0], link.b[1]);
  const status = linkStatus(state, link);

  const da = state.devs[link.a[0]];
  const db = state.devs[link.b[0]];

  // Combine neutral VLAN summary
  const vlanParts: string[] = [];
  if (a.vlanSummary) vlanParts.push(`${a.hostname}: ${a.vlanSummary}`);
  if (b.vlanSummary) vlanParts.push(`${b.hostname}: ${b.vlanSummary}`);
  const vlansSummary = vlanParts.length ? vlanParts.join(" · ") : "Untagged Ethernet";

  // Neutral protocol inventory derived from live interface & device capabilities
  const protos = new Set<string>(["Ethernet"]);
  if (a.l2Mode?.includes("Trunk") || b.l2Mode?.includes("Trunk") || a.l2Mode === "Router-on-a-stick" || b.l2Mode === "Router-on-a-stick") {
    protos.add("802.1Q");
  }
  if (status === "up") {
    protos.add("ARP");
    if (a.ipCidr || b.ipCidr || da?.kind === "router" || db?.kind === "router") protos.add("IPv4");
  }
  for (const f of flows) {
    if (f.type === "icmp") protos.add("ICMP");
    if (f.type === "dhcp") protos.add("DHCP");
    if (f.type === "dns") protos.add("DNS (illustrative)");
    if (f.type === "app") protos.add("App / TCP (illustrative)");
    if (f.type === "routing") {
      if (da?.ospf || db?.ospf) protos.add("OSPF");
      else if (da?.eigrp || db?.eigrp) protos.add("EIGRP");
      else if (da?.rip || db?.rip) protos.add("RIP");
      else if (da?.vtp || db?.vtp) protos.add("VTP");
    }
  }
  if (da?.ifaces[a.iface]?.fhrp || db?.ifaces[b.iface]?.fhrp) {
    protos.add((da?.ifaces[a.iface]?.fhrp?.proto ?? db?.ifaces[b.iface]?.fhrp?.proto ?? "hsrp").toUpperCase());
  }
  if (da?.ifaces[a.iface]?.cmap || db?.ifaces[b.iface]?.cmap) protos.add("IPsec");

  // Also ensure l2domain is referenced cleanly if needed for future checks
  void l2domain;
  void ifUp;

  return {
    linkIndex,
    status,
    a,
    b,
    vlansSummary,
    protocols: [...protos],
    flows,
  };
}
