import Link from "next/link";
import type { ReactNode } from "react";

import { PublicLogo, PublicShell } from "@/components/public/shell";
import { ART } from "@/lib/art";
import { AuthParallax } from "./parallax";

import "@/app/auth.css";
import "@/app/auth-night.css";

type Variant = "team" | "admin" | "register";

export function AuthShell({
  variant,
  registrationOpen = false,
  children,
}: {
  variant: Variant;
  /** Hides the Leaderboard shortcut up top, same as the public header/footer. */
  registrationOpen?: boolean;
  children: ReactNode;
}) {
  const team = variant === "team" || variant === "register";
  const register = variant === "register";
  const admin = variant === "admin";
  /* One still per door: the crew door at dusk, the control room at night, the
     register with a crew being built. auth-night.css holds the scrim, so the
     form stays legible whatever the photo does behind it. */
  const door = register ? ART.assemble : admin ? ART.nightCity : ART.sunsetCity;
  return (
    <PublicShell
      className={`au au-${register ? "team au-register" : variant}`}
      style={{ ["--door" as string]: `url(${door})` }}
      grounds={false}
    >
      <AuthParallax>
        <div className="lay" style={{ ["--d" as string]: 6 }}>
          <span className="au-fade" />
        </div>
        {admin && <span className="au-tape top" />}
        {admin && <span className="au-tape" />}
      </AuthParallax>

      <main className="au-wrap">
        <section className="au-story">
          <PublicLogo />
          {register ? (
            <>
              <span className="au-eyebrow">Crew sign-up</span>
              <h2 className="au-big">
                Build your
                <br />
                <em>crew.</em>
              </h2>
              <p className="au-lede">
                Four to five people, one leader, one photo. Submit your crew&rsquo;s details below —
                we will email the leader if your crew is selected to play.
              </p>
              <ul className="au-facts">
                <li><b>4–5</b><span>per crew</span></li>
                <li><b>40</b><span>crews picked</span></li>
                <li><b>1</b><span>leader logs in</span></li>
              </ul>
            </>
          ) : team ? (
            <>
              <span className="au-eyebrow">Crew access</span>
              <h2 className="au-big">
                Forty crews.
                <br />
                <em>One vault.</em>
              </h2>
              <p className="au-lede">
                Four rounds, one prize and a city that is already watching. Sign in to see your
                tasks, your cash and who the Police want next.
              </p>
              <ul className="au-facts">
                <li><b>40</b><span>crews</span></li>
                <li><b>4</b><span>rounds</span></li>
                <li><b>1</b><span>vault</span></li>
              </ul>
            </>
          ) : (
            <>
              <span className="au-eyebrow">Restricted · event control</span>
              <h2 className="au-big">
                Control
                <br />
                <em>Room</em>
              </h2>
              <p className="au-lede">
                Sign off crew tasks, push Dexter missions, run the rounds and manage the task pool.
              </p>
              <ul className="au-facts chips">
                <li><span>Approvals</span></li>
                <li><span>Dexter missions</span></li>
                <li><span>Rounds</span></li>
                <li><span>Task pool</span></li>
              </ul>
            </>
          )}
        </section>

        <section className="au-side">
          <div className="au-top">
            <Link href="/">← Back to the briefing</Link>
            {register ? (
              // Top right, above the fold: crews see the sign-in door before the form.
              <Link href="/login" className="au-cta">
                Already have a Team ID?
                <span aria-hidden>→</span>
              </Link>
            ) : (
              !registrationOpen && !register && <Link href="/leaderboard">Leaderboard</Link>
            )}
          </div>

          {children}

          {/* The control room has no door here — /admin/login is typed into the URL by design. */}
          {!team && !register && (
            <Link href="/login" className="au-door">
              <span aria-hidden>←</span>
              Back to crew login
            </Link>
          )}
        </section>
      </main>
    </PublicShell>
  );
}
