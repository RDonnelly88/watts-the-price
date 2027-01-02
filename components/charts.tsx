"use client";

import { Pause, Play } from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

import { Quiet } from "@/components/ui";
import {
  MADE,
  MADE_NAMES,
  allGwh,
  average,
  averageOver,
  clock,
  dayName,
  evened,
  flowsIn,
  flowsOver,
  gwh,
  nameOf,
  type Day,
  type Flows,
  type Made,
} from "@/lib/day";
import { num, pounds } from "@/lib/units";

export const colour = (m: Made) => `var(--source-${m})`;
const LEFT = 42;
const RIGHT = 6;

/** How wide it's come out, so that what's drawn in it is never stretched. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(340);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setWidth(el.clientWidth));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return { ref, width };
}

const step = (span: number, want: number) => {
  const rough = span / want;
  const ten = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= rough)!;
};
const ticks = (low: number, high: number, want: number) => {
  const by = step(high - low, want);
  const first = Math.ceil(low / by);
  return Array.from({ length: Math.floor(high / by) - first + 1 }, (_, i) =>
    Number(((first + i) * by).toFixed(2)),
  );
};

/* ---------- What's along the bottom ---------- */

/** How many steps there are, where to write something under them, and what each one's called. */
type Along = {
  steps: number;
  marks: { at: number; name: string }[];
  name: (i: number) => string;
};

const HOURS = [0, 12, 24, 36].map((at) => ({ at, name: clock(at).replace("12pm", "Midday") }));
/** Today's drawn with room for the rest of it. The shortest day there is has 46. */
export const alongDay = (halves: number): Along => ({
  steps: halves < 46 ? 48 : halves,
  marks: HOURS,
  name: clock,
});

const MONTH = new Intl.DateTimeFormat("en-GB", { month: "short", timeZone: "UTC" });
const alongDays = (days: Day[]): Along => ({
  steps: days.length,
  marks: days.flatMap((d, at) =>
    d.date.endsWith("-01") ? [{ at, name: MONTH.format(new Date(`${d.date}T00:00Z`)) }] : [],
  ),
  name: (i) => dayName(days[i].date),
});

/* ---------- The charts ---------- */

type Time = { at: number | null; onAt: (at: number | null) => void };
type Scales = { x: (i: number) => number; y: (v: number) => number; width: number };

/** The axes, and the line that follows a finger along them. Every chart shares the one time. */
export function Frame({
  height,
  low,
  top,
  lines = 4,
  along,
  filled,
  at,
  onAt,
  label,
  children,
}: {
  height: number;
  low: number;
  top: number;
  lines?: number;
  along: Along;
  /** How many of the steps there's anything for */
  filled: number;
  label: string;
  children: (to: Scales) => ReactNode;
} & Time) {
  const { ref, width } = useWidth();
  const wide = width - LEFT - RIGHT;
  const x = (i: number) => LEFT + (i / along.steps) * wide;
  const y = (v: number) => 8 + ((top - v) / (top - low)) * (height - 32);
  const point = (e: PointerEvent<SVGSVGElement>) => {
    const px = e.clientX - e.currentTarget.getBoundingClientRect().left - LEFT;
    onAt(Math.max(0, Math.min(filled - 1, Math.floor((px / wide) * along.steps))));
  };
  const every = Math.ceil((42 * along.marks.length) / wide);
  return (
    <div ref={ref}>
      <svg
        width={width}
        height={height}
        role="img"
        aria-label={label}
        className="block touch-pan-y select-none"
        onPointerDown={point}
        onPointerMove={(e) => (e.buttons || e.pointerType === "mouse") && point(e)}
      >
        {ticks(low, top, lines).map((t) => (
          <g key={t}>
            <line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} className="stroke-edge" />
            <text
              x={LEFT - 6}
              y={y(t) + 4}
              textAnchor="end"
              className="fill-muted text-[13px] tabular-nums"
            >
              {num(t, top - low < 3 && t % 1 ? 1 : 0)}
            </text>
          </g>
        ))}
        {children({ x, y, width })}
        {low < 0 && (
          <line
            x1={LEFT}
            x2={width - RIGHT}
            y1={y(0)}
            y2={y(0)}
            className="stroke-text"
            strokeWidth="1.500"
          />
        )}
        {at !== null && (
          <rect
            x={x(at)}
            y="4"
            width={Math.max(2, x(1) - x(0))}
            height={height - 26}
            className="pointer-events-none fill-text"
            opacity="0.28"
          />
        )}
        {along.marks.map(
          (m, i) =>
            i % every === 0 &&
            x(m.at) < width - 24 && (
              <text
                key={m.at}
                x={x(m.at)}
                y={height - 4}
                textAnchor={m.at ? "middle" : "start"}
                className="fill-muted text-[13px]"
              >
                {m.name}
              </text>
            ),
        )}
      </svg>
    </div>
  );
}

