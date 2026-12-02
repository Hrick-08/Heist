"use client";

import { useEffect } from "react";

import { GRADER_PRELOAD, SW_PRECACHE } from "@/lib/grader/env";

/*
 * Service Worker registration for the grading runtimes.
 *
 * The warning a crew actually needs: the first Python target costs about
 * 13.8 MB of download, once, and it is held in the cache afterwards — including
 * when the venue Wi-Fi dies mid-round. We say so instead of silently eating a
 * phone's data.
 */
export function RuntimePrecache({ notice }: { notice: boolean }) {
  useEffect(() => {
    if (!SW_PRECACHE) return;
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const timer = window.setTimeout(() => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
        // No SW just means no offline runtimes. Never surface it as an error.
      });
    }, 4000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (GRADER_PRELOAD !== "eager") return;
    let alive = true;
    // "eager" warms Python in the background so the first Python target is instant.
    void import("@/lib/grader/run-py")
      .then((m) => m.preloadPython())
      .catch(() => {
        if (alive) {
          /* lazy enough: the target page will offer a Warm up button */
        }
      });
    return () => {
      alive = false;
    };
  }, []);

  if (!notice || GRADER_PRELOAD === "eager") return null;
  return (
    <p className="mute small" style={{ marginTop: 10 }}>
      First Python target downloads about 13.8 MB of runtime, once, from this site — then it is cached and
      works even if the Wi-Fi dies. SQL targets add about 1.6 MB. Nothing is uploaded: your code and your
      results stay on this device.
    </p>
  );
}
