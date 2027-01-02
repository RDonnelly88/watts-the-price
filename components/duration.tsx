"use client";

import { motion } from "motion/react";
import { Fragment, useId, useState } from "react";

import { Frame, colour } from "@/components/charts";
import { Rich } from "@/components/rich";
import { cn } from "@/lib/cn";
import { MADE_NAMES, averageOver, mean, type Day } from "@/lib/day";
import { SETTLE } from "@/lib/motion";
import { STEPS, stepOf } from "@/lib/steps";
import { num, pounds } from "@/lib/units";
import { SLICES, duration, type Duration } from "@/lib/why";

const KINDS = ["wind", "solar", "nuclear", "gas", "abroad", "battery"] as const;
type Kind = (typeof KINDS)[number];
/** What's behind the shape of each, and its price. */
const BEHIND: Record<Kind, string> = {
  wind: "The more it blows, the cheaper it gets.",
  solar: "The flat bit at the end’s the nights.",
  nuclear:
    "It runs whatever the price, so any pattern’s only down to when a reactor happened to be off.",
  gas: "It’s wind’s opposite: it runs hardest when there’s not much else, and that’s when it’s dear.",
  abroad:
    "It comes in when power’s dearer here than over there, so the price here’s only half the story.",
  battery: "They hold on until it’s dear.",
};

/** How far through the year the middle of a slice is, as a percentage */
const through = (i: number) => ((i + 0.5) * 100) / SLICES;
const TENTH = SLICES / 10;
const ALONG = {
  steps: SLICES,
  marks: [0, 25, 50, 75].map((at) => ({ at: (at * SLICES) / 100, name: `${at}%` })),
  name: (i: number) => `${num(through(i))}%`,
};

/** What one's curve says: how much there is half the time, and whether power's dear or cheap when there's most. */
function says(what: Kind, all: Duration) {
  const price = (some: Duration) => pounds(mean(some.map((s) => s.price)));
  return `**${MADE_NAMES[what]}** gave at least **${num(all[SLICES / 2].gw, 1)} GW** half the time. Power averaged **${price(all.slice(0, TENTH))}** in the tenth of the year with the most of it, and **${price(all.slice(-TENTH))}** in the tenth with the least. ${BEHIND[what]}`;
}

/** How much of each there was over the year, most to least, and what power cost at the time. */
export function DurationCurves({ days }: { days: Day[] }) {
  const [what, setWhat] = useState<Kind>("wind");
  const [at, setAt] = useState<number | null>(null);
  const cost = useId();
  const curves = Object.fromEntries(KINDS.map((k) => [k, duration(days, k)])) as Record<
    Kind,
    Duration
  >;
  const all = curves[what];
  const avg = averageOver(days);
  const on = at === null ? undefined : all.at(at);
  const top = Math.max(...KINDS.map((k) => curves[k][0].gw)) * 1.06;
  const price = all.map((s) => s.price);
  const shared = { along: ALONG, filled: SLICES, at, onAt: setAt };
  return (
    <div className="flex flex-col gap-3">
      <div role="group" aria-label="Which kind" className="flex flex-wrap gap-1.5">
        {KINDS.map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === what}
            onClick={() => setWhat(k)}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-lg border px-2.5 text-[15px] font-semibold sm:px-3",
              k === what ? "border-text bg-soft" : "border-edge hover:bg-soft",
            )}
          >
            <span aria-hidden className="h-1 w-4 rounded-full" style={{ background: colour(k) }} />
            {MADE_NAMES[k]}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="min-h-[10.5rem] sm:min-h-[4.75rem]">
        {on && at !== null ? (
          <>
            <strong>{num(on.gw, 1)} GW or more</strong> for {num(through(at))}% of the year. With
            about that much, power averaged <strong>{pounds(on.price)}</strong>.
          </>
        ) : (
          <Rich>{says(what, all)}</Rich>
        )}
      </p>
      <figure>
        <figcaption className="mb-1 text-[15px]">
          <span className="font-bold">GW, from its best half hours to its worst</span>
          <span className="flex flex-wrap gap-x-4">
            <span className="text-sm">Power cost, against the average:</span>
            {STEPS.map((s) => (
              <span key={s.name} className="flex items-center gap-1.5 text-sm">
                <span aria-hidden className="size-3 rounded-[3px]" style={{ background: s.ink }} />
                {s.name}
              </span>
            ))}
          </span>
        </figcaption>
        <Frame
          {...shared}
          height={250}
          low={0}
          top={top}
          label={`${MADE_NAMES[what]} over the year, from its most to its least. ${says(what, all).replaceAll("**", "")}`}
        >
          {(to) => {
            // Out to both ends, as each is the middle of its slice
            const line = (some: Duration) =>
              [some[0], ...some, some[SLICES - 1]]
                .map((s, i) => `${to.x(Math.min(SLICES, Math.max(0, i - 0.5)))} ${to.y(s.gw)}`)
                .join("L");
            return (
              <Fragment key={to.width}>
                <linearGradient
                  id={cost}
                  gradientUnits="userSpaceOnUse"
                  x1={to.x(0)}
                  x2={to.x(SLICES)}
                >
                  {all.flatMap((s, i) =>
                    [i, i + 1].map((end) => (
                      <stop
                        key={`${i}-${end}`}
                        offset={end / SLICES}
                        stopColor={stepOf((s.price / avg) * 100).ink}
                      />
                    )),
                  )}
                </linearGradient>
                <motion.path
                  initial={false}
                  animate={{ d: `M${line(all)}L${to.x(SLICES)} ${to.y(0)}L${to.x(0)} ${to.y(0)}Z` }}
                  transition={SETTLE}
                  fill={`url(#${cost})`}
                />
                {KINDS.toSorted((a, b) => Number(a === what) - Number(b === what)).map((k) => (
                  <g key={k} fill="none" strokeLinejoin="round">
                    <path
                      d={`M${line(curves[k])}`}
                      className="stroke-card"
                      strokeWidth={k === what ? 7 : 5}
                    />
                    <path
                      d={`M${line(curves[k])}`}
                      stroke={colour(k)}
                      strokeWidth={k === what ? 4 : 2}
                    />
                  </g>
                ))}
              </Fragment>
            );
          }}
        </Frame>
      </figure>
      <figure>
        <figcaption className="mb-1 font-bold">What power cost at the time, £ a MWh</figcaption>
        <Frame
          {...shared}
          height={130}
          low={0}
          top={Math.max(...price, avg) * 1.15}
          lines={3}
          label={`What power cost, from when there was the most ${MADE_NAMES[what].toLowerCase()} to when there was the least. The average was ${pounds(avg)} a MWh.`}
        >
          {(to) => (
            <Fragment key={to.width}>
              <line
                x1={to.x(0)}
                x2={to.x(SLICES)}
                y1={to.y(avg)}
                y2={to.y(avg)}
                className="stroke-text"
                strokeWidth="1.500"
                strokeDasharray="4 4"
              />
              <motion.path
                initial={false}
                animate={{ d: `M${price.map((p, i) => `${to.x(i + 0.5)} ${to.y(p)}`).join("L")}` }}
                transition={SETTLE}
                className="fill-none stroke-chart"
                strokeWidth="2.500"
                strokeLinejoin="round"
              />
            </Fragment>
          )}
        </Frame>
        <p className="mt-1 text-sm text-muted">
          Along the bottom’s how much of the year. The dashes are the average price, {pounds(avg)}.
        </p>
      </figure>
    </div>
  );
}
