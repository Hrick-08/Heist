"use client";

import { useState } from "react";

import {
  seedAction,
  swapTaskPoolAction,
  syncWantedAction,
  updateSettingsAction,
} from "@/lib/actions/admin-actions";
import { money } from "./format";
import { useAdmin } from "./provider";
import { PageHead, Panel, Stat } from "./ui";

/*
 * Runtime asset health. The Python and SQLite runtimes are self-hosted under
 * /public; if one of them is missing, nobody should discover it mid-round.
 */
function RuntimeHealth() {
  const [state, setState] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const check = async () => {
    setBusy(true);
    const targets: [string, string][] = [
      ["Python runtime", "/pyodide/pyodide.js"],
      ["Python stdlib", "/pyodide/pyodide-lock.json"],
      ["SQLite runtime", "/sqljs/sql-wasm.js"],
      ["SQLite wasm", "/sqljs/sql-wasm.wasm"],
    ];
    const next: Record<string, string> = {};
    await Promise.all(
      targets.map(async ([label, path]) => {
        try {
          const res = await fetch(path, { method: "HEAD", cache: "no-store" });
          next[label] = res.ok ? "ok" : `HTTP ${res.status}`;
        } catch {
          next[label] = "unreachable";
        }
      }),
    );
    setState(next);
    setBusy(false);
  };
  return (
    <div className="setrow" style={{ marginTop: 12 }}>
      <div>
        <b>Runtime assets</b>
        <div className="mute small">
          {Object.keys(state).length === 0
            ? "Self-hosted under /public — never a CDN. Check they are all reachable before a round."
            : Object.entries(state)
                .map(([label, status]) => `${label}: ${status}`)
                .join(" · ")}
        </div>
      </div>
      <button className="btn ghost sm" onClick={check} disabled={busy}>
        {busy ? "Checking…" : "Check runtimes"}
      </button>
    </div>
  );
}

export interface SettingsValues {
  maxTeams: number;
  totalRounds: number;
  physicalPerRound: number;
  technicalPerRound: number;
  hintCostMultiplier: number;
  wantedRemovalCost: number;
  endgameCost: number;
  eventLive: boolean;
  /* Grading. Behaviour lives here, not in env, so it can be retuned mid-event
     without a rebuild. */
  autoGradingEnabled: boolean;
  bonusPool1: number;
  bonusPool2: number;
  bonusPool3: number;
  bonusDecayPerMinute: number;
  bonusFloor: number;
  resubmitCooldownSeconds: number;
}

const DEFAULTS: SettingsValues = {
  maxTeams: 20,
  totalRounds: 3,
  physicalPerRound: 2,
  technicalPerRound: 1,
  hintCostMultiplier: 1,
  wantedRemovalCost: 2500,
  endgameCost: 5000,
  eventLive: true,
  autoGradingEnabled: true,
  bonusPool1: 50,
  bonusPool2: 75,
  bonusPool3: 100,
  bonusDecayPerMinute: 1,
  bonusFloor: 10,
  resubmitCooldownSeconds: 60,
};

type NumKey = Exclude<keyof SettingsValues, "eventLive" | "autoGradingEnabled">;
const FIELDS: { k: NumKey; label: string; step?: number; min?: number; max?: number; help?: string }[] = [
  { k: "maxTeams", label: "Crew slots", min: 1, help: "No more crews can be switched into the heist past this limit." },
  { k: "totalRounds", label: "Total rounds", min: 1, max: 8 },
  { k: "physicalPerRound", label: "Physical tasks per round", min: 0, help: "Shared by every crew." },
  { k: "technicalPerRound", label: "Technical tasks per round", min: 0, help: "Dealt one to one crew." },
  { k: "hintCostMultiplier", label: "Clue price multiplier", step: 0.1, min: 0 },
  { k: "wantedRemovalCost", label: "Bribe cost to clear a wanted poster", step: 100, min: 0 },
  { k: "endgameCost", label: "Endgame funding cost", step: 100, min: 0 },
];

const GRADING_FIELDS: { k: NumKey; label: string; step?: number; min?: number; max?: number; help?: string }[] = [
  { k: "bonusPool1", label: "Round 1 speed bonus (max)", min: 0, help: "What the bonus starts at when the round's targets are dealt." },
  { k: "bonusPool2", label: "Round 2 speed bonus (max)", min: 0 },
  { k: "bonusPool3", label: "Round 3 speed bonus (max)", min: 0 },
  { k: "bonusDecayPerMinute", label: "Bonus decay per minute", step: 0.5, min: 0, help: "Points the bonus loses each minute after the round opens." },
  { k: "bonusFloor", label: "Bonus floor", min: 0, help: "The bonus never drops below this. There is no ceiling on how long a crew may take." },
  { k: "resubmitCooldownSeconds", label: "Resubmit cooldown (seconds)", min: 0, help: "A cooldown between two submissions of the same target. Never a penalty." },
];

