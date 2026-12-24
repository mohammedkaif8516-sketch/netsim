"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowDownUp,
  CheckCircle2,
  Clock3,
  Info,
  Lock,
  MapPin,
  PanelLeftClose,
  Search,
  ShieldCheck,
  X,
} from "lucide-react";
import { tickets, priorityLabel, type Priority, type Ticket } from "@/lib/data/tickets";
import { locationLabel, placeOf } from "@/lib/data/world";
import { fmtAge, fmtSla } from "@/lib/state/format";
import { secondsLeft, useGame, type Filter, type Sort } from "@/lib/state/game-store";
import { peekSnapshot, useSnapshotVersion } from "@/lib/state/lab-snapshots";
import { scenarioFor } from "@/lib/scenarios";
import { useAcceptedMap } from "@/lib/view/accepted-store";

const SORTS: Sort[] = ["sla", "priority", "age"];
const SORT_LABEL: Record<Sort, string> = { sla: "SLA (soonest first)", priority: "priority", age: "newest first" };

function PriorityIcon({ p }: { p: Priority }) {
  if (p === "P1") return <AlertOctagon size={12} aria-hidden="true" />;
  if (p === "P2") return <AlertTriangle size={12} aria-hidden="true" />;
  return <Info size={12} aria-hidden="true" />;
}

/** words a ticket can be found by: id, priority, subject, category, reporter, place, description, status */
function haystack(t: Ticket, done: boolean, accepted: boolean) {
  const p = placeOf(t.deptId);
  return [
    t.id, t.priority, priorityLabel[t.priority], t.subject, t.category, t.reporter,
    t.description, p.city.name, p.country.name, p.dept.name,
    done ? "resolved closed" : accepted ? "open accepted active" : "open pending unaccepted readonly", t.assignee === "me" ? "mine" : "",
  ].join(" ").toLowerCase();
}

