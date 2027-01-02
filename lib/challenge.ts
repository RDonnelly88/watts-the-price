import type { Day } from "./day";
import { NAME } from "./site";
import { MOST, isScore, weeks } from "./week";

/*
 * A finished week, handed to somebody else to beat. Nobody's scores are kept anywhere, so the one to beat
 * travels in the link, with the day its week starts from. Anybody can write a link, so one that says a score
 * nobody could get isn't a challenge.
 */
export type Challenge = { from: string; beat: number };

export function readChallenge(search: string): Challenge | null {
  const query = new URLSearchParams(search);
  const [from, beat] = [query.get("week") ?? "", query.get("beat") ?? ""];
  if (!/^\d{4}-\d\d-\d\d$/.test(from) || !/^\d{1,3}$/.test(beat)) return null;
  return isScore(Number(beat)) ? { from, beat: Number(beat) } : null;
}

const date = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });
export const weekFrom = (from: string) => `week from ${date.format(new Date(`${from}T00:00:00Z`))}`;

export const shareChallenge = ({ from, beat }: Challenge, site: string) =>
  [
    `${NAME}, ${weekFrom(from)}: ${beat} out of ${MOST}`,
    "Beat my score.",
    `${site}/week?week=${from}&beat=${beat}`,
  ].join("\n");

/** Only the past year's kept, so a week can be gone by the time somebody follows a link to it. */
export const stillHere = (days: Day[], { from }: Challenge) =>
  weeks(days).some((start) => days[start].date === from);