export function SettingsView({ saved }: { saved: SettingsValues }) {
  const { run, ask } = useAdmin();
  const [s, setS] = useState<SettingsValues>(saved);
  const [base, setBase] = useState<SettingsValues>(saved);
  const [saving, setSaving] = useState(false);

  // If the saved values change underneath us (another operator, or after saving), reset the baseline.
  const savedKey = JSON.stringify(saved);
  const [seenKey, setSeenKey] = useState(savedKey);
  if (savedKey !== seenKey) {
    setSeenKey(savedKey);
    setBase(saved);
    if (JSON.stringify(s) === JSON.stringify(base)) setS(saved);
  }

  const dirty = JSON.stringify(s) !== JSON.stringify(base);
  const invalid = [...FIELDS, ...GRADING_FIELDS].some((f) => !Number.isFinite(s[f.k]));
  const save = async () => {
    setSaving(true);
    try {
      const res = await run(updateSettingsAction, { ...s });
      if (res.ok) setBase(s);
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHead eyebrow="Event configuration" title="Settings">
        Tune the slots, the economy and the task counts.
      </PageHead>

      <div className="stats">
        <Stat label="Crew slots" value={s.maxTeams} tone="red" sub="First come first served" />
        <Stat label="Tasks per round" value={`${s.physicalPerRound} + ${s.technicalPerRound}`} tone="blue" sub="Physical (shared) + technical (unique)" />
        <Stat label="Bribe cost" value={money(s.wantedRemovalCost)} tone="gold" sub="To leave the wanted list" />
        <Stat label="Endgame cost" value={money(s.endgameCost)} tone="purple" sub="To fund the final heist" />
      </div>

      <Panel title="Game rules" sub="Changes apply from the moment you save." accent="blue">
        <div className="form" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
          {FIELDS.map((f) => (
            <label key={f.k} className="field">
              <span>{f.label}</span>
              <input
                type="number"
                min={f.min}
                max={f.max}
                step={f.step ?? 1}
                value={Number.isFinite(s[f.k]) ? s[f.k] : ""}
                onChange={(e) => setS({ ...s, [f.k]: e.target.value === "" ? NaN : Number(e.target.value) })}
              />
              {f.help && <small className="mute">{f.help}</small>}
            </label>
          ))}
          <label className="check" style={{ alignSelf: "center" }}>
            <input type="checkbox" checked={s.eventLive} onChange={(e) => setS({ ...s, eventLive: e.target.checked })} />
            Event is live
          </label>
        </div>
        <div className="row" style={{ marginTop: 16 }}>
          <button className="link" style={{ padding: 0 }} onClick={() => setS(DEFAULTS)}>
            Fill in the starting defaults
          </button>
        </div>
      </Panel>

      <div style={{ height: 14 }} />
      <Panel
        title="In-browser grading"
        sub="Crews write and run their answers on their own devices. Scores still move only when a volunteer re-runs a frozen answer at the desk and an operator records it — switching grading off simply falls back to the old desk flow."
        accent="blue"
      >
        <div className="form" style={{ gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))" }}>
          <label className="check" style={{ alignSelf: "center" }}>
            <input
              type="checkbox"
              checked={s.autoGradingEnabled}
              onChange={(e) => setS({ ...s, autoGradingEnabled: e.target.checked })}
            />
            Crew editors and submissions are enabled
          </label>
          {GRADING_FIELDS.map((f) => (
            <label key={f.k} className="field">
              <span>{f.label}</span>
              <input
                type="number"
                min={f.min}
                max={f.max}
                step={f.step ?? 1}
                value={Number.isFinite(s[f.k]) ? s[f.k] : ""}
                onChange={(e) => setS({ ...s, [f.k]: e.target.value === "" ? NaN : Number(e.target.value) })}
              />
              {f.help && <small className="mute">{f.help}</small>}
            </label>
          ))}
        </div>
        <p className="mute small" style={{ marginTop: 10 }}>
          Nothing in this feature can subtract points. There is no penalty for calling a volunteer, for
          submitting a failing answer, or for taking a long time — only a smaller bonus.
        </p>
        <RuntimeHealth />
      </Panel>

      <div style={{ height: 14 }} />
      <Panel title="Maintenance" sub="Load the published pool, seed the starter data, or re-post the wanted board." accent="gold" flush>
        <div className="setrow">
          <div>
            <b>Load the published target pool</b>
            <div className="mute small">
              Replaces the working pool with the published Cash, Chaos &amp; Code targets — the coding tiers and the six station games — and sets the format to three rounds and twenty crew slots. A restore point is taken first, so Undo puts the old pool and settings back.
            </div>
          </div>
          <button
            className="btn ghost sm"
            onClick={() =>
              ask({
                title: "Replace the target pool?",
                body: "Targets no crew has cleared leave the pool for good, along with the allotments pointing at them. Anything a crew has already banked stays, switched off, so scoreboards still add up. Current-round targets are not handed out again automatically — allocate them when you are ready.",
                cta: "Replace pool",
                tone: "red",
                onYes: async () => {
                  await run(swapTaskPoolAction, {});
                },
              })
            }
          >
            Load published pool
          </button>
        </div>
        <div className="setrow">
          <div>
            <b>Seed the task pool</b>
            <div className="mute small">
              Adds the starter tasks and six Dexter missions. Existing records are never overwritten, so it is safe to run more than once.
            </div>
          </div>
          <button className="btn ghost sm" onClick={() => run(seedAction, {})}>
            Seed pool
          </button>
        </div>
        <div className="setrow">
          <div>
            <b>Sync wanted (top 3)</b>
            <div className="mute small">Posts the top three crews on the leaderboard to the wanted board.</div>
          </div>
          <button className="btn ghost sm" onClick={() => run(syncWantedAction, {})}>
            Sync wanted
          </button>
        </div>
      </Panel>

      {dirty && (
        <div className="savebar" role="status">
          <span>{invalid ? "Fill in every number before saving" : "You have unsaved changes"}</span>
          <span className="row" style={{ gap: 8 }}>
            <button className="btn ghost sm" onClick={() => setS(base)} disabled={saving}>
              Discard
            </button>
            <button className="btn sm" style={{ background: "var(--ink)", color: "var(--paper)" }} onClick={save} disabled={saving || invalid}>
              {saving ? "Saving…" : "Save settings"}
            </button>
          </span>
        </div>
      )}
    </>
  );
}
