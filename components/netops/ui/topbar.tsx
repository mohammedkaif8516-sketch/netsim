"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  Globe2,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { levelInfo, resolvedToday, resolvedTotal, slaHealth, useGame } from "@/lib/state/game-store";
import { fmtClock } from "@/lib/state/format";
import { clearAllAccepted, holdUnacceptedDeadlines } from "@/lib/view/accepted-store";

export function Topbar({ onGoHome }: { onGoHome?: () => void } = {}) {
  const { xp, now, paused, togglePause, notes, readNotes, resetProgress, openKb, setLogbook, view } = useGame();
  const solved = useGame(resolvedTotal);
  const today = useGame(resolvedToday);
  const health = useGame(slaHealth);
  const lv = levelInfo(solved);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const popRef = useRef<HTMLDivElement>(null);
  const unread = notes.filter((n) => !n.read).length;

  useEffect(() => {
    if (!showProfile && !showNotes) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        if (showNotes) readNotes();
        setShowNotes(false);
        setShowProfile(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showNotes) readNotes();
        setShowNotes(false);
        setShowProfile(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [showProfile, showNotes, readNotes]);

  const toggleNotes = () => {
    if (showNotes) readNotes();
    setShowNotes(!showNotes);
    setShowProfile(false);
  };

  const left = lv.next !== undefined ? lv.next - solved : 0;
  const slaTone = health >= 90 ? "good" : health >= 70 ? "warn" : "bad";

  return (
    <div className="topbar-wrap" ref={popRef}>
      <header className="topbar">
        <a
          className="brand"
          href="#home"
          aria-label="NetOps World — return to Global World Map"
          onClick={(e) => {
            if (onGoHome) {
              e.preventDefault();
              onGoHome();
            }
          }}
        >
          <span className="brand-mark" aria-hidden="true"><Activity /></span>
          <span className="brand-text">
            <strong>NetOps World</strong>
            <small>{view === "map" ? "Operations Map" : "Network Lab"}</small>
          </span>
        </a>

        <div className="topbar-divider" />

        <div
          className="rank-pill"
          title={`${xp} XP · ${solved} ticket${solved === 1 ? "" : "s"} resolved${lv.nextRank ? ` · ${left} more for ${lv.nextRank}` : ""}`}
        >
          <span className="rank-icon" aria-hidden="true"><ShieldCheck /></span>
          <div className="rank-meta">
            <div className="rank-top">
              <strong>{lv.rank}</strong>
              <span className="rank-lvl">Lv.{lv.level}</span>
            </div>
            <div className="xp-row">
              <div className="xp-track" role="progressbar" aria-valuenow={lv.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Rank progress">
                <i style={{ width: `${lv.pct}%` }} />
              </div>
              <span className="xp-num">
                {solved}{lv.next !== undefined ? `/${lv.next}` : ""}
              </span>
            </div>
          </div>
        </div>

        <div className="topbar-stats">
          <div className="stat-chip" title="Tickets resolved today">
            <CheckCircle2 className="stat-ico good" aria-hidden="true" />
            <span><strong>{today}</strong> today</span>
          </div>
          <div className={`stat-chip sla-${slaTone}`} title="Percentage of tickets within SLA">
            <span className={`sla-badge ${slaTone}`}>{health}%</span>
            <span>SLA health</span>
          </div>
        </div>

        <div className="topbar-spacer" />

        <nav className="topbar-tools" aria-label="Training tools">
          {view === "lab" && onGoHome && (
            <button type="button" className="tool-button tool-world-btn" onClick={onGoHome}>
              <Globe2 aria-hidden="true" />
              <span>World map</span>
            </button>
          )}
          <button className="tool-button" onClick={() => setLogbook(true)}>
            <ClipboardList aria-hidden="true" />
            <span>Logbook</span>
          </button>
          <button className="tool-button" onClick={() => openKb("commands")}>
            <BookOpen aria-hidden="true" />
            <span>Knowledge base</span>
          </button>
          <button className="icon-button" aria-label="How it works" title="How it works" onClick={() => openKb("guide")}>
            <CircleHelp />
          </button>
        </nav>

        <div className="topbar-divider" />

        <div className="clock-group">
          <div className={`game-clock ${paused ? "is-paused" : ""}`} title={paused ? "Simulation paused" : "Live simulation clock"}>
            <span className="clock-dot" aria-hidden="true" />
            <span className="clock-time" suppressHydrationWarning>{now ? fmtClock(now) : "--:--:--"}</span>
          </div>
          <button
            className={`pause-button ${paused ? "paused" : ""}`}
            onClick={togglePause}
            aria-label={paused ? "Resume simulation" : "Pause simulation"}
            aria-pressed={paused}
          >
            {paused ? <Play /> : <Pause />}
            <span>{paused ? "Resume" : "Pause"}</span>
          </button>
        </div>

        <button className="icon-button top-icon" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`} onClick={toggleNotes}>
          <Bell />
          {unread > 0 && <i aria-hidden="true" />}
        </button>

        <button
          className="profile-button"
          onClick={() => { setShowProfile(!showProfile); setShowNotes(false); }}
          aria-label="Open player profile"
          aria-expanded={showProfile}
        >
          <span>AS</span>
        </button>
      </header>

      {showNotes && (
        <div className="notes-popover" role="dialog" aria-label="Notifications">
          <div className="popover-head">
            <strong>Notifications</strong>
            <button className="icon-button" onClick={toggleNotes} aria-label="Close notifications"><X /></button>
          </div>
          <div className="notes-list">
            {notes.length === 0 ? (
              <p className="popover-empty">Nothing new yet. Resolve a ticket to see updates here.</p>
            ) : (
              notes.map((n) => (
                <div key={n.id} className={`note-item ${n.read ? "" : "unread"}`}>
                  <p>{n.text}</p>
                  <small>{fmtClock(n.at)}</small>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {showProfile && (
        <div className="profile-popover" role="dialog" aria-label="Player profile">
          <button className="close-popover" onClick={() => setShowProfile(false)} aria-label="Close profile"><X /></button>
          <span className="profile-avatar">AS</span>
          <b>Alex Sharma</b>
          <small>{lv.rank} · Level {lv.level}</small>
          <div className="profile-xp">
            <span>{xp} XP · {solved} resolved</span>
            <span>{lv.nextRank ? `${left} more → ${lv.nextRank}` : "Top rank reached"}</span>
          </div>
          <div className="xp-track"><i style={{ width: `${lv.pct}%` }} /></div>
          <button
            className="danger-quiet-button"
            onClick={() => {
              if (window.confirm("Reset all progress back to zero?")) {
                clearAllAccepted();
                resetProgress();
                holdUnacceptedDeadlines();
                setShowProfile(false);
              }
            }}
          >
            <RotateCcw size={13} /> Reset progress
          </button>
        </div>
      )}
    </div>
  );
}
