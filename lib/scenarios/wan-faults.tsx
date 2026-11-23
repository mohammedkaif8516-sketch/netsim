"use client";

import type { ReactNode } from "react";
import Router from "@/lib/engine/Router";
import VPC from "@/lib/engine/VPC";
import { Cable, ifUp, type Dev } from "@/lib/engine/netsim";
import { M24, M30, addRoute, hasRoute, hostIp, reaches, setIf } from "./helpers";
import type { Scenario } from "./types";

const SITES = { "AUS-R": "aus-it", "AUS-PC": "aus-it", "MUC-R": "muc-it", "MUC-PC": "muc-it", "BLR-R": "blr-it", "BLR-PC": "blr-it" };

/** three site routers, one PC each. LANs 10.100.1/2/3.0/24, WANs 172.20.1/2/3.0/30. `direct` adds the Austin–Bengaluru circuit. */
function Wan({ direct, aus, muc, blr, extra }: { direct: boolean; aus: (d: Dev) => void; muc: (d: Dev) => void; blr: (d: Dev) => void; extra?: ReactNode }) {
  return (
    <>
      <Cable a="AUS-R:Ethernet0/1" b="MUC-R:Ethernet0/1" />
      <Cable a="MUC-R:Ethernet0/2" b="BLR-R:Ethernet0/1" />
      {direct && <Cable a="AUS-R:Ethernet0/2" b="BLR-R:Ethernet0/2" />}
      <Cable a="AUS-R:Ethernet0/0" b="AUS-PC:eth0" />
      <Cable a="MUC-R:Ethernet0/0" b="MUC-PC:eth0" />
      <Cable a="BLR-R:Ethernet0/0" b="BLR-PC:eth0" />
      <Router id="AUS-R" label="AUS-R" x={110} y={90} init={(d) => { setIf(d, "Ethernet0/0", "10.100.1.1", M24); setIf(d, "Ethernet0/1", "172.20.1.1", M30); if (direct) setIf(d, "Ethernet0/2", "172.20.3.1", M30); aus(d); }} />
      <Router id="MUC-R" label="MUC-R" x={420} y={250} init={(d) => { setIf(d, "Ethernet0/0", "10.100.2.1", M24); setIf(d, "Ethernet0/1", "172.20.1.2", M30); setIf(d, "Ethernet0/2", "172.20.2.1", M30); muc(d); }} />
      <Router id="BLR-R" label="BLR-R" x={730} y={90} init={(d) => { setIf(d, "Ethernet0/0", "10.100.3.1", M24); setIf(d, "Ethernet0/1", "172.20.2.2", M30); if (direct) setIf(d, "Ethernet0/2", "172.20.3.2", M30); blr(d); }} />
      <VPC id="AUS-PC" label="AUS-PC" x={110} y={270} init={(d) => hostIp(d, "10.100.1.10", M24, "10.100.1.1")} />
      <VPC id="MUC-PC" label="MUC-PC" x={420} y={390} init={(d) => hostIp(d, "10.100.2.10", M24, "10.100.2.1")} />
      <VPC id="BLR-PC" label="BLR-PC" x={730} y={270} init={(d) => hostIp(d, "10.100.3.10", M24, "10.100.3.1")} />
      {extra}
    </>
  );
}

const AUS_LAN = "10.100.1.10", MUC_LAN = "10.100.2.10", BLR_LAN = "10.100.3.10";

/* INC-2796: the direct Austin–Bengaluru circuit was left shut after maintenance. Fix: no shutdown */
export const wanLinkShut: Scenario = {
  id: "wan-link-shut",
  title: "WAN circuit left shut",
  canvas: { title: "Austin · Munich · Bengaluru WAN", width: 840, height: 440 },
  sites: SITES,
  Topology: () => (
    <Wan direct
      aus={(d) => {
        addRoute(d, "10.100.2.0", M24, "172.20.1.2");
        addRoute(d, "10.100.3.0", M24, "172.20.3.2");
        d.ifaces["Ethernet0/2"].shut = true; // ← the fault
      }}
      muc={(d) => { addRoute(d, "10.100.1.0", M24, "172.20.1.1"); addRoute(d, "10.100.3.0", M24, "172.20.2.2"); }}
      blr={(d) => { addRoute(d, "10.100.1.0", M24, "172.20.3.1"); addRoute(d, "10.100.2.0", M24, "172.20.2.1"); }} />
  ),
  checks: [
    { id: "muc", label: "Confirm Austin and Munich can still reach each other", test: (s) => reaches(s, "AUS-PC", MUC_LAN) },
    { id: "link", label: "Check the Austin to Bengaluru circuit is up at both ends", test: (s) => ifUp(s, "AUS-R", "Ethernet0/2") && ifUp(s, "BLR-R", "Ethernet0/2") },
    { id: "blr", label: "Confirm Bengaluru can reach Austin", test: (s) => reaches(s, "BLR-PC", AUS_LAN) },
  ],
  suggested: [{ where: "AUS-PC", commands: ["ping 10.100.3.10", "trace 10.100.3.10"] }, { where: "AUS-R", commands: ["show ip interface brief", "show ip route"] }],
  hints: [
    "Munich is fine with both sites, so the problem is on the direct Austin to Bengaluru path. Start with the physical link.",
    "On AUS-R run `show ip interface brief`. What does the status of Ethernet0/2 say?",
    "Someone shut the port during maintenance. On AUS-R: `interface Ethernet0/2`, then `no shutdown`.",
  ],
  xp: 200,
};

/* INC-2794: Munich (the hub) sends Bengaluru traffic back to Austin: a routing loop. Fix: correct next hop */
export const wanLoop: Scenario = {
  id: "wan-loop",
  title: "Routing loop between sites",
  canvas: { title: "Hub-and-spoke WAN via Munich", width: 840, height: 440 },
  sites: SITES,
  Topology: () => (
    <Wan direct={false}
      aus={(d) => { addRoute(d, "10.100.2.0", M24, "172.20.1.2"); addRoute(d, "10.100.3.0", M24, "172.20.1.2"); }}
      muc={(d) => {
        addRoute(d, "10.100.1.0", M24, "172.20.1.1");
        addRoute(d, "10.100.3.0", M24, "172.20.1.1"); // ← the fault: should be 172.20.2.2 (BLR-R)
      }}
      blr={(d) => { addRoute(d, "10.100.1.0", M24, "172.20.2.1"); addRoute(d, "10.100.2.0", M24, "172.20.2.1"); }} />
  ),
  checks: [
    { id: "muc", label: "Confirm Austin and Munich can reach each other", test: (s) => reaches(s, "AUS-PC", MUC_LAN) },
    { id: "route", label: "Make Munich forward Bengaluru traffic to BLR-R (172.20.2.2)", test: (s) => hasRoute(s, "MUC-R", "10.100.3.0", 24, "172.20.2.2") },
    { id: "blr", label: "Confirm Austin can reach Bengaluru through Munich", test: (s) => reaches(s, "AUS-PC", BLR_LAN) },
  ],
  suggested: [{ where: "AUS-PC", commands: ["ping 10.100.3.10", "trace 10.100.3.10"] }, { where: "MUC-R", commands: ["show ip route"] }],
  hints: [
    "Austin reaches Munich but not Bengaluru. Run `trace 10.100.3.10` on AUS-PC and look at the hops: do any repeat?",
    "Austin sends Bengaluru traffic to Munich, as designed. Check where MUC-R sends it next with `show ip route`.",
    "MUC-R points 10.100.3.0/24 back at Austin. Remove that route, then add it via 172.20.2.2 (BLR-R).",
  ],
  xp: 200,
};