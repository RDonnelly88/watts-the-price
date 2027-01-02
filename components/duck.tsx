"use client";

import { motion } from "motion/react";
import { Fragment, useId, useState } from "react";

import { Frame, alongDay, colour } from "@/components/charts";
import { Rich } from "@/components/rich";
import { clock } from "@/lib/day";
import { SETTLE } from "@/lib/motion";
import { num, pounds } from "@/lib/units";
import { shapeOf, type Duck } from "@/lib/why";

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" });
const nameOf = ({ month }: Duck) => MONTH.format(new Date(`${month}-01T00:00Z`));
const cheapest = (price: number[]) => price.indexOf(Math.min(...price.slice(16, 36)));
const dearest = (price: number[]) => price.indexOf(Math.max(...price.slice(30)));

/** GW of sun before it looks anything like a duck */
const DUCKLING = 4;

/** What the month's average day says, in a line or two. */
function says(duck: Duck) {
  const { belly, head, sun, climb } = shapeOf(duck);
  const [low, high] = [cheapest(duck.price), dearest(duck.price)];
  const name = nameOf(duck);
  return sun < DUCKLING
    ? `There’s not much of a duck in **${name}**. At ${clock(belly)} the sun covered ${num(sun, 1)} GW of the ${num(duck.used[belly])} GW being used.`
    : `In **${name}** the sun covered **${num(sun)} GW** at ${clock(belly)}, and power got down to **${pounds(duck.price[low])}** at ${clock(low)}. By ${clock(head)} the rest had to find **${num(climb)} GW** more, and power got up to **${pounds(duck.price[high])}** at ${clock(high)}.`;
}

/** The sun's share of an average day, month by month: a belly at lunchtime, and a neck at teatime. */
export function DuckCurve({ all }: { all: Duck[] }) {
  const deepest = all.reduce(
    (best, d, i) => (shapeOf(d).sun > shapeOf(all[best]).sun ? i : best),
    0,
  );
  const [month, setMonth] = useState(deepest);
  const [at, setAt] = useState<number | null>(null);
  const slider = useId();
  const duck = all[month];
  const { belly, head, sun } = shapeOf(duck);
  const neck = Math.round((belly + head) / 2);
  const top = Math.max(...all.flatMap((d) => d.used)) * 1.16;
  const along = alongDay(duck.used.length);
  const shown = sun >= DUCKLING;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <p className="flex items-baseline justify-between gap-3">
          <label htmlFor={slider} className="font-bold">
            An average day in
          </label>
          <output htmlFor={slider} className="display text-2xl">
            {nameOf(duck)}
          </output>
        </p>
        <input
          id={slider}
          type="range"
          min={0}
          max={all.length - 1}
          value={month}
          aria-valuetext={nameOf(duck)}
          onChange={(e) => setMonth(Number(e.target.value))}
          className="h-11 w-full accent-chart"
        />
      </div>
      <p aria-live="polite" className="min-h-[6rem] sm:min-h-[3.25rem]">
        {at === null ? (
          <Rich>{says(duck)}</Rich>
        ) : (
          <>
            <strong>{clock(at)}:</strong> {num(duck.used[at], 1)} GW used, {num(duck.left[at], 1)}{" "}
            GW of it not from the sun, at {pounds(duck.price[at])} a MWh.
          </>
        )}
      </p>
      <figure>
        <figcaption className="mb-1 flex flex-wrap gap-x-4 text-[15px]">
          <span className="w-full font-bold">What Britain used, GW</span>
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-3.5 rounded-[4px]"
              style={{ background: colour("solar") }}
            />
            From the sun
          </span>
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="h-0.5 w-5 bg-text" />
            What’s left for the rest
          </span>
        </figcaption>
        <Frame
          height={250}
          low={0}
          top={top}
          along={along}
          filled={duck.used.length}
          at={at}
          onAt={setAt}
          label={`An average day in ${nameOf(duck)}. ${says(duck).replaceAll("**", "")}`}
        >
          {(to) => {
            const edge = (v: number[]) => v.map((n, i) => `${to.x(i + 0.5)} ${to.y(n)}`);
            const [x, y] = [to.x(head + 0.5), to.y(duck.left[head])];
            return (
              // Drawn afresh at a new width, so it's only a new month that moves it
              <Fragment key={to.width}>
                <motion.path
                  initial={false}
                  animate={{
                    d: `M${[...edge(duck.used), ...edge(duck.left).toReversed()].join("L")}Z`,
                  }}
                  transition={SETTLE}
                  fill={colour("solar")}
                />
                <motion.path
                  initial={false}
                  animate={{ d: `M${edge(duck.left).join("L")}` }}
                  transition={SETTLE}
                  className="fill-none stroke-text"
                  strokeWidth="2.500"
                  strokeLinejoin="round"
                />
                {/* Its head goes where the evening's highest, which is what the curve's named for */}
                <motion.g
                  initial={false}
                  animate={{ x, y, opacity: shown ? 1 : 0, scale: shown ? 1 : 0.4 }}
                  transition={SETTLE}
                >
                  <path d="M13 -21L31 -17Q32 -12 25 -11L12 -11Z" fill="#e8722c" />
                  <circle cy="-16" r="17" fill={colour("solar")} />
                  <circle cx="5" cy="-20" r="3" fill="var(--ink)" />
                  <circle cx="6" cy="-21" r="1" fill="#fff" />
                </motion.g>
                {shown &&
                  [
                    {
                      name: "Belly",
                      x: to.x(belly + 0.5),
                      y: to.y(duck.left[belly]) + 20,
                      anchor: "middle" as const,
                    },
                    // Beside the line, which is on its way up
                    {
                      name: "Neck",
                      x: to.x(neck + 0.5) + 8,
                      y: to.y(duck.left[neck]) + 14,
                      anchor: "start" as const,
                    },
                  ].map((l) => (
                    <motion.text
                      key={l.name}
                      initial={false}
                      animate={{ x: l.x, y: l.y }}
                      transition={SETTLE}
                      textAnchor={l.anchor}
                      className="fill-text text-[14px] font-bold"
                    >
                      {l.name}
                    </motion.text>
                  ))}
              </Fragment>
            );
          }}
        </Frame>
      </figure>
      <figure>
        <figcaption className="mb-1 font-bold">What power cost, £ a MWh</figcaption>
        <Frame
          height={130}
          low={Math.min(0, ...duck.price)}
          top={Math.max(...duck.price) * 1.12}
          lines={3}
          along={along}
          filled={duck.price.length}
          at={at}
          onAt={setAt}
          label={`What power cost on an average day in ${nameOf(duck)}, from ${pounds(Math.min(...duck.price))} to ${pounds(Math.max(...duck.price))} a MWh.`}
        >
          {(to) => (
            <motion.path
              key={to.width}
              initial={false}
              animate={{
                d: `M${duck.price.map((p, i) => `${to.x(i + 0.5)} ${to.y(p)}`).join("L")}`,
              }}
              transition={SETTLE}
              className="fill-none stroke-chart"
              strokeWidth="2.500"
              strokeLinejoin="round"
            />
          )}
        </Frame>
      </figure>
    </div>
  );
}
