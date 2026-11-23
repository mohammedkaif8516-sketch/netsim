"use client";

import { useSyncExternalStore } from "react";
import type { Store } from "@/lib/engine/netsim";
import type { Scenario } from "@/lib/scenarios/types";
import { placeOf } from "@/lib/data/world";
import { useGame } from "@/lib/state/game-store";
import { STATUS_COLOR } from "@/lib/state/net-status";
import { TopologySvg } from "./topology-svg";

interface Props { store: Store; ticketId: string; scenario?: Scenario; results: boolean[] }

/** The "Topology" toggle: the selected ticket's live lab, redrawn after every console command. */
export function TopologyView({ store, ticketId, scenario, results }: Props) {
  const s = useSyncExternalStore(store.subscribe, store.get, store.get);
  const setView = useGame((g) => g.setView);
  const open = () => setView("lab");

  if (!scenario) return <div className="topo-empty">No lab is attached to {ticketId} yet, so there is no topology to show.</div>;
  if (!Object.keys(s.devs).length) return <div className="topo-empty">Starting the lab…</div>;
  const passed = results.filter(Boolean).length;
  const siteName = (id: string) => { const d = scenario.sites?.[id]; return d ? placeOf(d).city.name : undefined; };

  return (
    <div className="topo-wrap">
      <div className="topo-bar">
        <span><b>{scenario.canvas.title}</b> · live</span>
        <span className="topo-legend"><i style={{ background: STATUS_COLOR.up }} />link up <i style={{ background: STATUS_COLOR.down }} />link down <i style={{ background: STATUS_COLOR.wait }} />waiting</span>
        <span className="topo-checks">{passed}/{results.length} checks</span>
        <button className="quiet-button" onClick={open}>Open lab →</button>
      </div>
      <div className="topo-svg"><TopologySvg state={s} tag={scenario.sites ? siteName : undefined} onDevice={open} label={`Topology of ${scenario.canvas.title}`} /></div>
    </div>
  );
}