import { Suspense } from "react";

import { LiveSync } from "@/components/player/live-sync";
import { PlayerNav } from "@/components/player/nav";
import { RuntimePrecache } from "@/components/player/runtime-precache";
import { SignOutFooter } from "@/components/player/signout-footer";
import { TopBar } from "@/components/player/top-bar";
import { getShellData } from "@/lib/player";
import { ART } from "@/lib/art";
import { fontVars } from "@/lib/fonts";
import { requireTeam } from "@/lib/session";

import "./player.css";
import "./night-city.css";

export const instant = false;

export default async function TeamLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // The guard lives in the layout (not inside a Suspense boundary) so an
  // unauthenticated request is redirected instead of rendering a half shell.
  const { team } = await requireTeam();
  const { state, ledger, pointsLedger, snap } = await getShellData(team);

  return (
    <div
      className={`pl nc ${fontVars}`}
      /* One city behind the app. It is held at ~6% through a scrim, so it reads as
         weather rather than as a wallpaper, and text contrast never changes. */
      style={{ ["--grounds" as string]: `url(${ART.nightCity})` }}
    >
      <div className="grain" aria-hidden />
      <TopBar
        teamId={team.teamId}
        name={team.name}
        hasPhoto={Boolean(team.leader.photo)}
        points={team.points}
        cash={team.money}
        round={state.currentRound}
        totalRounds={state.totalRounds}
        ledger={ledger}
        pointsLedger={pointsLedger}
        snap={snap}
      />
      <LiveSync />
      <RuntimePrecache notice />
      <Suspense fallback={null}>
        <PlayerNav />
      </Suspense>
      <main className="app">
        {children}
        <SignOutFooter />
      </main>
    </div>
  );
}
