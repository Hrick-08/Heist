import type { Team } from "@/lib/types";
import { ART } from "@/lib/art";
import { TeamAvatar } from "./avatar";
import { Caret } from "./icons";

/**
 * The crew card. One still of the crew over the city, the crew name in the
 * mission-title face, and the state of the crew in plain words underneath.
 * The photo is chosen from the crew id so the same crew always gets the same
 * still - a bit of identity, no configuration.
 */
const FRAMES = [ART.crewPalms, ART.safehouse, ART.crewNight, ART.retroCrew, ART.crewTable];

export function Hero({
  team,
  totalRounds,
  rank,
  done,
  total,
}: {
  team: Team;
  totalRounds: number;
  rank: number;
  done: number;
  total: number;
}) {
  const members = team.members.map((m) => m.name).filter(Boolean);
  const frame = FRAMES[(Number(team.teamId.replace(/\D/g, "")) || 0) % FRAMES.length];
  return (
    <section className="card hero">
      <div className="herohead">
        <div className="mframe" style={{ ["--frame" as string]: `url(${frame})` }} aria-hidden />
        <TeamAvatar
          teamId={team.teamId}
          name={team.name}
          hasPhoto={Boolean(team.leader.photo)}
          size={72}
          square
        />
        <div className="grow">
          <span className="p-eyebrow">
            {team.teamId} · Round {team.round} of {totalRounds}
          </span>
          <h1>{team.name}</h1>
          <span className="mute small">
            Leader <b className="lead">{team.leader.name}</b> · {team.members.length + 1} crew ·{" "}
            {done} of {total} jobs pulled off
          </span>
        </div>
      </div>

      <div className="herobody">
        <details className="crew">
          <summary>
            <span className="stack" aria-hidden>
              {[team.leader.name, ...members].slice(0, 5).map((n, i) => (
                <i key={`${n}-${i}`} className={i === 0 ? "lead" : ""}>{n.trim().charAt(0).toUpperCase()}</i>
              ))}
            </span>
            <span className="crewlbl">The crew</span>
            <Caret />
          </summary>
          <ul className="crewlist">
            <li className="lead">{team.leader.name} <small>Leader</small></li>
            {members.map((n, i) => (
              <li key={`${n}-${i}`}>{n}</li>
            ))}
          </ul>
        </details>

        <div className="badges">
          {team.status === "champion" && <span className="badge gold">Champion</span>}
          {team.wanted ? (
            <span className="badge red">Wanted</span>
          ) : (
            <span className="badge cyan">Off the radar</span>
          )}
          <span className="badge gold">Rank #{rank || "-"}</span>
          {team.endgameUnlocked && <span className="badge purple">Final job armed</span>}
        </div>
      </div>
    </section>
  );
}
