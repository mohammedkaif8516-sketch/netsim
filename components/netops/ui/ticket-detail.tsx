"use client";

import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock3,
  Eye,
  Info,
  Lock,
  PanelRightClose,
  Play,
  ShieldCheck,
} from "lucide-react";
import { priorityLabel, type Priority, type Ticket } from "@/lib/data/tickets";
import { locationLabel, placeOf } from "@/lib/data/world";
import type { Scenario } from "@/lib/scenarios/types";
import { fmtAge, fmtSla } from "@/lib/state/format";
import { secondsLeft, useGame } from "@/lib/state/game-store";
import { acceptTicket, useAcceptedMap } from "@/lib/view/accepted-store";
import { Checklist } from "./checklist";

function PriorityIcon({ p }: { p: Priority }) {
  if (p === "P1") return <AlertOctagon size={13} aria-hidden="true" />;
  if (p === "P2") return <AlertTriangle size={13} aria-hidden="true" />;
  return <Info size={13} aria-hidden="true" />;
}

export function TicketDetail({
  ticket,
  scenario,
  results,
  onCollapse,
  onAfterInvestigate,
}: {
  ticket: Ticket;
  scenario?: Scenario;
  results: boolean[];
  onCollapse?: () => void;
  onAfterInvestigate?: () => void;
}) {
  const { now, deadlines, resolved, resolve, setView, openDebrief } = useGame();
  const accepted = useAcceptedMap();
  const place = placeOf(ticket.deptId);
  const done = !!resolved[ticket.id];
  const isAcc = done || !!accepted[ticket.id];
  const passed = results.filter(Boolean).length;
  const allPass = !!scenario && results.length > 0 && passed === results.length;
  const secs = isAcc ? secondsLeft(deadlines[ticket.id], now, ticket.slaSec) : ticket.slaSec;
  const urgent = isAcc && ticket.priority === "P1" && !done;

  const why = !scenario
    ? "The lab for this ticket hasn't been built yet"
    : !isAcc
      ? "Read-only preview. Accept this ticket to unlock consoles and start the SLA timer."
      : allPass
        ? ""
        : `${passed} of ${results.length} checks pass. Fix the network first.`;

  return (
    <aside className="detail-panel" aria-label="Selected ticket details">
      <div className="detail-heading">
        <div>
          <p className="eyebrow">Ticket Details</p>
          <span className="ticket-id">{ticket.id}</span>
        </div>
        {onCollapse && (
          <button className="icon-button" aria-label="Collapse ticket details" title="Collapse details" onClick={onCollapse}>
            <PanelRightClose />
          </button>
        )}
      </div>

      <div className="detail-scroll">
        <div className="detail-priority-row">
          <span className={`priority-tag priority-${ticket.priority.toLowerCase()}`}>
            <PriorityIcon p={ticket.priority} />
            {ticket.priority} · {priorityLabel[ticket.priority]}
          </span>
          <span className={`status-pill ${done ? "is-done" : isAcc ? "is-open" : "is-pending"}`}>
            {done ? (
              <CheckCircle2 size={12} aria-hidden="true" />
            ) : isAcc ? (
              <Clock3 size={12} aria-hidden="true" />
            ) : (
              <Lock size={12} aria-hidden="true" />
            )}
            {done ? "Resolved" : isAcc ? "Accepted" : "Unaccepted"}
          </span>
        </div>

        <h2 className="detail-title">{ticket.subject}</h2>
        <p className="detail-description">{ticket.description}</p>

        <div className="reporter-row">
          <span className="reporter-avatar" aria-hidden="true">
            {ticket.reporter.split(" ").map((n) => n[0]).join("")}
          </span>
          <span>
            <b>{ticket.reporter}</b>
            <small>Reported {fmtAge(ticket.ageMin)}</small>
          </span>
        </div>

        <div className="detail-divider" />

        <div className="detail-section-title"><span>Incident Overview</span></div>
        <dl className="incident-facts">
          <div><dt>Category</dt><dd>{ticket.category}</dd></div>
          <div><dt>Office</dt><dd>{locationLabel(place)}</dd></div>
          <div><dt>Department</dt><dd>{place.dept.name}</dd></div>
          <div>
            <dt>Assigned to</dt>
            <dd>
              {isAcc || ticket.assignee === "me" ? (
                <span className="assignee"><span>AS</span> Alex Sharma</span>
              ) : (
                "Unassigned"
              )}
            </dd>
          </div>
        </dl>

        <div
          className={`sla-box ${
            done ? "is-done" : !isAcc ? "is-held" : secs < 0 ? "is-breached" : urgent ? "is-urgent" : ""
          }`}
        >
          <div>
            <span className="sla-box-icon" aria-hidden="true">
              {!isAcc ? <Lock /> : <Clock3 />}
            </span>
            <span>
              <b>
                {done
                  ? "Ticket resolved"
                  : !isAcc
                    ? "SLA timer paused"
                    : secs < 0
                      ? "SLA breached"
                      : "Time to SLA breach"}
              </b>
              <small>
                {!isAcc
                  ? "Accept ticket to start countdown"
                  : ticket.priority === "P1"
                    ? "Critical response target"
                    : "Standard response target"}
              </small>
            </span>
          </div>
          {!done && (
            <strong className={!isAcc ? "held-time" : urgent || secs < 0 ? "urgent-time" : ""}>
              {fmtSla(secs)}
            </strong>
          )}
        </div>

        <Checklist checks={scenario?.checks} results={results} />
      </div>

      <div className="detail-sticky-foot">
        <div className="detail-actions">
          {!done && !isAcc ? (
            <>
              <button
                type="button"
                className="primary-action accept-action"
                onClick={() => acceptTicket(ticket.id)}
              >
                <Play size={14} aria-hidden="true" /> Accept ticket &amp; start SLA
              </button>
              <button
                type="button"
                className="resolve-action"
                onClick={() => { setView("lab"); onAfterInvestigate?.(); }}
              >
                <Eye size={14} aria-hidden="true" /> Investigate (read-only) <ArrowRight />
              </button>
            </>
          ) : (
            <>
              <button type="button" className="primary-action" onClick={() => { setView("lab"); onAfterInvestigate?.(); }}>
                Investigate ticket <ArrowRight />
              </button>
              <button
                type="button"
                className="resolve-action"
                disabled={!done && !allPass}
                title={done ? "Open the debrief for this ticket" : why}
                onClick={() => (done ? openDebrief(ticket.id) : scenario && resolve(ticket.id, scenario.xp))}
              >
                <Check /> {done ? "Review debrief" : "Mark resolved"}
              </button>
            </>
          )}
        </div>
        <div className="detail-footnote">
          <ShieldCheck aria-hidden="true" />
          <span>{done ? "Closed. Open the debrief to review root cause." : why || "All checks pass! Ready to resolve."}</span>
        </div>
      </div>
    </aside>
  );
}
