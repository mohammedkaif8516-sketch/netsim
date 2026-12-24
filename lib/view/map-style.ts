"use client";

import type { StyleSpecification } from "maplibre-gl";

export const OPENFREEMAP_STYLE_URL = "https://tiles.openfreemap.org/styles/liberty";
export const MAP_ATTRIBUTION_TEXT = "Map tiles © OpenFreeMap · OpenMapTiles · © OpenStreetMap contributors";

/** Geographic bounding box covering Austin, Munich, and Bengaluru cleanly in one view */
export const WORLD_BOUNDS: [[number, number], [number, number]] = [
  [-116, -2],
  [96, 58],
];

let cachedStylePromise: Promise<StyleSpecification> | null = null;

/**
 * Restyles the OpenFreeMap Liberty vector style into a bright, vibrant "living world"
 * palette: sunlit cerulean oceans, lush green continents, soft parks, and crisp borders.
 */
export function restyleToLivingWorld(raw: StyleSpecification): StyleSpecification {
  const style = structuredClone(raw) as StyleSpecification & {
    layers: Array<Record<string, unknown>>;
  };

  if (!Array.isArray(style.layers)) return style;

  style.layers = style.layers
    .filter((layer) => {
      const id = String(layer.id ?? "").toLowerCase();
      // Keep the world clean and uncluttered like a city-builder atlas
      if (id.includes("poi") || id.includes("housenumber") || id.includes("rail_")) return false;
      return true;
    })
    .map((layer) => {
      const id = String(layer.id ?? "").toLowerCase();
      const type = String(layer.type ?? "");
      const paint = { ...((layer.paint as Record<string, unknown>) ?? {}) };
      const layout = { ...((layer.layout as Record<string, unknown>) ?? {}) };

      if (type === "background") {
        paint["background-color"] = "#bfe3ad";
      } else if (type === "fill") {
        if (id.includes("water") || id.includes("ocean") || id.includes("lake")) {
          paint["fill-color"] = "#6ec0eb";
          paint["fill-outline-color"] = "#58b0df";
        } else if (id.includes("ice") || id.includes("glacier")) {
          paint["fill-color"] = "#e8f6fb";
        } else if (id.includes("wood") || id.includes("forest")) {
          paint["fill-color"] = "#7bc474";
          paint["fill-opacity"] = 0.72;
        } else if (id.includes("park") || id.includes("grass") || id.includes("meadow") || id.includes("wetland")) {
          paint["fill-color"] = "#92d484";
          paint["fill-opacity"] = 0.75;
        } else if (id.includes("sand") || id.includes("desert")) {
          paint["fill-color"] = "#dce8b2";
        } else if (id.includes("landcover") || id.includes("landuse") || id.includes("residential") || id.includes("natural")) {
          paint["fill-color"] = "#b3dc9e";
        } else if (id.includes("building")) {
          paint["fill-color"] = "#dce8df";
          paint["fill-opacity"] = 0.65;
        }
      } else if (type === "line") {
        if (id.includes("waterway") || id.includes("river")) {
          paint["line-color"] = "#60b5e4";
        } else if (id.includes("boundary") || id.includes("admin")) {
          paint["line-color"] = "#5c946b";
          paint["line-opacity"] = 0.55;
        } else if (id.includes("road") || id.includes("highway") || id.includes("motorway") || id.includes("street") || id.includes("bridge") || id.includes("tunnel")) {
          paint["line-color"] = "#eef6ea";
          paint["line-opacity"] = 0.65;
        }
      } else if (type === "symbol") {
        if (id.includes("water")) {
          paint["text-color"] = "#1f618d";
          paint["text-halo-color"] = "rgba(230, 246, 255, 0.85)";
          paint["text-halo-width"] = 1.4;
        } else if (id.includes("label") || id.includes("place") || id.includes("country") || id.includes("city") || id.includes("state")) {
          paint["text-color"] = "#1f4232";
          paint["text-halo-color"] = "rgba(255, 255, 255, 0.9)";
          paint["text-halo-width"] = 1.6;
        }
      }

      return { ...layer, paint, layout };
    });

  return style;
}

/** Fetches and caches the restyled OpenFreeMap style with a short timeout so offline setups fall back fast. */
export async function getLivingWorldStyle(): Promise<StyleSpecification> {
  if (!cachedStylePromise) {
    cachedStylePromise = (async () => {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 7000);
      try {
        const res = await fetch(OPENFREEMAP_STYLE_URL, { signal: controller.signal });
        if (!res.ok) throw new Error(`Style HTTP ${res.status}`);
        const json = (await res.json()) as StyleSpecification;
        return restyleToLivingWorld(json);
      } catch (err) {
        cachedStylePromise = null;
        throw err;
      } finally {
        clearTimeout(timeout);
      }
    })();
  }
  return cachedStylePromise;
}

/** Detects whether the browser can create a WebGL context for MapLibre GL JS. */
export function supportsWebGL(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    return !!gl;
  } catch {
    return false;
  }
}

/**
 * Computes a smooth quadratic Bezier arc between two screen points.
 * Uses pair key to arc Austin↔Bengaluru nicely along a southern sweep so all three routes stay distinct.
 */
export function computeWanArc(
  a: [number, number],
  b: [number, number],
  key: string,
): { d: string; mid: [number, number]; len: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const dist = Math.hypot(dx, dy) || 1;
  const mx = (a[0] + b[0]) / 2;
  const my = (a[1] + b[1]) / 2;

  // Give Austin-Bengaluru a graceful lower sweep and the northern hops an upper lift
  const lift = (key === "aus|blr" ? 0.24 : -0.22) * Math.min(dist, 420);
  const cx = mx;
  const cy = my + lift;
  const midX = (a[0] + 2 * cx + b[0]) / 4;
  const midY = (a[1] + 2 * cy + b[1]) / 4;

  return {
    d: `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${b[0].toFixed(1)} ${b[1].toFixed(1)}`,
    mid: [midX, midY],
    len: dist,
  };
}
