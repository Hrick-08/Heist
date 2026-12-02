"use client";

import Link from "next/link";
import { useState } from "react";

import { missionFrame } from "@/lib/art";
import type { PlayerTask, TaskType } from "@/lib/types";
import { ClueButton, FundHeistButton, SignoffButton } from "./actions";
import { money } from "./format";
import { Bolt, Coin, Pin } from "./icons";

/**
 * The mission log. Two kinds of job, and they are labelled the way the crew
 * hears them on the day: a station job is run by a volunteer with a prop, night
 * work is done at a terminal. The letter in the tile is just its place in the
 * list - it gives each row something to be called by.
 */
const KIND: Record<TaskType, { label: string; color: string }> = {
  physical: { label: "Station job", color: "#ffb020" },
  technical: { label: "Night work", color: "#4c8dff" },
};

const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/**
 * A night-work title arrives from the task sheet as one line:
 * "T-21 Broken JSON Payload · JSON / Syntax · 5 min". On a mission card those
 * three facts belong in three places - the code in the tile, the skill under the
 * name, the clock in the chips - so the row can be read at a walk past.
 */
const SHEET_TITLE = /^(T-\d+)\s+(.*?)(?:\s*·\s*([^·]+?))?\s*·\s*(\d+)\s*min\s*$/i;
function missionTitle(title: string) {
  const m = SHEET_TITLE.exec(title.trim());
  if (!m) return { code: null, name: title, skill: null };
  return { code: m[1].toUpperCase(), name: m[2].trim(), skill: m[3]?.trim() ?? null };
}

export interface EndgameVault {
  cost: number;
  canAfford: boolean;
}

export function TaskList({
  tasks,
  cash,
  currentRound,
  vault,
}: {
  tasks: PlayerTask[];
  cash: number;
  currentRound: number;
  /** Set while the endgame is still sealed. */
  vault: EndgameVault | null;
}) {
  const [f, setF] = useState<TaskType | "all">("all");
  // The endgame is pinned above the filters, so it never scrolls away or gets filtered out.
  const endgame = tasks.find((t) => t.isEndgame) ?? null;
  const regular = tasks.filter((t) => !t.isEndgame);
  const list = regular.filter((t) => f === "all" || t.type === f);
  const kinds = (Object.keys(KIND) as TaskType[]).filter((k) =>
    regular.some((t) => t.type === k),
  );

  return (
    <>
      {(vault || endgame) && (
        <div className="pinned" aria-label="Pinned endgame job">
          <span className="pintag">
            <Pin /> Pinned · The last job
          </span>
          {vault ? (
            <div className="mcard sealed" style={{ ["--c" as string]: "#ff2f87" }}>
              <div className="mlink">
                <div className="chiprow">
                  <span className="tag">Final job</span>
                  <span className="stamp seal">Sealed</span>
                </div>
                <h3>The Big Heist</h3>
                <p className="mute">
                  One vault, one shot. Points decide who wins the day; cash is the only thing
                  that opens the door. Pay in, get the final setup, and a volunteer walks you
                  through it.
                </p>
              </div>
              <div className="mact">
                <p className="mute small">One payment opens the vault and assigns your final job.</p>
                <FundHeistButton cost={vault.cost} canAfford={vault.canAfford} />
              </div>
            </div>
          ) : endgame ? (
            <TaskCard task={endgame} cash={cash} currentRound={currentRound} pinned index={0} />
          ) : null}
        </div>
      )}

      <div className="fchips" aria-label="Filter jobs">
        <button className={f === "all" ? "fchip on" : "fchip"} onClick={() => setF("all")}>
          All jobs <i>{regular.length}</i>
        </button>
        {kinds.map((k) => (
          <button key={k} className={f === k ? "fchip on" : "fchip"} onClick={() => setF(k)}>
            {KIND[k].label} <i>{regular.filter((t) => t.type === k).length}</i>
          </button>
        ))}
      </div>

      {list.length === 0 && (
        <p className="empty">
          Nothing in the log yet. Jobs go out when a round opens — the control room posts them.
        </p>
      )}

      <ul className="list mlog">
        {list.map((t, i) => (
          <li key={t.id}>
            <TaskCard task={t} cash={cash} currentRound={currentRound} index={i} />
          </li>
        ))}
      </ul>
    </>
  );
}

function TaskCard({
  task: t,
  cash,
  currentRound,
  pinned = false,
  index,
}: {
  task: PlayerTask;
  cash: number;
  currentRound: number;
  pinned?: boolean;
  index: number;
}) {
  const done = t.status === "completed";
  const kind = KIND[t.type];
  const color = t.isEndgame ? "#ff2f87" : kind.color;
  const { code, name, skill } = missionTitle(t.title);
  const auto = t.grading?.mode === "auto";
  const stamp = done
    ? { cls: "done", text: "Pulled off" }
    : t.isEndgame
      ? { cls: "seal", text: "Live now" }
      : t.round === currentRound
        ? { cls: "live", text: "Live" }
        : { cls: "lock", text: `Round ${t.round}` };

  return (
    <div
      className={`mcard ${done ? "done" : "open"}${pinned ? " endgame" : ""}`}
      style={{ ["--c" as string]: color, ["--frame" as string]: `url(${missionFrame(t.title, index)})` }}
    >
      <div className="mframe" aria-hidden />
      <Link href={`/tasks/${t.id}`} className="mlink">
        <div className="row sp">
          <div className="chiprow">
            <span className="mlletter" aria-hidden>
              {t.isEndgame ? "!" : code ? code.replace(/\D/g, "") : LETTERS[index] ?? "•"}
            </span>
            <span className="tag">{t.isEndgame ? "Final job" : kind.label}</span>
            {code ? <span className="mlcode">{code}</span> : null}
          </div>
          <span className={`stamp ${stamp.cls}`}>{stamp.text}</span>
        </div>
        <h3>{name}</h3>
        {skill ? <p className="mlskill">{skill}</p> : null}
        <p className="mute">{t.description}</p>
        <div className="row sp mfoot">
          <span className="mute small">{t.station}</span>
          <div className="rewards" style={{ margin: 0 }}>
            <span className={done ? "reward ok" : "reward"}>
              <Bolt size={20} />
              {done ? `Banked ${t.points} pts` : `+${t.points} pts`}
            </span>
            <span className={done ? "reward ok" : "reward"}>
              <Coin size={20} />+{money(t.money)}
            </span>
            {t.minutes ? <span className="reward">{t.minutes} min</span> : null}
          </div>
        </div>
      </Link>

      {done ? (
        <p className="mute small">
          Signed off at the desk by {t.completedBy ?? "control"}
          {t.completedLabel ? ` · ${t.completedLabel}` : ""}
        </p>
      ) : (
        <div className="mact">
          <p className="mute small">
            {auto
              ? "Solved in the terminal on the job page - submit it there and a volunteer re-runs it."
              : "Done with it? Send it to the desk and a volunteer will check it."}
          </p>
          {t.hintPurchased ? (
            <div className="cluebox">
              <span className="p-eyebrow">Intel</span>
              <p>{t.hint}</p>
            </div>
          ) : (
            <ClueButton teamTaskId={t.id} cost={t.clueCost} canAfford={cash >= t.clueCost} />
          )}
          {auto ? null : (
            <SignoffButton
              kind="target"
              refId={t.id}
              requested={t.requested}
              label="Finished? Send it to the desk"
            />
          )}
        </div>
      )}
    </div>
  );
}
