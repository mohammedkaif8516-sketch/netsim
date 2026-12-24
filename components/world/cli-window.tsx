"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Check, Copy, Maximize2, Minimize2, Terminal, X } from "lucide-react";
import {
  isDirty,
  submit,
  termComplete,
  termHelp,
  termPrompt,
  type Store,
} from "@/lib/engine/netsim";
import type { Scenario } from "@/lib/scenarios/types";

interface CliWindowProps {
  store: Store;
  tabs: string[];
  activeId: string;
  scenario?: Scenario;
  onSelectTab: (id: string) => void;
  onCloseTab: (id: string) => void;
  onCloseAll: () => void;
}

/**
 * Floating, draggable CLI/console window rendered directly over the illustrated Room Scene.
 * Uses the exact engine CLI API (submit, termHelp, termComplete, termPrompt) from lib/engine/netsim.tsx.
 * Monospace typography is strictly contained inside the terminal buffer & input.
 */
export function CliWindow({
  store,
  tabs,
  activeId,
  scenario,
  onSelectTab,
  onCloseTab,
  onCloseAll,
}: CliWindowProps) {
  const s = useSyncExternalStore(store.subscribe, store.get, store.get);
  const dev = s.devs[activeId];
  const ses = dev?.session;
  const prompt = dev ? termPrompt(s, activeId) : "";

  const [val, setVal] = useState("");
  const [histIdx, setHistIdx] = useState(-1);
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedSel, setCopiedSel] = useState(false);
  const [maximized, setMaximized] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const bodyRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragRef = useRef<{ startX: number; startY: number; ox: number; oy: number } | null>(null);

  // Scroll to bottom when new output arrives or tab switches
  useEffect(() => {
    const el = bodyRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [ses?.lines.length, activeId]);

  // Focus input on tab switch
  useEffect(() => {
    setVal("");
    setHistIdx(-1);
    inputRef.current?.focus();
  }, [activeId]);

  // Drag-by-titlebar handlers
  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const dr = dragRef.current;
      if (!dr) return;
      setOffset({
        x: Math.max(-360, Math.min(360, dr.ox + (e.clientX - dr.startX))),
        y: Math.max(-240, Math.min(240, dr.oy + (e.clientY - dr.startY))),
      });
    };
    const onUp = () => {
      dragRef.current = null;
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, []);

  const liveTabs = tabs.filter((t) => !!s.devs[t]);
  if (!liveTabs.length || !dev || !ses) return null;

  const pushLines = (...lines: string[]) =>
    store.update(activeId, (x) => {
      x.session.lines.push(...lines);
    });

  const runLine = (line: string) => {
    submit(store, activeId, line);
    setVal("");
    setHistIdx(-1);
  };

  const stepHistory = (dir: -1 | 1) => {
    const H = ses.hist;
    if (!H.length) return;
    const next =
      dir === -1
        ? histIdx < 0
          ? H.length - 1
          : Math.max(0, histIdx - 1)
        : histIdx < 0
          ? -1
          : histIdx + 1;
    if (next < 0 || next >= H.length) {
      setHistIdx(-1);
      setVal("");
    } else {
      setHistIdx(next);
      setVal(H[next]);
    }
    inputRef.current?.focus();
  };

  const triggerTab = () => {
    if (!ses.prompt) {
      const completed = termComplete(store, activeId, val);
      if (completed) setVal(completed);
    }
    inputRef.current?.focus();
  };

  const triggerHelp = () => {
    if (!ses.prompt && ses.cli) {
      pushLines(prompt + val + "?", ...termHelp(store, activeId, val));
    }
    inputRef.current?.focus();
  };

  const triggerCtrlC = () => {
    pushLines(prompt + val + "^C");
    store.update(activeId, (x) => {
      x.session.prompt = undefined;
    });
    setVal("");
    inputRef.current?.focus();
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    const k = e.key;
    const ctrl = e.ctrlKey;
    if (k === "Enter") {
      e.preventDefault();
      runLine(val);
    } else if (k === "ArrowUp" || k === "ArrowDown") {
      e.preventDefault();
      const H = ses.hist;
      if (!H.length) return;
      const next =
        k === "ArrowUp"
          ? histIdx < 0
            ? H.length - 1
            : Math.max(0, histIdx - 1)
          : histIdx < 0
            ? -1
            : histIdx + 1;
      if (next < 0 || next >= H.length) {
        setHistIdx(-1);
        setVal("");
      } else {
        setHistIdx(next);
        setVal(H[next]);
      }
    } else if (k === "Tab") {
      e.preventDefault();
      if (!ses.prompt) {
        const completed = termComplete(store, activeId, val);
        if (completed) setVal(completed);
      }
    } else if (k === "?" && !ses.prompt && ses.cli) {
      e.preventDefault();
      pushLines(prompt + val + "?", ...termHelp(store, activeId, val));
    } else if (ctrl && k === "z") {
      e.preventDefault();
      if (!ses.prompt && (ses.remote ? ses.remote.cli : ses.cli).mode.startsWith("config")) {
        runLine("end");
      }
    } else if (ctrl && k === "c") {
      const sel = window.getSelection()?.toString();
      if (!sel) {
        e.preventDefault();
        pushLines(prompt + val + "^C");
        store.update(activeId, (x) => {
          x.session.prompt = undefined;
        });
        setVal("");
      }
    } else if (ctrl && k === "a") {
      const sel = window.getSelection()?.toString();
      if (!sel) {
        e.preventDefault();
        inputRef.current?.setSelectionRange(0, 0);
      }
    } else if (ctrl && k === "e") {
      e.preventDefault();
      inputRef.current?.setSelectionRange(val.length, val.length);
    } else if (ctrl && k === "u") {
      e.preventDefault();
      setVal("");
    } else if (ctrl && k === "w") {
      e.preventDefault();
      setVal(val.replace(/\S*\s*$/, ""));
    } else if (ctrl && k === "l") {
      e.preventDefault();
      store.update(activeId, (x) => {
        x.session.lines = [];
      });
    } else if (k === "Escape") {
      e.stopPropagation();
      onCloseAll();
    }
  };

  const copyAll = () => {
    void navigator.clipboard?.writeText(ses.lines.join("\n"));
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1400);
  };

  const copySelected = () => {
    const sel = window.getSelection()?.toString();
    if (!sel) return;
    void navigator.clipboard?.writeText(sel);
    setCopiedSel(true);
    setTimeout(() => setCopiedSel(false), 1400);
  };

  const remoteTarget = ses.remote ? s.devs[ses.remote.id] : undefined;

  // Quick-insert neutral suggested commands from the scenario if any match this device kind
  const quickCmds =
    dev.kind === "vpc"
      ? ["show ip", "arp"]
      : dev.kind === "switch"
        ? ["show interfaces status", "show vlan brief", "show interfaces trunk"]
        : ["show ip interface brief", "show ip route", "show running-config"];

  return (
    <div
      className={`lw-cli-win ${maximized ? "is-max" : ""}`}
      style={maximized ? undefined : { transform: `translate(${offset.x}px, ${offset.y}px)` }}
      role="dialog"
      aria-label={`${dev.hostname} CLI console`}
    >
      {/* Draggable Titlebar */}
      <div
        className="lw-cli-titlebar"
        onPointerDown={(e) => {
          if (maximized || window.innerWidth <= 768 || (e.target as HTMLElement).closest("button")) return;
          dragRef.current = { startX: e.clientX, startY: e.clientY, ox: offset.x, oy: offset.y };
        }}
      >
        <div className="lw-cli-title">
          <Terminal size={14} aria-hidden="true" />
          <strong>
            {remoteTarget ? `${dev.hostname} → ${remoteTarget.hostname}` : dev.hostname}
          </strong>
          <span className="lw-cli-kind">{dev.kind === "vpc" ? "Host CLI" : `Cisco IOS (${dev.kind})`}</span>
          {isDirty(dev) && <span className="lw-cli-dirty" title="Unsaved changes (running ≠ startup)">Unsaved</span>}
        </div>

        <div className="lw-cli-win-actions">
          <button
            type="button"
            className="lw-cli-mini-btn"
            onClick={copySelected}
            title="Copy selected text"
          >
            {copiedSel ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedSel ? "Copied" : "Copy sel"}</span>
          </button>
          <button
            type="button"
            className="lw-cli-mini-btn"
            onClick={copyAll}
            title="Copy full console output"
          >
            {copiedAll ? <Check size={12} /> : <Copy size={12} />}
            <span>{copiedAll ? "Copied" : "Copy all"}</span>
          </button>
          <button
            type="button"
            className="lw-cli-icon-btn"
            onClick={() => setMaximized((m) => !m)}
            aria-label={maximized ? "Restore console size" : "Maximize console"}
            title={maximized ? "Restore" : "Maximize"}
          >
            {maximized ? <Minimize2 size={14} /> : <Maximize2 size={14} />}
          </button>
          <button
            type="button"
            className="lw-cli-icon-btn close"
            onClick={onCloseAll}
            aria-label="Close console window"
            title="Close console (Esc)"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Multi-device Tabs */}
      <div className="lw-cli-tabs" role="tablist" aria-label="Open device consoles">
        {liveTabs.map((tid) => {
          const td = s.devs[tid];
          const isOn = tid === activeId;
          const rmt = td.session.remote ? s.devs[td.session.remote.id] : undefined;
          return (
            <div
              key={tid}
              role="tab"
              aria-selected={isOn}
              tabIndex={0}
              className={`lw-cli-tab ${isOn ? "on" : ""}`}
              onClick={() => onSelectTab(tid)}
              onKeyDown={(e) => e.key === "Enter" && onSelectTab(tid)}
            >
              <span className={`lw-cli-tab-dot ${isDirty(td) ? "dirty" : ""}`} aria-hidden="true" />
              <span>{rmt ? `${td.hostname} → ${rmt.hostname}` : td.hostname}</span>
              <button
                type="button"
                aria-label={`Close ${td.hostname} tab`}
                onClick={(e) => {
                  e.stopPropagation();
                  onCloseTab(tid);
                }}
              >
                <X size={12} />
              </button>
            </div>
          );
        })}
      </div>

      {/* Monospace CLI Buffer & Input */}
      <div
        className="lw-cli-body"
        ref={bodyRef}
        onClick={() => {
          const sel = window.getSelection()?.toString();
          if (!sel) inputRef.current?.focus();
        }}
        onContextMenu={(e) => {
          const sel = window.getSelection()?.toString();
          if (sel) {
            e.preventDefault();
            void navigator.clipboard?.writeText(sel);
            setCopiedSel(true);
            setTimeout(() => setCopiedSel(false), 1400);
          }
        }}
      >
        <pre className="lw-cli-out">{ses.lines.join("\n")}</pre>
        <label className="lw-cli-in">
          <span className="lw-cli-prompt">{prompt}</span>
          <input
            ref={inputRef}
            value={val}
            onChange={(e) => setVal(e.target.value)}
            onKeyDown={onKeyDown}
            type={ses.prompt?.secret ? "password" : "text"}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            aria-label={`${dev.hostname} command input`}
          />
        </label>
      </div>

      {/* Touch CLI Accessory Keys (essential for phone/tablet keyboards without Tab or Arrows) */}
      <div className="lw-cli-touch-keys" role="toolbar" aria-label="Console shortcut keys">
        <button type="button" onClick={triggerTab} title="Autocomplete command">Tab</button>
        <button type="button" onClick={triggerHelp} title="Inline command help">?</button>
        <button type="button" onClick={() => stepHistory(-1)} aria-label="Previous command" title="Previous command">↑</button>
        <button type="button" onClick={() => stepHistory(1)} aria-label="Next command" title="Next command">↓</button>
        <button type="button" onClick={triggerCtrlC} title="Cancel current line or prompt">Ctrl+C</button>
        {dev.kind !== "vpc" && (
          <button type="button" onClick={() => { runLine("end"); inputRef.current?.focus(); }} title="Exit config mode">end</button>
        )}
        <button
          type="button"
          onClick={() => {
            store.update(activeId, (x) => { x.session.lines = []; });
            inputRef.current?.focus();
          }}
          title="Clear console"
        >
          Clear
        </button>
        <button type="button" className="lw-touch-enter" onClick={() => { runLine(val); inputRef.current?.focus(); }}>
          Send ↵
        </button>
      </div>

      {/* Footer: Keyboard shortcuts + Quick inspect commands */}
      <div className="lw-cli-foot">
        <span className="lw-cli-keys">
          <kbd>Tab</kbd> complete · <kbd>?</kbd> help · <kbd>↑↓</kbd> history
        </span>
        <div className="lw-cli-quick" aria-label="Quick inspect commands">
          {quickCmds.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => {
                if (dev.kind !== "vpc" && !ses.prompt && (ses.remote ? ses.remote.cli : ses.cli).mode === "user") {
                  submit(store, activeId, "enable");
                }
                if (dev.kind !== "vpc" && !ses.prompt && (ses.remote ? ses.remote.cli : ses.cli).mode.startsWith("config")) {
                  submit(store, activeId, "do " + cmd);
                } else {
                  submit(store, activeId, cmd);
                }
                inputRef.current?.focus();
              }}
              title={`Run \`${cmd}\``}
            >
              {cmd}
            </button>
          ))}
        </div>
        {scenario && <span className="lw-cli-sc-tag">{scenario.title}</span>}
      </div>
    </div>
  );
}
