"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { getRegistrationDetailsAction, type RegistrationDetails } from "@/lib/actions/admin-read";
import { Avatar } from "./avatar";
import { useAdmin } from "./provider";

/** The whole public sign-up, expanded inline beneath a row in the registrations list. */
export function RegistrationDetailsPanel({ id }: { id: string }) {
  const { toast } = useAdmin();
  const [data, setData] = useState<RegistrationDetails | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    getRegistrationDetailsAction(id)
      .then((res) => {
        if (!active) return;
        if (res) setData(res);
        else toast("That sign-up could not be found.", "err");
      })
      .catch(() => {
        if (active) toast("Could not load the sign-up details.", "err");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [id, toast]);

  if (loading && !data) return <div className="skl" style={{ height: 180 }} />;
  if (!data) return <div className="dempty">No details available for this sign-up.</div>;

  return (
    <div className="detailcard">
      <div className="detailhead">
        <Avatar teamId={data.id} hasPhoto={false} size={48} label={data.crewName} />
        <div className="grow">
          <h3>{data.crewName || "(unnamed crew)"}</h3>
          <div className="row wrap" style={{ gap: 6, marginTop: 4 }}>
            <span className={data.status === "selected" ? "tag cash" : "tag gold"}>
              {data.status === "selected" ? "Crew created" : "Pending"}
            </span>
            {data.teamId && <span className="mute small num">{data.teamId}</span>}
            <span className="mute small">{data.members.length + 1} members</span>
            <span className="mute small">submitted {data.createdAt}</span>
          </div>
        </div>
        {data.teamId && (
          <Link href={`/admin/teams/${data.teamId}`} className="btn ghost sm">
            Open crew
          </Link>
        )}
      </div>

      <div className="dstats">
        <div className="dstat"><span>Leader</span><b style={{ fontSize: 16 }}>{data.leader.name || "—"}</b></div>
        <div className="dstat"><span>Crew members</span><b className="num">{data.members.length}</b></div>
        <div className="dstat"><span>Leader photo</span><b style={{ fontSize: 16 }}>{data.hasPhoto ? "Uploaded" : "Missing"}</b></div>
        <div className="dstat"><span>Credentials</span><b style={{ fontSize: 16 }}>{data.login ? "Generated" : "Not yet"}</b></div>
      </div>

      <div className="dsec">
        <h4>Crew record</h4>
        <div className="dgrid">
          <div className="mrow">
            <b>{data.leader.name || "—"} <span className="tag">Leader</span></b>
            <span className="mute small">{data.leader.email || "no email"}{data.leader.phone ? ` · ${data.leader.phone}` : ""}</span>
            {data.leader.role && <span className="mute small">{data.leader.role}</span>}
          </div>
          {data.members.map((m, i) => (
            <div key={`${m.name}-${i}`} className="mrow">
              <b>{m.name || `Member ${i + 1}`}</b>
              <span className="mute small">{m.email || "no email"}{m.phone ? ` · ${m.phone}` : ""}</span>
              {m.role && <span className="mute small">{m.role}</span>}
            </div>
          ))}
        </div>
      </div>

      <div className="dsec">
        <h4>Login</h4>
        {data.login ? (
          <>
            <div className="dline"><span>Team ID</span><b className="num">{data.login.teamId}</b></div>
            <div className="dline"><span>Login email</span><b>{data.login.email}</b></div>
            <div className="dline"><span>Passcode</span><b><code>{data.login.passcode || "not set"}</code></b></div>
          </>
        ) : (
          <div className="dempty">No credentials yet. Tick this sign-up and generate them from the Sign-ups panel.</div>
        )}
      </div>
    </div>
  );
}
