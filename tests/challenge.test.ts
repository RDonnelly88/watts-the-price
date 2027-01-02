import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { readChallenge, shareChallenge, stillHere } from "@/lib/challenge";
import type { Day } from "@/lib/day";
import { MOST, readGame, weeks } from "@/lib/week";

const days = JSON.parse(readFileSync("public/days/days.json", "utf8")) as Day[];

describe("a challenge", () => {
  it("comes back out of its own link, whatever the score", () => {
    for (const beat of [0, 7, 498, MOST]) {
      const sent = { from: "2026-03-04", beat };
      const url = new URL(shareChallenge(sent, "https://a.test").split("\n").at(-1)!);
      expect(readChallenge(url.search)).toEqual(sent);
    }
  });

  it("says which week and what they got, and dares somebody else", () => {
    expect(shareChallenge({ from: "2026-03-04", beat: 498 }, "https://a.test")).toBe(
      "Watts the Price, week from 4 March: 498 out of 700\nBeat my score.\nhttps://a.test/week?week=2026-03-04&beat=498",
    );
  });

  it("isn't taken with a score nobody could get, or without a week", () => {
    for (const beat of ["701", "-1", "49.5", "1e2", " 7", "", "lots", "<b>7</b>"]) {
      expect(readChallenge(`?week=2026-03-04&beat=${encodeURIComponent(beat)}`), beat).toBeNull();
    }
    for (const week of ["", "march", "2026-3-4", "2026-03-04T00:00"]) {
      expect(readChallenge(`?week=${week}&beat=498`), week).toBeNull();
    }
    expect(readChallenge("")).toBeNull();
  });

  it("can be played for as long as the whole week's kept", () => {
    const start = weeks(days)[0];
    expect(stillHere(days, { from: days[start].date, beat: 1 })).toBe(true);
    expect(stillHere(days, { from: days[start - 1].date, beat: 1 })).toBe(false);
    expect(stillHere(days, { from: days.at(-1)!.date, beat: 1 })).toBe(false);
    expect(stillHere(days, { from: "2026-02-31", beat: 1 })).toBe(false);
  });

  it("stays with the week it was taken on for, and a score that makes no sense doesn't", () => {
    const game = { from: "2026-03-04", calls: [{ wind: 200, price: 80 }] };
    expect(readGame({ ...game, beat: 498 })).toEqual({ ...game, beat: 498 });
    expect(readGame(game)).toEqual(game);
    for (const beat of [-1, 701, 1.5, "498", null]) {
      expect(readGame({ ...game, beat })).toEqual(game);
    }
  });
});
