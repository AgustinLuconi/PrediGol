import { getToken } from "../hooks/storage";

export interface Score {
  home: number;
  away: number;
}

export interface GroupSummary {
  code: string;
  name: string;
  leagues: string[];
  members: number;
}

export interface Player {
  id: number;
  name: string;
}

export type ParticipantId = number | "modelo";

export interface StandingRow {
  id: ParticipantId;
  name: string;
  points: number;
  exact: number;
  played: number;
  position: number;
  /** Puestos ganados (o perdidos) en la última fecha. Solo en la tabla general. */
  move?: number | null;
}

export type MedalId = "fecha" | "exactos" | "racha" | "modelo" | "completa" | "unico" | "comodin";

export interface Profile {
  id: number;
  streak: number;
  best: number;
  medals: Record<MedalId, number>;
}

interface GroupMatch {
  id: number;
  league: string;
  date: string;
  timeTbd: boolean;
  home: string;
  away: string;
  model: Score | null;
}

export interface UpcomingMatch extends GroupMatch {
  pick: Score | null;
  picked: number;
  /** `null` si esa fecha se juega sin comodín. */
  joker: "elegido" | "libre" | "usado" | null;
}

export interface StartedMatch extends GroupMatch {
  result: Score | null;
  picks: { id: ParticipantId; name: string; pick: Score | null; joker: boolean; points: number | null }[];
}

/** Una fecha: los partidos de martes a lunes. */
export interface Round {
  from: string;
  to: string;
  matches: number;
  finished: number;
  closed: boolean;
  winners: number[];
  rows: StandingRow[];
}

export interface GroupDetail {
  group: { code: string; name: string; leagues: string[]; ownerId: number; joker: { from: string | null; until: string | null } };
  me: Player;
  standings: StandingRow[];
  /** De la más nueva a la más vieja. */
  rounds: Round[];
  profiles: Profile[];
  upcoming: UpcomingMatch[];
  started: StartedMatch[];
}

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown, token = getToken()): Promise<T> {
  const res = await fetch(`/api/prode${path}`, {
    method,
    headers: {
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  }).catch(() => {
    throw new ApiError(0, "No hubo respuesta del servidor");
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || "Algo falló en el servidor");
  return data as T;
}

type Joined = { code: string; token?: string };

export interface Me {
  player: Player;
  groups: (GroupSummary & { pending: number })[];
  /** Partidos de los próximos dos días sin pronosticar. */
  pending: { count: number; code: string; next: { home: string; away: string; date: string } } | null;
}

export const getMe = (token?: string) =>
  request<Me>("GET", "/me", undefined, token);
export const deleteMe = () => request("DELETE", "/me");
export const createGroup = (body: { name: string; leagues: string[]; playerName?: string }) =>
  request<Joined>("POST", "/groups", body);
export const previewGroup = (code: string) => request<GroupSummary>("GET", `/groups/${code}/preview`);
export const joinGroup = (code: string, playerName?: string) => request<Joined>("POST", `/groups/${code}/join`, { playerName });
export const getGroup = (code: string) => request<GroupDetail>("GET", `/groups/${code}`);
export const leaveGroup = (code: string, memberId: number) => request("DELETE", `/groups/${code}/members/${memberId}`);
export const deleteGroup = (code: string) => request("DELETE", `/groups/${code}`);
export const chooseJoker = (code: string, matchId: number, on: boolean) => request("PUT", `/groups/${code}/joker`, { matchId, on });
export const setJoker = (code: string, joker: boolean) => request("PUT", `/groups/${code}/settings`, { joker });
export const savePicks = (picks: { matchId: number; home: number | null; away: number | null }[]) =>
  request<{ saved: number[] }>("PUT", "/picks", { picks });

export const getPushKey = () => request<{ key: string }>("GET", "/push/key");
export const savePush = (subscription: PushSubscriptionJSON, welcome: boolean) =>
  request<{ delivered?: boolean }>("PUT", "/push", { subscription, welcome });
export const removePush = (endpoint: string) => request("DELETE", "/push", { endpoint });
