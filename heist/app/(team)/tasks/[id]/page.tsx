import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";

import { BlockSkeleton } from "@/components/player/skeleton";

import { ClueButton, RoundCallButton, SignoffButton } from "@/components/player/actions";
import { CodeLab } from "@/components/player/code-lab";
import { count, money } from "@/components/player/format";
import { getEventState, listApprovalsForTeam } from "@/lib/game";
import { roundBonusPreview } from "@/lib/submissions";
import { getPlayerTasks } from "@/lib/player";
import { requireTeam } from "@/lib/session";
import { missionFrame } from "@/lib/art";

export const instant = false;

export default function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<BlockSkeleton />}>
      <TaskDetail params={params} />
    </Suspense>
  );
}

/** The briefing for one job: frame, job, rules, payout, then the work itself. */
async function TaskDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { team } = await requireTeam();
  const state = await getEventState();
  const approvals = await listApprovalsForTeam(team.teamId);
  const task = (await getPlayerTasks(team, state, approvals)).find((t) => t.id === id);
  if (!task) notFound();

  const done = task.status === "completed";
  const color = task.isEndgame ? "#ff2f87" : task.type === "physical" ? "#2fd0ff" : "#8f7bff";
  const kind = task.isEndgame ? "Final job" : task.type === "physical" ? "Station job" : "Night work";
  const stamp = done
    ? { cls: "done", text: "Pulled off" }
    : task.isEndgame
      ? { cls: "seal", text: "Live now" }
      : task.round === state.currentRound
        ? { cls: "live", text: "Live" }
        : { cls: "lock", text: `Round ${task.round}` };
  const grading = task.grading;

  return (
    <div className={task.isEndgame ? "dtint etint" : undefined} style={{ ["--c" as string]: color }}>
      <Link href="/dashboard" className="back">Back to the log</Link>

      <header className="briefhead">
        <div
          className="mframe"
          style={{ ["--frame" as string]: `url(${missionFrame(task.title, Number(id.replace(/\D/g, "")) % 26)})` }}
          aria-hidden
        />
        <div className="row sp">
          <span className="tag">{kind}</span>
          <span className={`stamp ${stamp.cls}`}>{stamp.text}</span>
        </div>
        <h1>{task.title}</h1>
        <div className="chiprow wrap">
          <span className="badge">Round {task.round}</span>
          <span className="badge">{grading ? "Runs on your device" : "Signed off at the desk"}</span>
        </div>
      </header>

      <div className="meta">
        {task.minutes ? <div><span className="mute small">Clock</span><b>{task.minutes} min</b></div> : null}
        {task.station ? <div><span className="mute small">Spot</span><b>{task.station}</b></div> : null}
        <div><span className="mute small">Heat</span><b>+{count(task.points)} pts</b></div>
        <div><span className="mute small">Take</span><b>+{money(task.money)}</b></div>
      </div>

      {done && (
        <div className="card done">
          Cleared by {task.completedBy ?? "the desk"}
          {task.completedLabel ? ` · ${task.completedLabel}` : ""}. Banked: {count(task.points)} points
          and {money(task.money)}.
        </div>
      )}

      <div className="gsec"><b>The job</b><span className="rule" aria-hidden /></div>
      <p className="quote">{task.description}</p>

      {grading && (
        <div className="card howto">
          <b>How this one is scored</b>
          <p className="small" style={{ margin: "6px 0 0" }}>
            Write the answer in the terminal and press <b>Run</b> as often as you like — it runs on your
            own phone, instantly, and nothing leaves the device. When you are happy with it press{" "}
            <b>Submit this target</b>: the code freezes with a fingerprint, and a volunteer{" "}
            <b>re-runs the same suite on their own device</b> before the desk pays{" "}
            {count(task.points)} points and {money(task.money)}. Submitting a failing answer is allowed —
            the volunteer decides, not your own browser.
          </p>
          <p className="mute small" style={{ margin: "6px 0 0" }}>
            Every test case is delivered to and run by your browser. They are hidden from the screen, not
            from the device — anyone who opens DevTools can read them. That is why your own result is a
            claim, never a score, and why your case set is generated from your crew&apos;s seed.
          </p>
        </div>
      )}

      {task.snippet ? (
        <>
          <div className="gsec"><b>Your worksheet</b><span className="rule" aria-hidden /></div>
          <pre className="code">{task.snippet}</pre>
        </>
      ) : null}

      {grading && grading.cases.length > 0 && (
        <CodeLab
          teamId={team.teamId}
          allotmentId={task.id}
          taskId={String(grading.taskId ?? "")}
          title={task.title}
          entryPoint={grading.entryPoint}
          signature={grading.signature}
          contract={grading.contract}
          languages={grading.languages}
          seed={grading.seed}
          caseCount={grading.caseCount}
          visibleCount={grading.visibleCount}
          cases={grading.cases}
          starters={grading.starters}
          initialCode={grading.draft}
          initialLanguage={grading.draftLanguage}
          submitted={grading.submitted}
          submissionStatus={grading.submissionStatus}
          claimed={grading.claimed}
          cooldownSeconds={grading.cooldownSeconds}
          rejections={grading.rejections}
          deskNote={grading.deskNote}
        />
      )}

      {task.materials.length > 0 && (
        <>
          <div className="gsec"><b>What you need</b><span className="rule" aria-hidden /></div>
          <ul className="plain">{task.materials.map((x) => <li key={x}>{x}</li>)}</ul>
        </>
      )}

      {task.judging.length > 0 && (
        <>
          <div className="gsec"><b>How you&apos;re judged</b><span className="rule" aria-hidden /></div>
          <ul className="plain">{task.judging.map((x) => <li key={x}>{x}</li>)}</ul>
        </>
      )}

      <div className="gsec"><b>The take</b><span className="rule" aria-hidden /></div>
      <div className="card">
        <div className="row sp score"><span>Heat · leaderboard</span><b>+{count(task.points)}</b></div>
        <div className="row sp score"><span>Cash · intel, bribes, the vault</span><b>+{money(task.money)}</b></div>
        <div className="row sp score"><span>One intel</span><b>−{money(task.clueCost)} cash</b></div>
        <p className="mute small" style={{ marginTop: 8 }}>
          Intel is paid for in cash, never in points. Cash never moves the leaderboard.
        </p>
      </div>

      {!done && (
        <>
          <div className="gsec"><b>Stuck?</b><span className="rule" aria-hidden /></div>
          <div className="card">
            {task.hintPurchased ? (
              <div className="cluebox">
                <span className="p-eyebrow">Intel</span>
                <p>{task.hint}</p>
              </div>
            ) : (
              <>
                <p className="mute small" style={{ marginBottom: 10 }}>
                  Buy intel for this job with your own cash.
                </p>
                <ClueButton teamTaskId={task.id} cost={task.clueCost} canAfford={team.money >= task.clueCost} />
              </>
            )}
          </div>
          {grading ? (
            <p className="mute small">
              No sign-off button on this one — submit it above and a volunteer brings it to the desk.
              Station jobs and hand-marked jobs still use the button below.
            </p>
          ) : (
            <SignoffButton
              kind="target"
              refId={task.id}
              requested={task.requested}
              label="Pulled it off? Send it to the desk"
            />
          )}
        </>
      )}

      {!done && grading && (
        <div className="card" style={{ marginTop: 12 }}>
          <b>Every target in this round submitted?</b>
          <p className="mute small" style={{ margin: "6px 0 10px" }}>
            Call a volunteer to a device to re-run them and bank the round bonus. Pressing it can never
            cost you anything — a round that is not finished simply has nothing to award.
          </p>
          <RoundCallButton
            allSubmitted={grading.crewAllSubmitted}
            bonusNow={roundBonusPreview(state).bonus}
            decayPerMinute={roundBonusPreview(state).decay}
          />
        </div>
      )}
    </div>
  );
}
