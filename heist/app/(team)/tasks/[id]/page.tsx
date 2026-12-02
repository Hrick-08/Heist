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

async function TaskDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { team } = await requireTeam();
  const state = await getEventState();
  const approvals = await listApprovalsForTeam(team.teamId);
  const task = (await getPlayerTasks(team, state, approvals)).find((t) => t.id === id);
  if (!task) notFound();

  const done = task.status === "completed";
  const color = task.isEndgame ? "#a58bc9" : task.type === "physical" ? "#c8503e" : "#6c93cf";
  const kind = task.isEndgame ? "Endgame" : task.type === "physical" ? "Physical" : "Technical";
  const grading = task.grading;

  return (
    <div className={task.isEndgame ? "dtint etint" : undefined} style={{ ["--c" as string]: color }}>
      <Link href="/dashboard" className="back">Back to home</Link>
      <div className="chiprow">
        <span className="tag">{kind}</span>
        <span className="badge tiny">Round {task.round}</span>
        {grading ? (
          <span className="badge tiny">Runs in your browser</span>
        ) : (
          <span className="badge tiny">Desk sign-off</span>
        )}
        <span className="badge tiny">
          {done ? "Cleared" : task.round === state.currentRound ? "Live task" : "Open"}
        </span>
      </div>
      <h1>{task.title}</h1>

      <div className="meta">
        {task.minutes ? <div><span className="mute small">Time</span><b>{task.minutes} min</b></div> : null}
        {task.station ? <div><span className="mute small">Station</span><b>{task.station}</b></div> : null}
        <div><span className="mute small">Points</span><b>+{count(task.points)} pts</b></div>
        <div><span className="mute small">Cash</span><b>+{money(task.money)}</b></div>
      </div>

      {done && (
        <div className="card done">
          Cleared by {task.completedBy ?? "the desk"}
          {task.completedLabel ? ` · ${task.completedLabel}` : ""}. You earned {count(task.points)} points
          and {money(task.money)}.
        </div>
      )}

      <h2>The job</h2>
      <p className="quote">{task.description}</p>

      {grading && (
        <div className="card howto">
          <b>How this target is marked</b>
          <p className="small" style={{ margin: "6px 0 0" }}>
            Write the answer in the editor and press <b>Run</b> as often as you like — it runs on your own
            device, instantly, and nothing is sent anywhere. When you are done press{" "}
            <b>Submit this target</b>: your code freezes with a fingerprint, and a volunteer{" "}
            <b>re-runs the same suite on their own phone</b> before the desk pays{" "}
            {count(task.points)} points and {money(task.money)}. Submitting a failing answer is allowed —
            the volunteer decides, not your own browser.
          </p>
          <p className="mute small" style={{ margin: "6px 0 0" }}>
            Every test case is delivered to and run by your browser. They are hidden from the screen, not
            from the device — anyone who opens DevTools can read them. That is why the crew&apos;s own result
            is a claim, never a score, and why your case set is generated from your own seed.
          </p>
        </div>
      )}

      {task.snippet ? (
        <>
          <h2>Your worksheet</h2>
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
          <h2>What you need</h2>
          <ul className="plain">{task.materials.map((x) => <li key={x}>{x}</li>)}</ul>
        </>
      )}

      {task.judging.length > 0 && (
        <>
          <h2>How you&apos;re judged</h2>
          <ul className="plain">{task.judging.map((x) => <li key={x}>{x}</li>)}</ul>
        </>
      )}

      <h2>Rewards</h2>
      <div className="card">
        <div className="row sp score"><span>Points (leaderboard)</span><b>+{count(task.points)}</b></div>
        <div className="row sp score"><span>Cash (clues, bribes, endgame)</span><b>+{money(task.money)}</b></div>
        <div className="row sp score"><span>Clue price</span><b>−{money(task.clueCost)} cash</b></div>
        <p className="mute small" style={{ marginTop: 8 }}>
          Clues are paid for in cash, never points. Cash never affects the leaderboard.
        </p>
      </div>

      {!done && (
        <>
          <h2>Stuck?</h2>
          <div className="card">
            {task.hintPurchased ? (
              <div className="cluebox">
                <span className="p-eyebrow">Clue</span>
                <p>{task.hint}</p>
              </div>
            ) : (
              <>
                <p className="mute small" style={{ marginBottom: 10 }}>
                  Buy the clue for this task with your cash.
                </p>
                <ClueButton teamTaskId={task.id} cost={task.clueCost} canAfford={team.money >= task.clueCost} />
              </>
            )}
          </div>
          {grading ? (
            <p className="mute small">
              No need to request sign-off for this one — submit it above and a volunteer brings it to the
              desk. Physical and hand-marked targets still use the button below.
            </p>
          ) : (
            <SignoffButton
              kind="target"
              refId={task.id}
              requested={task.requested}
              label="Task completed? Request sign-off"
            />
          )}
        </>
      )}

      {!done && grading && (
        <div className="card" style={{ marginTop: 12 }}>
          <b>Finished all your targets?</b>
          <p className="mute small" style={{ margin: "6px 0 10px" }}>
            Call a volunteer to a device to verify them and bank this round&apos;s speed bonus. Pressing it
            can never cost you anything — an unfinished round simply has nothing to award.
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
