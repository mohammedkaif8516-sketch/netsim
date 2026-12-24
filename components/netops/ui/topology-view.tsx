"use client";

import { useSyncExternalStore } from "react";
import { AlertOctagon, ArrowRight, CheckCircle2, Clock3 } from "lucide-react";
import type { Store } from "@/lib/engine/netsim";
import type { Scenario } from "@/lib/scenarios/types";
import { placeOf } from "@/lib/data/world";
import { useGame } from "@/lib/state/game-store";
import { TopologySvg } from "./topology-svg";

interface Props {
  store: Store;
  ticketId: string;
  scenario?: Scenario;
  results: boolean[];
}

/** The "Schematic" toggle: light-themed live engineering diagram of the selected ticket's lab. */
export function TopologyView({ store, ticketId, scenario, results }: Props) {
  const s = useSyncExternalStore(store.subscribe, store.get, store.get);
  const setView = useGame((g) => g.setView);
  const open = () => setView("lab");

  if (!scenario) {
    return <div className="topo-empty">No lab is attached to {ticketId} yet, so there is no schematic to show.</div>;
  }
  if (!Object.keys(s.devs).length) {
    return <div className="topo-empty">Starting the lab…</div>;
  }

  const passed = results.filter(Boolean).length;
  const siteName = (id: string) => {
    const d = scenario.sites?.[id];
    return d ? placeOf(d).city.name : undefined;
  };

  return (
    <div className="topo-wrap">
      <div className="topo-bar">
        <span className="topo-title">
          <b>{scenario.canvas.title}</b> · live schematic
        </span>
        <span className="topo-legend" aria-label="Link status legend">
          <span>
            <CheckCircle2 size={13} className="ico-up" aria-hidden="true" /> Up
          </span>
          <span>
            <AlertOctagon size={13} className="ico-down" aria-hidden="true" /> Down
          </span>
          <span>
            <Clock3 size={13} className="ico-wait" aria-hidden="true" /> Waiting
          </span>
        </span>
        <span className={`topo-checks ${passed === results.length && results.length > 0 ? "all-done" : ""}`}>
          {passed}/{results.length} checks
        </span>
        <button type="button" className="quiet-button" onClick={open}>
          Open Room Lab <ArrowRight size={13} aria-hidden="true" />
        </button>
      </div>
      <div className="topo-svg">
        <TopologySvg
          state={s}
          tag={scenario.sites ? siteName : undefined}
          onDevice={open}
          label={`Schematic of ${scenario.canvas.title}`}
        />
      </div>
    </div>
  );
}
