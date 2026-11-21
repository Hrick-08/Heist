"use server";

import { dateTime } from "@/components/admin/format";
import {
  getTeam,
  getTeamTasks,
  listApprovalsForTeam,
  listMissions,
} from "@/lib/game";
import { getRegistration } from "@/lib/registrations";
import { requireAdmin } from "@/lib/session";

export interface CrewDesk {
  team: {
    teamId: string;
    name: string;
    leaderName: string;
    email: string;
    phone: string;
    points: number;
    money: number;
    round: number;
    status: string;
    hasPhoto: boolean;
  };
  tasks: {
    id: string;
    title: string;
    description: string;
    type: "physical" | "technical";
    round: number;
    isEndgame: boolean;
    points: number;
    money: number;
    done: boolean;
  }[];
}

/** Read-only: the board a crew was dealt, for the verify drawer in the crews list. */
export async function getCrewDeskAction(teamId: string): Promise<CrewDesk | null> {
  await requireAdmin();
  const team = await getTeam(teamId);
  if (!team) return null;
  const tasks = await getTeamTasks(team.teamId);
  return {
    team: {
      teamId: team.teamId,
      name: team.name,
      leaderName: team.leader.name,
      email: team.leader.email || team.email,
      phone: team.leader.phone ?? "",
      points: team.points,
      money: team.money,
      round: team.round,
      status: team.status,
      hasPhoto: Boolean(team.leader.photo),
    },
    tasks: tasks.map((t) => ({
      id: String(t._id),
      title: t.task?.title ?? "Task",
      description: t.task?.description ?? "",
      type: t.type,
      round: t.round,
      isEndgame: t.isEndgame,
      points: t.points,
      money: t.money,
      done: t.status === "completed",
    })),
  };
}

/** Serializable, admin-only view of absolutely everything stored about a crew. */
export interface CrewDetails {
  team: {
    teamId: string;
    name: string;
    status: string;
    wanted: boolean;
    round: number;
    eliminatedInRound: number | null;
    finalPoints: number | null;
    points: number;
    money: number;
    hintsUsed: number;
    endgameUnlocked: boolean;
    loginEmail: string;
    passcode: string;
    createdAt: string;
    hasPhoto: boolean;
    leader: { name: string; email: string; phone: string; role: string };
    members: { name: string; email: string; phone: string; role: string }[];
  };
  tasks: {
    id: string;
    title: string;
    description: string;
    type: "physical" | "technical";
    round: number;
    isEndgame: boolean;
    points: number;
    money: number;
    done: boolean;
    by: string;
    at: string;
  }[];
  missions: {
    id: string;
    title: string;
    round: number;
    difficulty: string;
    points: number;
    money: number;
    scope: string;
    crews: number;
    done: boolean;
  }[];
  approvals: {
    id: string;
    kind: "target" | "dexter";
    kindLabel: string;
    title: string;
    note: string;
    round: number;
    points: number;
    money: number;
    at: string;
  }[];
}

/** Read-only: the entire crew record for the expandable panel in the crews list. */
export async function getCrewDetailsAction(teamId: string): Promise<CrewDetails | null> {
  await requireAdmin();
  const team = await getTeam(teamId);
  if (!team) return null;

  const [tasks, missions, approvals] = await Promise.all([
    getTeamTasks(team.teamId),
    listMissions(),
    listApprovalsForTeam(team.teamId),
  ]);

  return {
    team: {
      teamId: team.teamId,
      name: team.name,
      status: team.status,
      wanted: team.wanted,
      round: team.round,
      eliminatedInRound: team.eliminatedInRound ?? null,
      finalPoints: team.finalPoints ?? null,
      points: team.points,
      money: team.money,
      hintsUsed: team.hintsUsed,
      endgameUnlocked: team.endgameUnlocked,
      loginEmail: team.email,
      passcode: team.passcode ?? "",
      createdAt: dateTime(team.createdAt),
      hasPhoto: Boolean(team.leader.photo),
      leader: {
        name: team.leader.name,
        email: team.leader.email ?? "",
        phone: team.leader.phone ?? "",
        role: team.leader.role ?? "",
      },
      members: team.members.map((m) => ({
        name: m.name,
        email: m.email ?? "",
        phone: m.phone ?? "",
        role: m.role ?? "",
      })),
    },
    tasks: tasks.map((t) => ({
      id: String(t._id),
      title: t.task?.title ?? "Task",
      description: t.task?.description ?? "",
      type: t.type,
      round: t.round,
      isEndgame: t.isEndgame,
      points: t.points,
      money: t.money,
      done: t.status === "completed",
      by: t.completedBy ?? "",
      at: t.completedAt ? dateTime(t.completedAt) : "",
    })),
    missions: missions.map((m) => ({
      id: String(m._id),
      title: m.title,
      round: m.round,
      difficulty: m.difficulty,
      points: m.points,
      money: m.money,
      scope: m.scope,
      crews: m.teamIds.length,
      done: team.dexterCompleted.includes(String(m._id)),
    })),
    approvals: approvals.map((a) => ({
      id: a.id,
      kind: a.kind,
      kindLabel: a.kindLabel,
      title: a.title,
      note: a.note,
      round: a.round,
      points: a.points,
      money: a.money,
      at: dateTime(a.requestedAt),
    })),
  };
}

/** Serializable, admin-only view of everything on a public sign-up. */
export interface RegistrationDetails {
  id: string;
  crewName: string;
  status: string;
  teamId: string | null;
  createdAt: string;
  hasPhoto: boolean;
  leader: { name: string; email: string; phone: string; role: string };
  members: { name: string; email: string; phone: string; role: string }[];
  /** Present once the sign-up has been turned into a crew. */
  login: { teamId: string; email: string; passcode: string } | null;
}

/** Read-only: the full sign-up for the expandable panel in the registrations list. */
export async function getRegistrationDetailsAction(id: string): Promise<RegistrationDetails | null> {
  await requireAdmin();
  const r = await getRegistration(id);
  if (!r) return null;

  let login: RegistrationDetails["login"] = null;
  if (r.teamId) {
    const team = await getTeam(r.teamId);
    if (team) {
      login = { teamId: team.teamId, email: team.email, passcode: team.passcode ?? "" };
    }
  }

  return {
    id: r._id ? String(r._id) : "",
    crewName: r.crewName,
    status: r.status,
    teamId: r.teamId,
    createdAt: dateTime(r.createdAt),
    hasPhoto: Boolean(r.leaderPhoto),
    leader: {
      name: r.leader.name,
      email: r.leader.email ?? "",
      phone: r.leader.phone ?? "",
      role: r.leader.role ?? "",
    },
    members: r.members.map((m) => ({
      name: m.name,
      email: m.email ?? "",
      phone: m.phone ?? "",
      role: m.role ?? "",
    })),
    login,
  };
}
