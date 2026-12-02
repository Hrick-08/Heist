"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

import { ART } from "@/lib/art";

/*
 * The city behind the app.
 *
 * One still per screen, the way a game changes the picture on the pause menu
 * when you move between sections: the log is read over the districts, the ranks
 * over a cell, the last job over the final transmission. Held dark and
 * desaturated on purpose - it is weather, not wallpaper, and the scrim in
 * night-city.css never changes, so body text contrast is the same on every
 * route.
 *
 * Two layers, so a route change cross-fades instead of snapping: the outgoing
 * still keeps its own element while it fades, and only then is it dropped.
 */
const SCENES: [RegExp, string][] = [
  [/^\/$/, ART.sunsetCity],
  [/^\/tasks/, ART.districts],
  [/^\/missions/, ART.standoff],
  [/^\/ranks/, ART.custody],
  [/^\/leaderboard/, ART.custody],
  [/^\/register/, ART.assemble],
  [/^\/admin/, ART.nightCity],
];

export function sceneFor(path: string, fallback = ART.nightCity): string {
  for (const [pattern, scene] of SCENES) {
    if (pattern.test(path)) return scene;
  }
  return fallback;
}

export function Grounds({ src }: { src?: string }) {
  const path = usePathname() ?? "";
  const scene = src ?? sceneFor(path);
  // Newest first. Length 2 means a fade is in flight.
  const [layers, setLayers] = useState<string[]>(() => [scene]);

  useEffect(() => {
    setLayers((current) => (current[0] === scene ? current : [scene, ...current]));
    const t = window.setTimeout(() => setLayers((current) => current.slice(0, 1)), 900);
    return () => window.clearTimeout(t);
  }, [scene]);

  return (
    <div className="grounds" aria-hidden>
      {layers.map((s, i) => (
        <div
          key={`${s}-${i}`}
          className="grounds-layer"
          data-out={i > 0 ? "true" : undefined}
          style={{ ["--scene" as string]: `url(${s})` }}
        />
      ))}
    </div>
  );
}
