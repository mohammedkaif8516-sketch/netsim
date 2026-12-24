"use client";

import { useEffect, useRef, useState } from "react";
import {
  Activity,
  Bell,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  ClipboardList,
  Download,
  Globe2,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  ShieldCheck,
  X,
} from "lucide-react";
import { levelInfo, resolvedToday, resolvedTotal, slaHealth, useGame } from "@/lib/state/game-store";
import { fmtClock } from "@/lib/state/format";
import { clearAllAccepted, holdUnacceptedDeadlines } from "@/lib/view/accepted-store";
import { usePwaAndFullscreen } from "@/lib/view/pwa-fullscreen";

export function Topbar({ onGoHome }: { onGoHome?: () => void } = {}) {
  const { xp, now, paused, togglePause, notes, readNotes, resetProgress, openKb, setLogbook, view } = useGame();
  const solved = useGame(resolvedTotal);
  const today = useGame(resolvedToday);
  const health = useGame(slaHealth);
  const lv = levelInfo(solved);
  const [showProfile, setShowProfile] = useState(false);
  const [showNotes, setShowNotes] = useState(false);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const {
    canNativeInstall,
    isInstalled,
    isIos,
    isFullscreen,
    canFullscreen,
    toggleFullscreen,
    triggerInstall,
  } = usePwaAndFullscreen();
  const popRef = useRef<HTMLDivElement>(null);
  const unread = notes.filter((n) => !n.read).length;

  useEffect(() => {
    if (!showProfile && !showNotes && !showInstallHelp) return;
    const onDown = (e: MouseEvent) => {
      if (popRef.current && !popRef.current.contains(e.target as Node)) {
        if (showNotes) readNotes();
        setShowNotes(false);
        setShowProfile(false);
        setShowInstallHelp(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (showNotes) readNotes();
        setShowNotes(false);
        setShowProfile(false);
        setShowInstallHelp(false);
      }
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [showProfile, showNotes, showInstallHelp, readNotes]);

  const toggleNotes = () => {
    if (showNotes) readNotes();
    setShowNotes(!showNotes);
    setShowProfile(false);
    setShowInstallHelp(false);
  };

  const handleInstallClick = async () => {
    setShowProfile(false);
    if (showNotes) readNotes();
    setShowNotes(false);
    const result = await triggerInstall();
    if (result === "manual") {
      setShowInstallHelp((prev) => !prev);
    }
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
          {!isInstalled && (
            <button
              type="button"
              className={`tool-button tool-install-btn ${canNativeInstall ? "is-ready" : ""}`}
              onClick={handleInstallClick}
              aria-label="Install NetOps World app"
              title={canNativeInstall ? "Install NetOps World as an app" : "How to install NetOps World"}
              aria-expanded={showInstallHelp}
            >
              <Download aria-hidden="true" />
              <span>Install</span>
            </button>
          )}
          {canFullscreen && (
            <button
              type="button"
              className={`icon-button fs-button ${isFullscreen ? "is-fs" : ""}`}
              onClick={toggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={isFullscreen ? "Exit fullscreen (Esc)" : "Enter fullscreen"}
              aria-pressed={isFullscreen}
            >
              {isFullscreen ? <Minimize /> : <Maximize />}
            </button>
          )}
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
          onClick={() => { setShowProfile(!showProfile); setShowNotes(false); setShowInstallHelp(false); }}
          aria-label="Open player profile"
          aria-expanded={showProfile}
        >
          <span>GS</span>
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

      {showInstallHelp && !isInstalled && (
        <div className="install-popover" role="dialog" aria-label="Install NetOps World">
          <div className="popover-head">
            <strong>Install NetOps World</strong>
            <button
              type="button"
              className="icon-button"
              onClick={() => setShowInstallHelp(false)}
              aria-label="Close install instructions"
            >
              <X />
            </button>
          </div>
          <div className="install-pop-body">
            {isIos ? (
              <ol>
                <li>Tap the <b>Share</b> button in Safari&apos;s toolbar.</li>
                <li>Scroll down and choose <b>Add to Home Screen</b>.</li>
                <li>Tap <b>Add</b> to launch NetOps World full-screen like a native app.</li>
              </ol>
            ) : (
              <ol>
                <li>Look for the <b>Install</b> icon on the right side of your browser&apos;s address bar.</li>
                <li>Or open the browser menu (<b>⋮</b>) and select <b>Install NetOps World</b> / <b>Add to Home Screen</b>.</li>
              </ol>
            )}
            <small>Note: Automatic install prompts require HTTPS (or localhost) in Chrome, Edge, or Brave.</small>
          </div>
        </div>
      )}

      {showProfile && (
        <div className="profile-popover" role="dialog" aria-label="Player profile">
          <button className="close-popover" onClick={() => setShowProfile(false)} aria-label="Close profile"><X /></button>
          <span className="profile-avatar">GS</span>
          <b>Guest</b>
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
