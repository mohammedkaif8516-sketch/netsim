"use client";

import { useEffect } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Award,
  CheckCircle2,
  ClipboardList,
  Compass,
  X,
} from "lucide-react";
import { ticketById, tickets } from "@/lib/data/tickets";
import { careerStats, recommendNext, topicStats } from "@/lib/state/career";
import { fmtSla } from "@/lib/state/format";
import { levelInfo, resolvedTotal, useGame } from "@/lib/state/game-store";

const Stars = ({ n }: { n: number }) => (
  <span className="db-stars" aria-label={`${n} of 3 stars`}>
    {"★".repeat(n)}
    <i>{"★".repeat(3 - n)}</i>
  </span>
);

/** Career view: totals, skill coverage, what to practise next, and every past debrief. */
export function LogbookDrawer() {
  const { logbookOpen, setLogbook, reports, resolved, xp, openDebrief, select, setView } = useGame();
  const solvedCount = useGame(resolvedTotal);

  useEffect(() => {
    if (!logbookOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLogbook(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [logbookOpen, setLogbook]);

  if (!logbookOpen) return null;

  const list = Object.values(reports).sort((a, b) => b.at - a.at);
  const st = careerStats(list);
  const topics = topicStats(resolved);
  const next = recommendNext(resolved);
  const lv = levelInfo(solvedCount);

  return (
    <>
      <div className="kb-backdrop" onClick={() => setLogbook(false)} />
      <aside className="kb-drawer" role="dialog" aria-label="Logbook">
        <header className="kb-head">
          <span className="kb-title">
            <ClipboardList aria-hidden="true" /> Career Logbook
          </span>
          <button type="button" className="icon-button" onClick={() => setLogbook(false)} aria-label="Close logbook">
            <X />
          </button>
        </header>

        <div className="kb-body">
          <div className="lb-rank">
            <div className="lb-rank-top">
              <span className="lb-rank-ico" aria-hidden="true">
                <Award size={18} />
              </span>
              <div>
                <b>{lv.rank}</b>
                <span>
                  Level {lv.level} · {xp} XP · {solvedCount} of {tickets.length} tickets
                </span>
              </div>
            </div>
            <div className="xp-track" role="progressbar" aria-valuenow={lv.pct} aria-valuemin={0} aria-valuemax={100}>
              <i style={{ width: `${lv.pct}%` }} />
            </div>
            <small className="lb-rank-next">
              {lv.nextRank ? `${lv.next! - solvedCount} more ticket${lv.next! - solvedCount === 1 ? "" : "s"} to reach ${lv.nextRank}` : "Highest rank achieved"}
            </small>
          </div>

          <div className="lb-stats">
            <div>
              <b>
                {st.stars}
                <small>/{Math.max(st.solved, 0) * 3}</small>
              </b>
              <span>Stars</span>
            </div>
            <div>
              <b>{st.solved ? fmtSla(st.avgSec) : "—"}</b>
              <span>Avg. time</span>
            </div>
            <div>
              <b>{st.solved ? `${st.slaRate}%` : "—"}</b>
              <span>Within SLA</span>
            </div>
            <div>
              <b>{st.flawless}</b>
              <span>Flawless</span>
            </div>
            <div>
              <b>{st.hints}</b>
              <span>Hints</span>
            </div>
          </div>

          <h3 className="kb-section">Skill coverage</h3>
          <div className="lb-topics-card">
            {topics.map((t) => (
              <div className="lb-topic" key={t.id}>
                <span>{t.label}</span>
                <div
                  className="lb-bar"
                  role="progressbar"
                  aria-valuenow={t.done}
                  aria-valuemax={t.total}
                  aria-label={t.label}
                >
                  <i style={{ width: `${(100 * t.done) / t.total}%` }} />
                </div>
                <small>
                  {t.done}/{t.total}
                </small>
              </div>
            ))}
          </div>

          {next && (
            <>
              <h3 className="kb-section">
                <Compass size={12} aria-hidden="true" /> Recommended next
              </h3>
              <button
                type="button"
                className="lb-next"
                onClick={() => {
                  select(next.id);
                  setView("lab");
                  setLogbook(false);
                }}
              >
                <span>
                  <b>
                    {next.id} · {next.subject}
                  </b>
                  <small>{next.category} · strengthens your least-practised skill</small>
                </span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </>
          )}

          <h3 className="kb-section">Resolved history</h3>
          {list.length === 0 && (
            <p className="kb-empty">Resolve your first ticket and its full debrief will be saved here.</p>
          )}
          {list.map((r) => {
            const t = ticketById(r.id);
            return (
              <button key={r.id} type="button" className="lb-row" onClick={() => openDebrief(r.id)}>
                <Stars n={r.stars} />
                <span>
                  <b>
                    {r.id} · {t?.subject}
                  </b>
                  <small className="lb-row-meta">
                    {r.durationSec ? fmtSla(r.durationSec) : "—"} · {r.hints} hint{r.hints === 1 ? "" : "s"} · +
                    {r.xp.total} XP{" "}
                    {r.late ? (
                      <em className="lb-sla-tag bad">
                        <AlertTriangle size={10} aria-hidden="true" /> Late
                      </em>
                    ) : (
                      <em className="lb-sla-tag good">
                        <CheckCircle2 size={10} aria-hidden="true" /> In SLA
                      </em>
                    )}
                  </small>
                </span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            );
          })}
        </div>
      </aside>
    </>
  );
}
