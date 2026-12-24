"use client";

import { useCallback, useEffect, useState } from "react";

const STORAGE_KEY = "netops-layout-v1";

export interface LayoutState {
  leftOpen: boolean;
  rightOpen: boolean;
  healthOpen: boolean;
}

const DEFAULTS: LayoutState = {
  leftOpen: true,
  rightOpen: true,
  healthOpen: false,
};

function readStored(): Partial<LayoutState> | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      leftOpen: typeof parsed.leftOpen === "boolean" ? parsed.leftOpen : undefined,
      rightOpen: typeof parsed.rightOpen === "boolean" ? parsed.rightOpen : undefined,
      healthOpen: typeof parsed.healthOpen === "boolean" ? parsed.healthOpen : undefined,
    };
  } catch {
    return null;
  }
}

export function useLayoutState() {
  const [state, setState] = useState<LayoutState>(DEFAULTS);

  useEffect(() => {
    const saved = readStored();
    const narrow = typeof window !== "undefined" && window.innerWidth < 1140;
    setState({
      leftOpen: saved?.leftOpen ?? !narrow,
      rightOpen: saved?.rightOpen ?? !narrow,
      healthOpen: saved?.healthOpen ?? false,
    });
  }, []);

  const update = useCallback((patch: Partial<LayoutState> | ((prev: LayoutState) => LayoutState)) => {
    setState((prev) => {
      const next = typeof patch === "function" ? patch(prev) : { ...prev, ...patch };
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* ignore storage quota errors */
      }
      return next;
    });
  }, []);

  const toggleLeft = useCallback(() => update((s) => ({ ...s, leftOpen: !s.leftOpen })), [update]);
  const toggleRight = useCallback(() => update((s) => ({ ...s, rightOpen: !s.rightOpen })), [update]);
  const toggleHealth = useCallback(() => update((s) => ({ ...s, healthOpen: !s.healthOpen })), [update]);
  const setLeftOpen = useCallback((leftOpen: boolean) => update({ leftOpen }), [update]);
  const setRightOpen = useCallback((rightOpen: boolean) => update({ rightOpen }), [update]);
  const setHealthOpen = useCallback((healthOpen: boolean) => update({ healthOpen }), [update]);

  return {
    ...state,
    toggleLeft,
    toggleRight,
    toggleHealth,
    setLeftOpen,
    setRightOpen,
    setHealthOpen,
  };
}