export function TicketQueue({ onCollapse, onAfterSelect }: { onCollapse?: () => void; onAfterSelect?: () => void } = {}) {
  const { selectedId, select, query, setQuery, filter, setFilter, sort, setSort, now, deadlines, resolved } = useGame();
  const accepted = useAcceptedMap();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);

  const left = (t: Ticket) => secondsLeft(deadlines[t.id], now, t.slaSec);

  // how far you got on tickets you started and left: checks are re-run against each saved lab
  const snapVersion = useSnapshotVersion();
  const progress = useMemo(() => {
    const out: Record<string, { passed: number; total: number }> = {};
    for (const t of tickets) {
      const sc = scenarioFor(t), snap = peekSnapshot(t.id);
      if (!sc || !snap || !snap.touched) continue;
      const state = { devs: snap.devs, links: snap.links };
      const results = sc.checks.map((c) => { try { return c.test(state); } catch { return false; } });
      out[t.id] = { passed: results.filter(Boolean).length, total: results.length };
    }
    return out;
  }, [snapVersion]);

  const visible = useMemo(() => {
    // every word you type must match somewhere: "bengaluru p1", "vlan warehouse", "resolved"
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const found = tickets.filter((t) => {
      const done = !!resolved[t.id];
      if (filter === "mine" && t.assignee !== "me") return false;
      if (filter === "resolved" && !done) return false;
      if (!words.length) return true;
      const hay = haystack(t, done, !!accepted[t.id]);
      return words.every((w) => hay.includes(w));
    });
    const secs = (t: Ticket) => secondsLeft(deadlines[t.id], now, t.slaSec);
    return found.sort((a, b) => {
      const ra = resolved[a.id] ? 1 : 0, rb = resolved[b.id] ? 1 : 0;
      if (ra !== rb) return ra - rb; // resolved sink to the bottom
      if (sort === "priority") return a.priority.localeCompare(b.priority) || secs(a) - secs(b);
      if (sort === "age") return a.ageMin - b.ageMin;
      return secs(a) - secs(b);
    });
  }, [query, filter, sort, now, deadlines, resolved, accepted]);

  // keep the selected ticket in view when it changes from somewhere else (e.g. the map)
  useEffect(() => { list.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView?.({ block: "nearest" }); }, [selectedId]);

  const mine = tickets.filter((t) => t.assignee === "me").length;
  const doneCount = Object.keys(resolved).length;
  const open = tickets.length - doneCount;
  const chip = (f: Filter, label: string, n: number) => (
    <button className={`filter-chip ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)} aria-pressed={filter === f}>
      {label} <span>{n}</span>
    </button>
  );

  return (
    <aside className="queue-panel" aria-label="Ticket queue">
      <div className="panel-heading">
        <div>
          <p className="eyebrow">Live Incidents</p>
          <h2>Ticket queue <span className="count-pill">{open} open</span></h2>
        </div>
        {onCollapse && (
          <button className="icon-button" aria-label="Collapse ticket queue" title="Collapse queue" onClick={onCollapse}>
            <PanelLeftClose />
          </button>
        )}
      </div>

      <div className="queue-searchbar">
        <Search size={14} aria-hidden="true" />
        <input
          ref={input}
          type="search"
          value={query}
          placeholder="Search id, city, topic…"
          aria-label="Search tickets"
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Escape") setQuery(""); }}
        />
        {query && (
          <button className="queue-clear" aria-label="Clear search" onClick={() => { setQuery(""); input.current?.focus(); }}>
            <X size={12} />
          </button>
        )}
      </div>

      <div className="queue-controls">
        {chip("all", "All", tickets.length)}
        {chip("mine", "Mine", mine)}
        {chip("resolved", "Done", doneCount)}
        <button
          className="icon-button sort-button"
          aria-label={`Sorted by ${SORT_LABEL[sort]}. Click to change`}
          title={`Sorted by ${SORT_LABEL[sort]}`}
          onClick={() => setSort(SORTS[(SORTS.indexOf(sort) + 1) % SORTS.length])}
        >
          <ArrowDownUp />
        </button>
      </div>

      {(query || filter !== "all") && (
        <div className="queue-count" role="status">
          {visible.length} of {tickets.length} tickets{query && <> matching &ldquo;{query}&rdquo;</>}
        </div>
      )}

      <div className="queue-list" ref={list}>
        {visible.length === 0 && (
          <div className="queue-empty">
            <b>No tickets found</b>
            <span>{filter === "resolved" && !query ? "Nothing resolved yet. Fix a lab and it will appear here." : "Try fewer words, or clear your filters."}</span>
            {(query || filter !== "all") && (
              <button className="quiet-button" onClick={() => { setQuery(""); setFilter("all"); }}>
                Clear search &amp; filters
              </button>
            )}
          </div>
        )}

        {visible.map((t) => {
          const done = !!resolved[t.id];
          const isAcc = done || !!accepted[t.id];
          const secs = isAcc ? left(t) : t.slaSec;
          const breached = !done && isAcc && secs < 0;
          const p = placeOf(t.deptId);
          return (
            <button
              key={t.id}
              onClick={() => { select(t.id); onAfterSelect?.(); }}
              aria-pressed={selectedId === t.id}
              className={`ticket-card ${selectedId === t.id ? "selected" : ""} ${done ? "is-resolved" : ""} ${breached ? "is-breached" : ""} ${!isAcc ? "is-unaccepted" : ""}`}
            >
              <div className="ticket-card-top">
                <span className={`priority-tag priority-${t.priority.toLowerCase()}`}>
                  <PriorityIcon p={t.priority} />
                  {t.priority} · {priorityLabel[t.priority]}
                </span>
                <span className="ticket-age">
                  {done ? <><CheckCircle2 size={12} aria-hidden="true" /> Resolved</> : fmtAge(t.ageMin)}
                </span>
              </div>
              <strong>{t.subject}</strong>
              <span className="ticket-category">{t.id} · {t.category}</span>
              <span className="ticket-location">
                <MapPin aria-hidden="true" />
                <span>{locationLabel(p)} · {p.dept.name}</span>
              </span>
              <div className="ticket-card-bottom">
                <span className={`ticket-sla ${isAcc && t.priority === "P1" && !done ? "sla-urgent" : ""} ${!isAcc ? "sla-held" : ""}`}>
                  {!isAcc ? <Lock aria-hidden="true" /> : <Clock3 aria-hidden="true" />}
                  {done
                    ? "Closed"
                    : !isAcc
                      ? `SLA ${fmtSla(t.slaSec)} · Paused`
                      : breached
                        ? `Breached ${fmtSla(secs)}`
                        : `SLA ${fmtSla(secs)}`}
                </span>
                {!done && !isAcc && <span className="ticket-pending-chip">Read-only</span>}
                {!done && isAcc && progress[t.id] && (
                  <span className="ticket-progress">
                    In progress · {progress[t.id].passed}/{progress[t.id].total}
                  </span>
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="queue-footer">
        <ShieldCheck aria-hidden="true" />
        <span>Simulated training environment</span>
      </div>
    </aside>
  );
}
