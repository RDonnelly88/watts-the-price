"use client";

import { useState, type PointerEvent } from "react";

import { colour, useWidth } from "@/components/charts";
import { Pick } from "@/components/ui";
import {
  MADE_NAMES,
  average,
  averageOver,
  dayName,
  earned,
  earnedOver,
  gwh,
  type Day,
} from "@/lib/day";
import { hash } from "@/lib/random";
import { num, pounds } from "@/lib/units";

const PAID = ["wind", "solar", "nuclear", "gas"] as const;
type Paid = (typeof PAID)[number];
/** These have to buy it before they can sell it */
const TRADED = ["pumped", "battery"] as const;

/** What each MWh fetched over some days, for everyone who generated any, against the average. */
function Bars({ days }: { days: Day[] }) {
  const avg = averageOver(days);
  const got = [...PAID, ...TRADED]
    .filter((m) => days.some((d) => gwh(d, m) >= 0.5))
    .map((m) => ({
      m,
      is: earnedOver(days, m),
    }));
  const top = Math.max(avg, ...got.map((g) => g.is)) * 1.02;
  const at = `${Math.max(0, (avg / top) * 100)}%`;
  return (
    <ul className="mt-2 flex flex-col gap-1.5">
      {got.map(({ m, is }) => (
        <li
          key={m}
          className="grid grid-cols-[6.25rem_minmax(0,1fr)_6rem] items-center gap-2 text-[15px]"
        >
          <span>{MADE_NAMES[m]}</span>
          <span className="relative block h-5">
            <span
              className="block h-full rounded-r-[4px]"
              style={{ width: `${Math.max(0.5, (is / top) * 100)}%`, background: colour(m) }}
            />
            <span aria-hidden className="absolute -inset-y-1 w-0.5 bg-text" style={{ left: at }} />
          </span>
          <span className="text-right whitespace-nowrap tabular-nums">
            <strong>{pounds(is)}</strong>{" "}
            <span className="text-muted">{avg > 0 && `${num((is / avg) * 100)}%`}</span>
          </span>
        </li>
      ))}
    </ul>
  );
}

const Gwa = ({ days }: { days: Day[] }) => (
  <p className="text-[15px] text-muted">
    Everybody gets the same price in any one half hour. What sets them apart is when they generate,
    and this is what each averaged: their <strong>GWA</strong>, or generation-weighted average. The
    line’s the average price, {pounds(averageOver(days))}.
  </p>
);
const Traded = () => (
  <p className="mt-2 text-sm text-muted">
    Pumped hydro and batteries have to buy their power before they can sell it, so that’s not all
    theirs to keep.
  </p>
);

const SPANS = { day: "This day", month: "The 30 days to it" } as const;
type Span = keyof typeof SPANS;

/** What each MWh earned on a day, or over the month up to it. */
export function EarnedChart({ days, at }: { days: Day[]; at: number }) {
  const [span, setSpan] = useState<Span>("day");
  const some = span === "day" ? [days[at]] : days.slice(Math.max(0, at - 29), at + 1);
  return (
    <section aria-label="What each MWh earned" className="flex flex-col gap-2">
      <h2 className="display text-2xl">What each MWh earned</h2>
      <Pick
        label="What each MWh earned over"
        options={Object.keys(SPANS) as Span[]}
        names={SPANS}
        value={span}
        onChange={setSpan}
      />
      <Gwa days={some} />
      <div>
        <Bars days={some} />
        <Traded />
      </div>
    </section>
  );
}

const ROW = 62;
const EDGE = 8;
const MOST = 200;

