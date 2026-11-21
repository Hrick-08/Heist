"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getCrewDetailsAction, type CrewDetails } from "@/lib/actions/admin-read";
import { Avatar } from "./avatar";
import { money, num, STATUS_TAG } from "./format";
import { Bolt, Coin } from "./icons";
import { useAdmin } from "./provider";

/**
 * The whole crew record, expanded inline beneath a row in the crews table.
 * Data is fetched fresh each time the panel opens via an admin-only action.
 */
export function CrewDetailsPanel({ teamId }: { teamId: string }) {
  const { toast } = useAdmin();
  const [data, setData] = useState<CrewDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getCrewDetailsAction(teamId)
      .then((res) => {
        if (!active) return;
        if (res) setData(res);
        else toast("That crew could not be found.", "err");
      })
      .catch(() => {
        if (active) toast("Could not load the crew details.", "err");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [teamId, toast]);

  if (loading && !data) return <div className="skl" style={{ height: 200 }} />;
  if (!data) return <div className="dempty">No details available for this crew.</div>;

  const t = data.team;
  const [label, tone] = STATUS_TAG[t.status] ?? STATUS_TAG.registered;
  const cleared = data.tasks.filter((x) => x.done).length;
  const rounds = [...new Set(data.tasks.map((x) => x.round))].sort((a, b) => a - b);

  return (
    <div className="detailcard">
      <div className="detailhead">
        <Avatar teamId={t.teamId} hasPhoto={t.hasPhoto} size={48} label={t.name} />
        <div className="grow">
          <h3>{t.name}</h3>
          <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
            <span className="mute small num">{t.teamId}</span>
            <span className={`tag ${tone}`}>{label}</span>
            {t.wanted && <span className="tag red">Wanted</span>}
            <span className="tag">Round {t.round}</span>
            {t.eliminatedInRound && <span className="mute small">out in R{t.eliminatedInRound}</span>}
            <span className="mute small">joined {t.createdAt}</span>
          </div>
        </div>
        <Link href={`/admin/teams/${t.teamId}`} className="btn ghost sm">
          Full crew page
        </Link>
      </div>

      <div className="dstats">
        <div className="dstat"><span>Points</span><b className="ptsv num">{num(t.points)}</b></div>
        <div className="dstat"><span>Cash</span><b className="cashv num">{money(t.money)}</b></div>
        <div className="dstat"><span>Tasks cleared</span><b className="num">{cleared}/{data.tasks.length}</b></div>
        <div className="dstat"><span>Clues bought</span><b className="num">{t.hintsUsed}</b></div>
        <div className="dstat"><span>Endgame</span><b style={{ fontSize: 16 }}>{t.endgameUnlocked ? "Armed" : "Not funded"}</b></div>
        {t.finalPoints !== null && <div className="dstat"><span>Final points</span><b className="num">{num(t.finalPoints)}</b></div>}
      </div>

      <div className="dsec">
        <h4>Crew record</h4>
        <div className="dgrid">
          <div className="mrow">
            <b>{t.leader.name || "—"} <span className="tag">Leader</span></b>
            <span className="mute small">{t.leader.email || "no email"}{t.leader.phone ? ` · ${t.leader.phone}` : ""}</span>
            {t.leader.role && <span className="mute small">{t.leader.role}</span>}
          </div>
          {t.members.map((m, i) => (
            <div key={`${m.name}-${i}`} className="mrow">
              <b>{m.name || `Member ${i + 1}`}</b>
              <span className="mute small">{m.email || "no email"}{m.phone ? ` · ${m.phone}` : ""}</span>
              {m.role && <span className="mute small">{m.role}</span>}
            </div>
          ))}
        </div>
        <div className="dline" style={{ marginTop: 10 }}>
          <span>Login email</span><b>{t.loginEmail}</b>
        </div>
        <div className="dline">
          <span>Passcode</span><b><code>{t.passcode || "not set"}</code></b>
        </div>
      </div>

      <div className="dsec">
        <h4>Tasks ({cleared}/{data.tasks.length} cleared)</h4>
        {rounds.length === 0 ? (
          <div className="dempty">No tasks allocated to this crew yet.</div>
        ) : (
          rounds.map((round) => (
            <div key={round} style={{ marginBottom: 10 }}>
              <span className="section-t">Round {round}</span>
              {data.tasks.filter((x) => x.round === round).map((x) => (
                <div key={x.id} className="vrow">
                  <div className="grow">
                    <b>{x.title}</b>
                    <div className="row wrap" style={{ gap: 6, marginTop: 5 }}>
                      <span className={`tag ${x.type === "technical" ? "blue" : "red"}`}>{x.type}</span>
                      {x.isEndgame && <span className="tag purple">endgame</span>}
                      <span className={x.done ? "tag cash" : "tag"}>{x.done ? "Completed" : "Pending"}</span>
                      <span className="reward pts"><Bolt size={12} />{num(x.points)}</span>
                      <span className="reward cashr"><Coin size={13} />{money(x.money)}</span>
                      {x.done && x.by && <span className="mute small">by {x.by}{x.at ? ` · ${x.at}` : ""}</span>}
                    </div>
                    {x.description && <div className="mute small" style={{ marginTop: 4 }}>{x.description}</div>}
                  </div>
                </div>
              ))}
            </div>
          ))
        )}
      </div>

      <div className="dsec">
        <h4>Dexter missions</h4>
        {data.missions.length === 0 ? (
          <div className="dempty">No Dexter missions yet.</div>
        ) : (
          data.missions.map((m) => (
            <div key={m.id} className="vrow">
              <div className="grow">
                <b>{m.title}</b>
                <div className="row wrap" style={{ gap: 6, marginTop: 5 }}>
                  <span className="tag">R{m.round}</span>
                  <span className={`tag ${m.difficulty}`}>{m.difficulty}</span>
                  <span className="mute small">{m.scope === "all" ? "all crews" : `${m.crews} crew(s)`}</span>
                  <span className={m.done ? "tag cash" : "tag"}>{m.done ? "Completed" : "Open"}</span>
                  <span className="reward pts"><Bolt size={12} />{num(m.points)}</span>
                  <span className="reward cashr"><Coin size={13} />{money(m.money)}</span>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      <div className="dsec">
        <h4>Waiting on the desk ({data.approvals.length})</h4>
        {data.approvals.length === 0 ? (
          <div className="dempty">No open requests from this crew.</div>
        ) : (
          data.approvals.map((a) => (
            <div key={a.id} className="vrow">
              <div className="grow">
                <b>{a.title}</b>
                <div className="row wrap" style={{ gap: 6, marginTop: 5 }}>
                  <span className={`tag ${a.kind === "target" ? "blue" : "purple"}`}>{a.kindLabel}</span>
                  <span className="tag">Round {a.round}</span>
                  <span className="reward pts"><Bolt size={12} />{num(a.points)}</span>
                  <span className="reward cashr"><Coin size={13} />{money(a.money)}</span>
                  <span className="mute small">{a.at}</span>
                </div>
                {a.note && <div className="mute small" style={{ marginTop: 4 }}>“{a.note}”</div>}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