const outline = ({ x, y }: Scales, from: number[], to: number[]) => {
  const edge = (v: number[]) =>
    v.flatMap((n, i) => [
      `${x(i).toFixed(1)},${y(n).toFixed(1)}`,
      `${x(i + 1).toFixed(1)},${y(n).toFixed(1)}`,
    ]);
  return [...edge(to), ...edge(from).toReversed()].join(" ");
};
export const stepped = ({ x, y }: Scales, v: number[]) =>
  v
    .map((n, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(n).toFixed(1)}H${x(i + 1).toFixed(1)}`)
    .join("");

type Layer = { m: Made; from: number[]; to: number[] };
/** One on top of another, up from nothing, or down from it. */
function stack(which: readonly Made[], of: Record<Made, number[]>, way: 1 | -1): Layer[] {
  let floor = of[which[0]].map(() => 0);
  return which.map((m) => {
    const from = floor;
    floor = from.map((n, i) => n + of[m][i] * way);
    return { m, from, to: floor };
  });
}
const reach = (layers: Layer[]) => layers[layers.length - 1].to;

const Bands = ({ layers, to }: { layers: Layer[]; to: Scales }) =>
  layers.map((l) => (
    <polygon
      key={l.m}
      points={outline(to, l.from, l.to)}
      fill={colour(l.m)}
      className="stroke-card"
      // With a whole year of steps, there'd be more line than colour
      strokeWidth={l.to.length > 100 ? 0 : 0.75}
    />
  ));

const SHORT: Partial<Record<Made, string>> = { abroad: "Abroad", pumped: "Pumped" };

type Drawn = { flows: Flows; along: Along } & Time;
const SENT = ["abroad", "pumped", "battery"] as const;
const STORES = ["pumped", "battery"] as const;

/** What generated the power, stacked up, with what went out hanging down underneath. */
function MixChart({ flows, along, at, onAt }: Drawn) {
  const [up, down] = [stack(MADE, flows.from, 1), stack(SENT, flows.to, -1)];
  const filled = reach(up).length;
  const top = Math.max(...reach(up)) * 1.04;
  const low = Math.min(0, ...reach(down)) * 1.05;
  const near = Math.ceil(filled / 16);
  /** Where there's most room for its name, and how much there is there */
  const roomiest = ({ from, to }: Layer) => {
    const thick = to.map((n, i) =>
      i > near && i < filled - near * 2
        ? Math.min(...[-near, 0, near].map((k) => to[i + k] - from[i + k]), n - from[i])
        : 0,
    );
    const mid = thick.indexOf(Math.max(...thick));
    return { mid, gw: thick[mid], middle: (from[mid] + to[mid]) / 2 };
  };
  return (
    <Frame
      height={232}
      low={low}
      top={top}
      lines={5}
      along={along}
      filled={filled}
      at={at}
      onAt={onAt}
      label="What generated the power, in GW. The list under it says how much each did."
    >
      {(to) => (
        <>
          <Bands layers={up} to={to} />
          <g opacity="0.6">
            <Bands layers={down} to={to} />
          </g>
          {up.map((l) => {
            const { mid, gw, middle } = roomiest(l);
            return (
              to.y(0) - to.y(gw) > 22 && (
                <text
                  key={l.m}
                  x={Math.max(LEFT + 32, to.x(mid + 0.5))}
                  y={to.y(middle) + 5}
                  textAnchor="middle"
                  fill="#ffffff"
                  stroke={colour(l.m)}
                  strokeWidth="3"
                  paintOrder="stroke"
                  className="pointer-events-none text-[14px] font-bold"
                >
                  {SHORT[l.m] ?? MADE_NAMES[l.m]}
                </text>
              )
            );
          })}
        </>
      )}
    </Frame>
  );
}

/** Batteries and pumped hydro on their own, as they're hard to see next to everything else. */
function StoreChart({ flows, along, at, onAt }: Drawn) {
  const [up, down] = [stack(STORES, flows.from, 1), stack(STORES, flows.to, -1)];
  const top = Math.max(0.5, ...reach(up)) * 1.1;
  const low = Math.min(0, ...reach(down)) * 1.1;
  return (
    <Frame
      height={140}
      low={low}
      top={top}
      lines={5}
      along={along}
      filled={reach(up).length}
      at={at}
      onAt={onAt}
      label={`Batteries and pumped hydro, in GW. Between them they gave up to ${num(Math.max(...reach(up)), 1)} GW, and took up to ${num(-Math.min(...reach(down)), 1)} GW to fill up.`}
    >
      {(to) => (
        <>
          <Bands layers={up} to={to} />
          <Bands layers={down} to={to} />
        </>
      )}
    </Frame>
  );
}

function PriceChart({
  price,
  system,
  avg,
  along,
  at,
  onAt,
}: { price: number[]; system: number[] | null; avg: number; along: Along } & Time) {
  const all = system ? [...price, ...system] : price;
  const [least, most] = [Math.min(0, ...all), Math.max(20, ...all)];
  const high = price.indexOf(Math.max(...price));
  const peak = `${pounds(price[high])}, ${along.name(high)}`;
  // Near enough how far it reaches either side of its middle
  const reaches = peak.length * 3.9;
  return (
    <Frame
      height={164}
      low={least < 0 ? least - (most - least) * 0.08 : 0}
      top={most + (most - least) * 0.14}
      along={along}
      filled={price.length}
      at={at}
      onAt={onAt}
      label={`The price of power. It averaged ${pounds(avg)} a MWh, and was highest at ${pounds(price[high])}, ${along.name(high)}.`}
    >
      {(to) => (
        <>
          <line
            x1={LEFT}
            x2={to.width - RIGHT}
            y1={to.y(avg)}
            y2={to.y(avg)}
            className="stroke-muted"
            strokeWidth="2"
            strokeDasharray="2 5"
            strokeLinecap="round"
          />
          {system && (
            <path
              d={stepped(to, system)}
              fill="none"
              className="stroke-text"
              strokeWidth="1.500"
              strokeLinejoin="round"
            />
          )}
          <path
            d={stepped(to, price)}
            fill="none"
            className="stroke-chart"
            strokeWidth="2.500"
            strokeLinejoin="round"
          />
          {at === null && !system && (
            <text
              x={Math.min(to.width - RIGHT - reaches, Math.max(LEFT + reaches, to.x(high + 0.5)))}
              y={to.y(price[high]) - 7}
              textAnchor="middle"
              className="fill-text text-[14px] font-bold"
            >
              {peak}
            </text>
          )}
          {at !== null && (
            <circle
              cx={to.x(at + 0.5)}
              cy={to.y(price[at])}
              r="5"
              className="fill-chart stroke-card"
              strokeWidth="2"
            />
          )}
        </>
      )}
    </Frame>
  );
}

/** The wind that's forecast for a day, over what another day's came to. */
export function ForecastChart({
  next,
  was,
  name,
}: {
  /** GW by the hour */
  next: number[];
  /** GW by the half hour, for as much of the day as there's been */
  was: number[];
  /** Whose the other day's wind is */
  name: string;
}) {
  const [at, setAt] = useState<number | null>(null);
  const top = Math.max(...next, ...was, 8) * 1.1;
  // An hour's drawn across both its halves, so the two days line up
  const halves = next.flatMap((gw) => [gw, gw]);
  const then = at === null ? undefined : was.at(at);
  return (
    <figure>
      <figcaption className="mb-1 flex flex-wrap gap-x-4 text-[15px]">
        <span className="flex items-center gap-1.5">
          <span
            aria-hidden
            className="h-1 w-5 rounded-full"
            style={{ background: colour("wind") }}
          />
          {at === null ? "Forecast, GW" : `${clock(at)}: ${num(halves[at], 1)} GW forecast`}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden className="w-5 border-t-2 border-dashed border-muted" />
          {name}
          {then !== undefined && `, ${num(then, 1)}`}
        </span>
      </figcaption>
      <Frame
        height={136}
        low={0}
        top={top}
        lines={3}
        along={alongDay(halves.length)}
        filled={halves.length}
        at={at}
        onAt={setAt}
        label={`The wind forecast runs from ${num(Math.min(...next), 1)} to ${num(Math.max(...next), 1)} GW.`}
      >
        {(to) => (
          <>
            <path
              d={`${stepped(to, halves)}V${to.y(0)}H${LEFT}Z`}
              fill={colour("wind")}
              opacity="0.16"
            />
            <path
              d={stepped(to, was)}
              fill="none"
              className="stroke-muted"
              strokeWidth="2"
              strokeDasharray="5 5"
            />
            <path
              d={stepped(to, halves)}
              fill="none"
              stroke={colour("wind")}
              strokeWidth="2.500"
              strokeLinejoin="round"
            />
          </>
        )}
      </Frame>
    </figure>
  );
}

/* ---------- Put together ---------- */

/** The time of day that's being looked at, and running through it. Everything that shows a day shares the one. */
export type Playing = {
  at: number | null;
  running: boolean;
  toggle: () => void;
  pick: (to: number | null) => void;
};
export function usePlaying(
  halves: number,
  at: number | null,
  onAt: (at: number | null) => void,
): Playing {
  const [running, setRunning] = useState(false);
  useEffect(() => {
    if (!running) return;
    const last = at === halves - 1;
    const wait = setTimeout(
      () => {
        if (last) setRunning(false);
        onAt(last ? null : (at ?? -1) + 1);
      },
      last ? 900 : 190,
    );
    return () => clearTimeout(wait);
  }, [running, at, halves, onAt]);
  return {
    at,
    running,
    toggle: () => {
      if (!running && at === halves - 1) onAt(0);
      setRunning(!running);
    },
    pick: (to) => {
      setRunning(false);
      onAt(to);
    },
  };
}

/** How much each did, over the lot or at the one that's picked. */
function MixKey({ flows, at }: { flows: Flows; at: number | null }) {
  const from = (m: Made) =>
    at === null ? flows.from[m].reduce((a, b) => a + b, 0) : flows.from[m][at];
  const all = MADE.reduce((n, m) => n + from(m), 0);
  return (
    <ul className="grid grid-cols-2 gap-x-5 gap-y-1 text-[15px] sm:grid-cols-4">
      {MADE.map((m) => {
        const net = at === null ? 0 : flows.from[m][at] - flows.to[m][at];
        return (
          <li key={m} className="flex items-center gap-2">
            <span
              aria-hidden
              className="size-3.5 shrink-0 rounded-[4px]"
              style={{ background: colour(m) }}
            />
            <span className="min-w-0 flex-1">{nameOf(m, net)}</span>
            <span className="font-bold whitespace-nowrap tabular-nums">
              {at === null ? `${num((from(m) / all) * 100)}%` : num(Math.abs(net), 1)}
            </span>
          </li>
        );
      })}
    </ul>
  );
}

const Line = ({ className, children }: { className: string; children: ReactNode }) => (
  <span className="flex items-center gap-1.5">
    <span aria-hidden className={`w-5 ${className}`} />
    {children}
  </span>
);

/** The three of them, one above another: what generated it, what it cost, and what went in and out of store. */
function Trio({
  flows,
  even,
  price,
  system,
  avg,
  along,
  at,
  onAt,
  whole,
}: {
  flows: Flows;
  /** Whether to draw them evened out over a week, as a year of days is too spiky to read */
  even?: boolean;
  price: number[];
  system: number[] | null;
  avg: number;
  along: Along;
  /** What the percentages are over */
  whole: string;
} & Time) {
  const [both, setBoth] = useState(false);
  const filling = STORES.some((m) => flows.to[m].some((gw) => gw > 0.02));
  const shared = { along, at, onAt };
  const drawn = even ? evened(flows) : flows;
  const over = even ? ", averaged over a week" : "";
  return (
    <div className="flex flex-col gap-5">
      <figure>
        <figcaption className="mb-1 font-bold">What generated the power, GW{over}</figcaption>
        <MixChart flows={drawn} {...shared} />
        <p className="mt-2 mb-1 text-sm text-muted">
          {at === null ? `Share of ${whole}` : `GW, ${along.name(at)}`}
        </p>
        <MixKey flows={flows} at={at} />
        <p className="mt-2 text-sm text-muted">
          Paler, and under the line, is power going out: abroad, or into store.
        </p>
      </figure>
      <figure>
        <figcaption className="mb-1 flex flex-wrap items-center justify-between gap-x-3">
          <span className="font-bold">What power cost, £ a MWh</span>
          {system && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-[15px]">
              <input
                type="checkbox"
                checked={both}
                onChange={(e) => setBoth(e.target.checked)}
                className="size-5 accent-chart"
              />
              System price too
            </label>
          )}
        </figcaption>
        <PriceChart price={price} system={both ? system : null} avg={avg} {...shared} />
        <p className="mt-1 flex flex-wrap gap-x-4 text-[15px]">
          <Line className="h-1 rounded-full bg-chart">
            Market price
            {at !== null && <strong className="tabular-nums">{pounds(price[at])}</strong>}
          </Line>
          {both && system && (
            <Line className="h-0.5 rounded-full bg-text">
              System price
              {at !== null && <strong className="tabular-nums">{pounds(system[at])}</strong>}
            </Line>
          )}
          <Line className="border-t-2 border-dotted border-muted">
            Average <strong className="tabular-nums">{pounds(avg)}</strong>
          </Line>
        </p>
        {both && (
          <p className="mt-1.5 text-sm text-muted">
            The system price is what you pay, or get, for generating or using a different amount
            from what you’d said. There’s one for the whole country each half hour.
          </p>
        )}
      </figure>
      <figure>
        <figcaption className="mb-1 font-bold">Batteries and pumped hydro, GW{over}</figcaption>
        <StoreChart flows={drawn} {...shared} />
        <p className="mt-1 flex flex-wrap gap-x-4 text-[15px]">
          {STORES.map((m) => {
            const net = at === null ? 0 : flows.from[m][at] - flows.to[m][at];
            return (
              <span key={m} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className="size-3.5 rounded-[4px]"
                  style={{ background: colour(m) }}
                />
                {MADE_NAMES[m]}
                {at !== null && <strong className="tabular-nums">{num(net, 2)}</strong>}
              </span>
            );
          })}
        </p>
        <p className="mt-1 text-sm text-muted">
          {filling
            ? "Over the line they’re giving power back, and under it they’re filling up."
            : "What they used to fill up isn’t in yet, so this is only what they gave back."}
        </p>
      </figure>
    </div>
  );
}

/** Any day, or today for as far as it's got. */
export type Charted = Pick<Day, "date" | "price" | "system" | "made" | "gave">;

/** A day's charts, which share a time, and the button that runs through it. */
export function DayCharts({ day, play }: { day: Charted; play: Playing }) {
  const { at, running, pick } = play;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Quiet onClick={play.toggle}>
          {running ? (
            <Pause className="size-4" aria-hidden />
          ) : (
            <Play className="size-4" aria-hidden />
          )}
          {running ? "Stop" : "Watch the day"}
        </Quiet>
        <p
          aria-live={running ? "off" : "polite"}
          className="text-[15px] font-semibold tabular-nums"
        >
          {at === null ? "or drag along a chart" : `${clock(at)}: ${pounds(day.price[at])} a MWh`}
        </p>
        {at !== null && !running && (
          <button
            type="button"
            onClick={() => pick(null)}
            className="min-h-11 px-1 text-[15px] font-semibold underline underline-offset-3"
          >
            Whole day
          </button>
        )}
      </div>
      <Trio
        flows={flowsIn(day)}
        price={day.price}
        system={day.system}
        avg={average(day)}
        along={alongDay(day.price.length)}
        at={at}
        onAt={pick}
        whole={`the ${num(allGwh(day))} GWh`}
      />
    </div>
  );
}

/** The same three for a whole year, a day at a time. */
export function YearCharts({ days, onDay }: { days: Day[]; onDay: (date: string) => void }) {
  const [at, setAt] = useState<number | null>(null);
  const price = days.map(average);
  const on = at === null ? undefined : days.at(at);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex min-h-11 flex-wrap items-center gap-x-3">
        <p aria-live="polite" className="text-[15px] font-semibold tabular-nums">
          {on
            ? `${dayName(on.date)}: ${num(gwh(on, "wind"))} GWh of wind, and ${pounds(average(on))} a MWh`
            : "Drag along a chart to pick out a day"}
        </p>
        {on && (
          <button
            type="button"
            onClick={() => onDay(on.date)}
            className="min-h-11 text-[15px] font-semibold underline underline-offset-3"
          >
            Open this day
          </button>
        )}
      </div>
      <Trio
        even
        flows={flowsOver(days)}
        price={price}
        system={null}
        avg={averageOver(days)}
        along={alongDays(days)}
        at={at}
        onAt={setAt}
        whole="everything over the year"
      />
    </div>
  );
}
/** The numbers behind a day's charts. */
export const DayTable = ({ day }: { day: Charted }) => (
  <details>
    <summary className="min-h-11 cursor-pointer py-2 font-semibold underline underline-offset-3">
      The day in numbers
    </summary>
    <p className="pb-1 text-[15px] text-muted">
      GW generated, and £ a MWh. The rest is mostly wood pellets, with some hydro. A minus is power
      going out.
    </p>
    <div
      className="overflow-x-auto"
      // Somewhere that scrolls has to be reachable by keyboard
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
      tabIndex={0}
      role="region"
      aria-label="The day in numbers"
    >
      <table className="w-full text-right text-[15px] whitespace-nowrap tabular-nums [&_td]:px-1.5 [&_td]:py-1 [&_th]:px-1.5 [&_th]:py-1">
        <thead>
          <tr className="border-b border-edge">
            <th scope="col" className="text-left">
              Time
            </th>
            {MADE.map((m) => (
              <th key={m} scope="col">
                {MADE_NAMES[m]}
              </th>
            ))}
            <th scope="col">Market price</th>
            <th scope="col">System price</th>
          </tr>
        </thead>
        <tbody>
          {day.price
            .map((_, i) => i)
            .filter((i) => i % 2 === 0)
            .map((i) => (
              <tr key={i} className="border-b border-edge">
                <th scope="row" className="text-left font-normal">
                  {clock(i)}
                </th>
                {MADE.map((m) => (
                  <td key={m}>{num(day.made[m][i], 1)}</td>
                ))}
                <td>{pounds(day.price[i])}</td>
                <td>{pounds(day.system[i])}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  </details>
);

/** Which price it is, wherever there's a price. */
export const WhichPrice = () => (
  <details className="rounded-xl bg-soft px-4 py-1 text-[15px]">
    <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">Which price is this?</summary>
    <div className="flex flex-col gap-1.5 pb-3">
      <p>
        The <strong>market index price</strong>: the average that power changed hands for on the
        exchange in the run-up to each half hour. It’s free to use, there’s one for every half hour,
        and it’s the one you’re guessing. GWA is worked out from it too.
      </p>
      <p>
        The <strong>day-ahead price</strong> is set at auction the day before, so a GWA worked out
        on that will come out a bit different.
      </p>
      <p>
        The <strong>system price</strong> is what anyone who’s out of balance pays or gets. It’s one
        number for the whole country.
      </p>
      <p>
        <strong>Balancing prices</strong> are different at every station. Each one names its own,
        for turning up and for turning down. They’re on the map.
      </p>
    </div>
  </details>
);
