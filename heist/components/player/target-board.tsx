"use client";

import Link from "next/link";

import { RoundCallButton } from "@/components/player/actions";
import type { TechnicalBoard } from "@/lib/player";

/*
 * "My technical targets" — the five targets this crew was dealt, what their own
 * device said about each one, and what the desk has verified.
 *
 * The primary action is the round call. It is deliberately harmless: a call with
 * missing or failing targets has nothing to award, and nothing is taken away.
 */
export function TargetBoard({ board }: { board: TechnicalBoard }) {
  const statusLabel: Record<string, string> = {
    draft: "not submitted",
    submitted: "submitted · waiting",
    verified: "verified",
    rejected: "desk unlocked it",
    desk: "signed off at the desk",
  };
  const statusClass: Record<string, string> = {
    draft: "b-draft",
    submitted: "b-wait",
    verified: "b-done",
    rejected: "b-back",
    desk: "b-desk",
  };

  if (board.rows.length === 0) return null;

  return (
    <section className="tboard" id="targets">
      <div className="tb-head">
        <div>
          <h2>My technical targets</h2>
          <p className="mute small">
            {board.verified} of {board.total} verified by a volunteer · {board.submitted} of {board.total}{" "}
            submitted
          </p>
        </div>
        <div className="tb-bonus" title="The speed bonus decays from the moment the round's targets were dealt">
          <b className="c-pts">+{board.bonus.value} pts</b>
          <span className="mute small">
            {board.bonus.live
              ? `${board.bonus.pool} pool − ${board.bonus.decay}/min · ${board.bonus.minutes} min gone · floor ${board.bonus.floor}`
              : `starts when the round opens · floor ${board.bonus.floor}`}
          </span>
        </div>
      </div>

      <ul className="tb-rows">
        {board.rows.map((row) => (
          <li key={row.id} className="tb-row">
            <Link href={row.href} className="tb-title">
              {row.title}
            </Link>
            <span className={`tb-badge ${statusClass[row.status] ?? "b-draft"}`}>
              {statusLabel[row.status] ?? row.status}
            </span>
            {row.claimed ? (
              <span className="mute small">
                your device: {row.claimed.passed}/{row.claimed.total}
              </span>
            ) : null}
            <span className="mute small">
              {row.language === "desk" ? "at the desk" : row.language} · +{row.points} pts
            </span>
          </li>
        ))}
      </ul>

      {board.call?.status === "awarded" ? (
        <div className="card tb-call done">
          <b>Round called · bonus paid +{board.call.bonus} pts</b>
          <p className="mute small" style={{ margin: "4px 0 0" }}>
            {board.verified} of {board.total} targets verified. Anything still unverified can be fixed and
            submitted — the bonus itself is already banked.
          </p>
        </div>
      ) : board.call ? (
        <div className="card tb-call waiting">
          <b>Waiting for a volunteer</b>
          <p className="mute small" style={{ margin: "4px 0 0" }}>
            You called in {new Date(board.call.calledAt).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true })}. Keep working — a
            volunteer re-runs your submitted targets on their device, then the desk awards the bonus once
            every target is verified. Nothing was scored and nothing was lost when you called.
          </p>
        </div>
      ) : board.enabled ? (
        <div className="tb-cta">
          <RoundCallButton
            allSubmitted={board.allSubmitted}
            bonusNow={board.bonus.value}
            decayPerMinute={board.bonus.decay}
          />
        </div>
      ) : (
        <p className="mute small">
          Automatic grading is switched off right now — take your answers to the desk as usual.
        </p>
      )}
    </section>
  );
}
