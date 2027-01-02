"use client";

import { Check, Swords } from "lucide-react";
import { motion } from "motion/react";
import type { ReactNode } from "react";

import { Go, Quiet } from "@/components/ui";
import { useShare } from "@/hooks/use-share";
import { shareChallenge, weekFrom, type Challenge } from "@/lib/challenge";
import { SETTLE } from "@/lib/motion";
import { ALONE, SITE } from "@/lib/site";
import { MOST } from "@/lib/week";

/** Hands a finished week to somebody else. */
export function ChallengeButton({ from, beat }: Challenge) {
  const { copied, share } = useShare();
  // As one file it's on somebody else's page, which a link can't get back to
  const send = () => share(shareChallenge({ from, beat }, ALONE ? SITE : window.location.origin));
  return (
    <>
      <Quiet onClick={send}>
        {copied ? (
          <Check className="size-5" aria-hidden />
        ) : (
          <Swords className="size-5" aria-hidden />
        )}
        {copied ? "Copied" : "Beat my score"}
      </Quiet>
      <output className="sr-only">{copied ? "Copied to the clipboard" : ""}</output>
    </>
  );
}

/** What somebody sees when they follow one. */
export function Offer({
  challenge,
  losing,
  onTake,
  onLeave,
  children,
}: {
  challenge: Challenge;
  /** Whether there's a week under way that taking this one would give up */
  losing: boolean;
  onTake: () => void;
  onLeave: () => void;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <div>
        <h1 className="display text-5xl">{challenge.beat} to beat</h1>
        <p className="mt-2 text-lg">
          Somebody got that out of {MOST} on the {weekFrom(challenge.from)}. Same seven days, same
          weather. Think you can do better?
        </p>
      </div>
      {children}
      {losing && (
        <p className="rounded-xl bg-fair-soft px-4 py-3">
          <strong>You’re part way through a week.</strong> Taking this on means giving it up.
        </p>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Go onClick={onTake}>Take it on</Go>
        <Quiet onClick={onLeave}>{losing ? "Keep my own week" : "Not now"}</Quiet>
      </div>
    </section>
  );
}

/** The two scores side by side, once the week's done. */
export function HeadToHead({
  mine,
  theirs,
  fresh,
}: {
  mine: number;
  theirs: number;
  fresh: boolean;
}) {
  const title = mine > theirs ? "You win!" : mine < theirs ? "They win." : "A draw.";
  const sides = [
    { name: "You", score: mine, fill: "var(--chart)" },
    { name: "Them", score: theirs, fill: "var(--muted)" },
  ];
  return (
    <section aria-label="Head to head" className="rounded-xl border border-edge px-4 py-3">
      <h2 className="display text-2xl">{title}</h2>
      <ul className="mt-2 flex flex-col gap-1.5">
        {sides.map((side) => (
          <li
            key={side.name}
            className="grid grid-cols-[3rem_minmax(0,1fr)_2.5rem] items-center gap-2 tabular-nums"
          >
            <span className="font-semibold">{side.name}</span>
            <span className="h-5 rounded-r-[4px] bg-soft">
              <motion.span
                className="block h-full rounded-r-[4px]"
                initial={fresh ? { width: 0 } : false}
                animate={{ width: `${(100 * side.score) / MOST}%` }}
                transition={SETTLE}
                style={{ background: side.fill }}
              />
            </span>
            <span className="text-right font-semibold">{side.score}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
