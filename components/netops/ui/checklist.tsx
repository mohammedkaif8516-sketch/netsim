"use client";

import { Check, Circle, Sparkles } from "lucide-react";
import type { Check as CheckDef } from "@/lib/scenarios/types";

export function Checklist({ checks, results }: { checks?: CheckDef[]; results: boolean[] }) {
  const total = checks?.length ?? 0;
  const passed = results.filter(Boolean).length;

  return (
    <div className="checklist">
      <div className="checklist-heading">
        <span>Investigation Checklist</span>
        {total > 0 ? (
          <span className={`checklist-progress ${passed === total ? "all-done" : ""}`}>
            {passed}/{total} done
          </span>
        ) : (
          <span className="beginner-tag"><Sparkles aria-hidden="true" /> Guided</span>
        )}
      </div>

      {!checks?.length && (
        <div className="check-row">
          <Circle size={14} className="check-empty-ico" aria-hidden="true" />
          <span>The lab for this ticket hasn&apos;t been built yet.</span>
        </div>
      )}

      {checks?.map((c, i) => {
        const done = !!results[i];
        return (
          <div className={`check-row ${done ? "is-done" : ""}`} key={c.id}>
            {done ? (
              <span className="check-done" aria-label="Passed"><Check size={11} strokeWidth={3} /></span>
            ) : (
              <span className="check-empty" aria-label="Pending" />
            )}
            <span>{c.label}</span>
          </div>
        );
      })}
    </div>
  );
}