/** A dot for every day, by what each source earned against that day's average. */
function Dots({ days }: { days: Day[] }) {
  const { ref, width } = useWidth();
  const [near, setNear] = useState<{ m: Paid; i: number } | null>(null);
  const x = (part: number) =>
    EDGE + (Math.max(0, Math.min(MOST, part)) / MOST) * (width - EDGE * 2);
  const all = PAID.flatMap((m, row) =>
    days.flatMap((d, i) => {
      const avg = average(d);
      // There's no saying what share of nothing it was
      return avg > 1
        ? [
            {
              m,
              i,
              part: (earned(d, m) / avg) * 100,
              y: row * ROW + 26 + (hash(`${d.date}:${m}`) % 28),
            },
          ]
        : [];
    }),
  );
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const [px, py] = [e.clientX - box.left, e.clientY - box.top];
    const row = PAID[Math.max(0, Math.min(PAID.length - 1, Math.floor(py / ROW)))];
    const far = (d: (typeof all)[number]) => Math.hypot(x(d.part) - px, d.y - py);
    const best = all.filter((d) => d.m === row).reduce((a, b) => (far(a) < far(b) ? a : b));
    setNear({ m: best.m, i: best.i });
  };
  const on = near && days[near.i];
  const height = PAID.length * ROW + 22;
  return (
    <div ref={ref}>
      <p aria-live="polite" className="min-h-12 text-[15px]">
        {near && on ? (
          <>
            <strong>{dayName(on.date)}:</strong> {MADE_NAMES[near.m].toLowerCase()} earned{" "}
            {pounds(earned(on, near.m))}, and the average was {pounds(average(on))}.
          </>
        ) : (
          "Each dot’s a day. Tap one to see which."
        )}
      </p>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label="Every day of the year, by what each source earned as a share of that day’s average price. Wind and nuclear stay close to 100%, solar spreads from below nothing to well over, and gas is nearly always above."
        className="block touch-pan-y select-none"
        onPointerDown={point}
        onPointerMove={(e) => e.pointerType === "mouse" && point(e)}
      >
        {[0, 50, 100, 150, 200].map((p) => (
          <g key={p}>
            <line
              x1={x(p)}
              x2={x(p)}
              y1="0"
              y2={height - 20}
              className={p === 100 ? "stroke-text" : "stroke-edge"}
              strokeWidth={p === 100 ? 1.5 : 1}
            />
            <text
              x={x(p)}
              y={height - 4}
              textAnchor={p === 0 ? "start" : p === 200 ? "end" : "middle"}
              className="fill-muted text-[13px]"
            >
              {p}%
            </text>
          </g>
        ))}
        {PAID.map((m, row) => (
          <text key={m} x={EDGE + 4} y={row * ROW + 17} className="fill-text text-[14px] font-bold">
            {MADE_NAMES[m]}
          </text>
        ))}
        {all.map((d) => (
          <circle
            key={`${d.m}${d.i}`}
            cx={x(d.part)}
            cy={d.y}
            r="2.600"
            fill={colour(d.m)}
            opacity="0.55"
          />
        ))}
        {near &&
          all
            .filter((d) => d.m === near.m && d.i === near.i)
            .map((d) => (
              <circle
                key="near"
                cx={x(d.part)}
                cy={d.y}
                r="6"
                fill={colour(d.m)}
                className="stroke-text"
                strokeWidth="2"
              />
            ))}
      </svg>
    </div>
  );
}

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });

/** What everyone earned over the whole year: altogether, day by day, and month by month. */
export function Year({ days }: { days: Day[] }) {
  const months = [...new Set(days.map((d) => d.date.slice(0, 7)))]
    .map((month) => ({ month, all: days.filter((d) => d.date.startsWith(month)) }))
    // The odd day or two either end isn't a month
    .filter((m) => m.all.length > 20)
    .map(({ month, all }) => ({
      month,
      avg: averageOver(all),
      got: PAID.map((m) => earnedOver(all, m)),
    }));
  return (
    <section aria-label="A year of earnings" className="flex flex-col gap-6">
      <div>
        <h2 className="display text-2xl">What each MWh earned</h2>
        <p className="mt-1 mb-2">
          Windy days are cheap days, for everyone. So wind earns a bit under the average, and gas,
          which runs most when it’s calm, earns well over it.
        </p>
        <Gwa days={days} />
        <Bars days={days} />
        <Traded />
      </div>
      <figure>
        <figcaption className="font-bold">Day by day, against that day’s average</figcaption>
        <Dots days={days} />
        <p className="mt-1.5 text-sm text-muted">Days beyond either end are drawn at the edge.</p>
      </figure>
      <figure>
        <figcaption className="font-bold">Month by month, £ a MWh</figcaption>
        <table className="mt-1 w-full text-right text-[15px] tabular-nums [&_td]:py-1.5 [&_th]:py-1.5">
          <thead>
            <tr className="border-b border-edge text-sm">
              <th scope="col" className="text-left">
                Month
              </th>
              <th scope="col">Average</th>
              {PAID.map((m) => (
                <th key={m} scope="col">
                  {MADE_NAMES[m]}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {months.map(({ month, avg, got }) => (
              <tr key={month} className="border-b border-edge">
                <th scope="row" className="text-left font-normal">
                  {MONTH.format(new Date(`${month}-01T00:00Z`))}
                </th>
                <td>{num(avg)}</td>
                {got.map((is, i) => (
                  <td key={PAID[i]}>
                    <span className="block font-semibold">{num(is)}</span>
                    <span className="block text-[13px] text-muted">{num((is / avg) * 100)}%</span>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </figure>
    </section>
  );
}
