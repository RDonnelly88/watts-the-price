"use client";

import { Expand, Minus, Pause, Play, Plus } from "lucide-react";
import { useEffect, useId, useRef, useState, type CSSProperties, type PointerEvent } from "react";

import { Frame, alongDay, stepped, type Playing } from "@/components/charts";
import { Ron } from "@/components/people";
import { Pick, Quiet } from "@/components/ui";
import type { Looking } from "@/hooks/use-view";
import { cn } from "@/lib/cn";
import { BRITAIN, NEARBY } from "@/lib/coast";
import { average, averageOver, clock, dayName, type Day } from "@/lib/day";
import { useStationDays, useStations } from "@/lib/queries";
import {
  KIND_NAMES,
  dayTotals,
  isStore,
  type Live,
  type Priced,
  type Shift,
  type Station,
  type StationDay,
  type StationKind,
  type Totals,
} from "@/lib/station";
import { STEPS, stepOf } from "@/lib/steps";
import { money, num, pounds } from "@/lib/units";
import { ALL, CLOSEST, SHAPE, closer, moved, showing, zoomOf, type View } from "@/lib/view";

/* ---------- What's shown ---------- */

const SHOWS = { made: "Generated", earned: "Earned (GWA)", moved: "Balancing" } as const;
type Show = keyof typeof SHOWS;

const INK: Record<StationKind, string> = {
  wind: "var(--source-wind)",
  solar: "var(--source-solar)",
  nuclear: "var(--source-nuclear)",
  gas: "var(--source-gas)",
  biomass: "var(--source-other)",
  hydro: "var(--source-other)",
  pumped: "var(--source-pumped)",
  battery: "var(--source-battery)",
};
/** Hydro and biomass share a colour, as they do on the charts */
const GROUPS = {
  wind: ["wind"],
  solar: ["solar"],
  nuclear: ["nuclear"],
  gas: ["gas"],
  battery: ["battery"],
  pumped: ["pumped"],
  rest: ["biomass", "hydro"],
} as const satisfies Record<string, readonly StationKind[]>;
type Group = keyof typeof GROUPS;
const GROUP_NAMES: Record<Group, string> = {
  wind: "Wind",
  solar: "Solar",
  nuclear: "Nuclear",
  gas: "Gas",
  battery: "Batteries",
  pumped: "Pumped hydro",
  rest: "Hydro, biomass",
};
const groupOf = (k: StationKind) =>
  (Object.keys(GROUPS) as Group[]).find((g) => (GROUPS[g] as readonly StationKind[]).includes(k))!;

const LESS = "var(--map-low)";
const MORE = "var(--map-high)";

type Seen = Station & {
  now: Totals;
  shift?: Shift;
  /** MW: over the day, or at the time that's picked, when it's below nothing for a store that's filling up */ mw: number;
  less: number;
  more: number;
};

function look(
  stations: Station[],
  day: Priced | null,
  all: StationDay["all"] | null,
  at: number | null,
  hours: number,
): Seen[] {
  return stations.map((s) => {
    if (!day || !all) {
      return {
        ...s,
        now: s,
        mw: (s.gwh * 1000) / hours,
        less: (s.down * 1000) / hours,
        more: (s.up * 1000) / hours,
      };
    }
    const shift = all[s.id];
    const now = dayTotals(shift, day);
    const halves = day.price.length;
    const of = (list: number[] | undefined, whole: number) =>
      at === null ? whole : (list?.[at] ?? 0);
    return {
      ...s,
      now,
      shift,
      mw: of(shift?.mw, (now.gwh * 2000) / halves),
      less: at === null ? (now.down * 2000) / halves : of(shift?.down, 0) * 2,
      more: at === null ? (now.up * 2000) / halves : of(shift?.up, 0) * 2,
    };
  });
}

/* ---------- The map ---------- */

const radius = (mw: number, show: Show) =>
  Math.sqrt(Math.abs(mw)) * (show === "moved" ? 1.35 : 0.92);
const vane = "M-0.700 0C-2 -4 -1.400 -10 0 -15C1 -10 1.400 -4 0.700 0Z";
/** The smallest anything's drawn, so it can be seen */
const DOT = 2.2;
/** How much smaller the circles are drawn as it gets closer. They grow on the screen, but slower than the land between them. */
const shrunk = (view: View) => 1 / zoomOf(view) ** 0.55;

/** One station, drawn about (0, 0). */
function Mark({
  s,
  show,
  avg,
  turns,
  picked,
}: {
  s: Seen;
  show: Show;
  avg: number;
  turns: boolean;
  picked: boolean;
}) {
  const ring = (r: number) =>
    picked && <circle r={r + 4} fill="none" className="stroke-text" strokeWidth="2.400" />;
  const still = (
    <>
      <circle r={DOT * 0.8} className="fill-muted" opacity="0.35" />
      {ring(DOT)}
    </>
  );
  if (show === "moved") {
    const [less, more] = [radius(s.less, show), radius(s.more, show)];
    if (Math.max(less, more) < 0.8) return still;
    return (
      <>
        {[
          { r: less, ink: LESS },
          { r: more, ink: MORE },
        ].map(
          ({ r, ink }) =>
            r > 0 && (
              <circle
                key={ink}
                r={Math.max(DOT, r)}
                fill={ink}
                opacity="0.82"
                className="stroke-card"
                strokeWidth="1"
              />
            ),
        )}
        {ring(Math.max(less, more))}
      </>
    );
  }
  if (Math.abs(s.mw) < 0.5) return still;
  const r = Math.max(DOT, radius(s.mw, show));
  if (s.mw < 0) {
    return (
      <>
        <circle r={r} className="fill-card" stroke={INK[s.kind]} strokeWidth="3.500" />
        {ring(r)}
      </>
    );
  }
  const fill =
    show === "earned"
      ? s.now.gwa === null || avg <= 1
        ? "var(--map-even)"
        : stepOf((s.now.gwa / avg) * 100).ink
      : INK[s.kind];
  return (
    <>
      <circle r={r} fill={fill} opacity="0.88" className="stroke-card" strokeWidth="1" />
      {turns && (
        <g transform={`scale(${r / 17})`}>
          <g
            className="blades"
            style={
              {
                "--spin": `${(1.6 / Math.max(0.12, Math.min(1, s.mw / s.most))).toFixed(1)}s`,
              } as CSSProperties
            }
          >
            <circle r="15" fill="none" />
            {[0, 120, 240].map((a) => (
              <path key={a} d={vane} fill="#ffffff" transform={`rotate(${a})`} />
            ))}
          </g>
          <circle r="1.800" fill="#ffffff" />
        </g>
      )}
      {ring(r)}
    </>
  );
}

type Point = { x: number; y: number };
const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const halfway = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
/** Where on the map a point on the screen is. */
const spotAt = (v: View, box: DOMRect, p: Point) => ({
  x: v.x + ((p.x - box.left) * v.w) / box.width,
  y: v.y + ((p.y - box.top) * v.w) / box.width,
});
/** Where the fingers on it, or the mouse, have got to, and how to follow them. */
function useHands({ view, put }: Looking, onTap: (at: Point, box: DOMRect) => void) {
  const down = useRef(new Map<number, Point>());
  const tap = useRef<Point | null>(null);
  const off = (e: PointerEvent<SVGSVGElement>) => down.current.delete(e.pointerId);
  return {
    // All of it's in view to begin with, so one finger on it is somebody scrolling past
    className: zoomOf(view) > 1 ? "cursor-grab touch-none active:cursor-grabbing" : "touch-pan-y",
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => {
      const at = { x: e.clientX, y: e.clientY };
      down.current.set(e.pointerId, at);
      tap.current = down.current.size === 1 ? at : null;
      e.currentTarget.setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => {
      const from = down.current.get(e.pointerId);
      if (!from) return;
      const to = { x: e.clientX, y: e.clientY };
      const other = [...down.current].find(([id]) => id !== e.pointerId)?.[1];
      const box = e.currentTarget.getBoundingClientRect();
      down.current.set(e.pointerId, to);
      if (tap.current && apart(tap.current, to) > 10) tap.current = null;
      put((v) => {
        const [was, is] = other ? [halfway(from, other), halfway(to, other)] : [from, to];
        const near = other
          ? closer(v, apart(to, other) / Math.max(1, apart(from, other)), spotAt(v, box, was))
          : v;
        const per = near.w / box.width;
        return moved(near, (was.x - is.x) * per, (was.y - is.y) * per);
      });
    },
    onPointerUp: (e: PointerEvent<SVGSVGElement>) => {
      off(e);
      if (tap.current) onTap(tap.current, e.currentTarget.getBoundingClientRect());
      tap.current = null;
    },
    onPointerCancel: (e: PointerEvent<SVGSVGElement>) => {
      off(e);
      tap.current = null;
    },
  };
}

/** A notch of a mouse wheel, or a pinch on a trackpad, which comes as lots of wee ones with Ctrl held down. */
const wheeled = (e: WheelEvent) => {
  const by = e.deltaY * (e.deltaMode === WheelEvent.DOM_DELTA_LINE ? 16 : 1);
  return Math.exp(-Math.max(-30, Math.min(30, by)) * 0.012);
};

const CORNER =
  "grid size-11 place-items-center rounded-lg border border-edge bg-card text-text hover:bg-soft disabled:text-muted disabled:opacity-60";

function Drawing({
  seen,
  show,
  avg,
  looking,
  picked,
  onPick,
  label,
}: {
  seen: Seen[];
  show: Show;
  avg: number;
  looking: Looking;
  picked: number | null;
  onPick: (id: number) => void;
  label: string;
}) {
  const { view, put, glide } = looking;
  const map = useRef<SVGSVGElement>(null);
  const zoom = zoomOf(view);
  const scale = shrunk(view);
  const sizeOf = (s: Seen) => (show === "moved" ? Math.max(s.less, s.more) : Math.abs(s.mw));
  const hands = useHands(looking, (at, box) => {
    const spot = spotAt(view, box, at);
    // The nearest edge wins, so a wee one beside a big one can still be got at
    const far = (s: Seen) => apart(s, spot) - radius(sizeOf(s), show) * scale * 0.6;
    const near = seen.reduce((a, b) => (far(a) < far(b) ? a : b));
    if (far(near) < (26 * view.w) / box.width) onPick(near.id);
  });
  useEffect(() => {
    const svg = map.current;
    if (!svg) return;
    const nearer = (times: number, e: MouseEvent) => {
      const box = svg.getBoundingClientRect();
      const at = { x: e.clientX, y: e.clientY };
      return (v: View) => closer(v, times, spotAt(v, box, at));
    };
    const turn = (e: WheelEvent) => {
      // Without Ctrl it's somebody scrolling down the page
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      put(nearer(wheeled(e), e));
    };
    const twice = (e: MouseEvent) => glide(nearer(2, e));
    // React's own can't stop the browser zooming the whole page
    svg.addEventListener("wheel", turn, { passive: false });
    svg.addEventListener("dblclick", twice);
    return () => {
      svg.removeEventListener("wheel", turn);
      svg.removeEventListener("dblclick", twice);
    };
  }, [put, glide]);
  // Biggest first, so the wee ones are on top, and whichever's picked is on top of them all
  const order = seen.toSorted(
    (a, b) => Number(a.id === picked) - Number(b.id === picked) || sizeOf(b) - sizeOf(a),
  );
  return (
    <div className="relative">
      <svg
        ref={map}
        {...hands}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.w * SHAPE}`}
        role="img"
        aria-label={label}
        className={cn("block w-full rounded-xl select-none", hands.className)}
        style={{ background: "var(--map-sea)" }}
      >
        <path d={NEARBY} fill="var(--map-near)" />
        <path
          d={BRITAIN}
          fill="var(--map-land)"
          stroke="var(--map-shore)"
          strokeWidth={1.4 / zoom}
          strokeLinejoin="round"
        />
        {/* The cat's gone to have a look at Dogger Bank */}
        <g transform="translate(560 262)" aria-hidden>
          <g className="bob">
            <g transform="translate(2 -9) scale(1.300)">
              <Ron />
            </g>
            <path d="M-26 -4H30L22 12H-17Z" fill="#e3202c" />
            <path d="M-26 -4H30L28 1H-23.500Z" fill="#ffcb2e" />
          </g>
          <path
            d="M-40 14q8 -6 16 0t16 0t16 0t16 0t16 0"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.500"
            strokeLinecap="round"
            opacity="0.7"
          />
        </g>
        {order.map((s) => (
          <g key={s.id} transform={`translate(${s.x} ${s.y}) scale(${scale})`}>
            <Mark
              s={s}
              show={show}
              avg={avg}
              turns={s.kind === "wind" && radius(s.mw, show) * scale * zoom > 7}
              picked={s.id === picked}
            />
          </g>
        ))}
      </svg>
      <div role="group" aria-label="Zoom" className="absolute top-2 right-2 flex gap-1.5">
        {zoom > 1 && (
          <button
            type="button"
            aria-label="Show all of it"
            className={CORNER}
            onClick={() => glide(() => ALL)}
          >
            <Expand className="size-5" aria-hidden />
          </button>
        )}
        <button
          type="button"
          aria-label="Zoom out"
          disabled={zoom <= 1}
          className={CORNER}
          onClick={() => glide((v) => closer(v, 0.5))}
        >
          <Minus className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          disabled={zoom >= CLOSEST}
          className={CORNER}
          onClick={() => glide((v) => closer(v, 2))}
        >
          <Plus className="size-5" aria-hidden />
        </button>
      </div>
    </div>
  );
}

function Key({ show, off, onOff }: { show: Show; off: Set<Group>; onOff: (g: Group) => void }) {
  if (show === "made") {
    return (
      <div role="group" aria-label="What to show" className="flex flex-wrap gap-1.5">
        {(Object.keys(GROUPS) as Group[]).map((g) => (
          <button
            key={g}
            type="button"
            aria-pressed={!off.has(g)}
            onClick={() => onOff(g)}
            className={cn(
              "flex min-h-11 items-center gap-2 rounded-lg border border-edge px-3 text-[15px] hover:bg-soft",
              off.has(g) && "line-through opacity-50",
            )}
          >
            <span
              aria-hidden
              className="size-3.5 rounded-full"
              style={{ background: INK[GROUPS[g][0]] }}
            />
            {GROUP_NAMES[g]}
          </button>
        ))}
      </div>
    );
  }
  const items =
    show === "moved"
      ? [
          { ink: LESS, name: "Told to generate less" },
          { ink: MORE, name: "Asked to generate more" },
        ]
      : STEPS;
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[15px]">
      {items.map((s) => (
        <li key={s.name} className="flex items-center gap-2">
          <span aria-hidden className="size-3.5 rounded-full" style={{ background: s.ink }} />
          {s.name}
        </li>
      ))}
    </ul>
  );
}

/* ---------- One station ---------- */

/** What it did through the day, what it would've if it hadn't been told to stop, and the price under that. */
function ShiftChart({
  s,
  day,
  at,
  onAt,
}: {
  s: Seen;
  day: Priced;
  at: number | null;
  onAt: (n: number | null) => void;
}) {
  const halves = day.price.length;
  const mw = Array.from({ length: halves }, (_, i) => s.shift?.mw?.[i] ?? 0);
  // Told to generate less, a store fills up, which isn’t something it would have generated
  const held = s.now.down >= 0.05 && !isStore(s.kind);
  const could = mw.map((n, i) => n + (held ? (s.shift?.down?.[i] ?? 0) * 2 : 0));
  const [least, most] = [Math.min(0, ...mw), Math.max(...could, 1)];
  const [cheap, dear] = [Math.min(0, ...day.price), Math.max(...day.price, 20)];
  const shared = { along: alongDay(halves), filled: halves, at, onAt };
  return (
    <div className="flex flex-col gap-2">
      <figure>
        <figcaption className="flex flex-wrap gap-x-4 text-sm">
          <span className="flex items-center gap-1.5">
            <span
              aria-hidden
              className="size-3 rounded-[3px]"
              style={{ background: INK[s.kind] }}
            />
            {s.shift?.about ? "Generated, about, MW" : "Generated, MW"}
            {at !== null && <strong className="tabular-nums">{num(mw[at])}</strong>}
          </span>
          {least < 0 && <span className="text-muted">Filling up’s under the line</span>}
          {held && (
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="w-5 border-t-2 border-dashed border-text" />
              If it hadn’t been told to generate less
            </span>
          )}
        </figcaption>
        <Frame
          {...shared}
          height={124}
          low={least * 1.08}
          top={most * 1.08}
          lines={3}
          label={`${s.name} generated at most ${num(Math.max(...mw))} MW, and on average ${num((s.now.gwh * 2000) / halves)}.${least < 0 ? ` It filled up at up to ${num(-least)} MW.` : ""}`}
        >
          {(to) => (
            <>
              <path
                d={`${stepped(
                  to,
                  mw.map((n) => Math.max(0, n)),
                )}V${to.y(0)}H${to.x(0)}Z`}
                fill={INK[s.kind]}
              />
              {least < 0 && (
                <path
                  d={`${stepped(
                    to,
                    mw.map((n) => Math.min(0, n)),
                  )}V${to.y(0)}H${to.x(0)}Z`}
                  fill={INK[s.kind]}
                  opacity="0.6"
                />
              )}
              {held && (
                <path
                  d={stepped(to, could)}
                  fill="none"
                  className="stroke-text"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
              )}
            </>
          )}
        </Frame>
      </figure>
      <figure>
        <figcaption className="flex items-center gap-1.5 text-sm">
          <span aria-hidden className="h-1 w-5 rounded-full bg-chart" />
          Market price, £ a MWh
          {at !== null && <strong className="tabular-nums">{pounds(day.price[at])}</strong>}
        </figcaption>
        <Frame
          {...shared}
          height={96}
          low={cheap * 1.1}
          top={dear * 1.1}
          lines={2}
          label={`The market price ran from ${pounds(Math.min(...day.price))} to ${pounds(dear)} a MWh.`}
        >
          {(to) => (
            <path
              d={stepped(to, day.price)}
              fill="none"
              className="stroke-chart"
              strokeWidth="2.500"
              strokeLinejoin="round"
            />
          )}
        </Frame>
      </figure>
    </div>
  );
}

/** Something worth knowing about what it did, if there is anything. */
function remark(s: Seen) {
  const t = s.now;
  if (s.kind === "wind" && t.down > t.gwh && t.down > 0.2) {
    return "It was told to stop for more than it generated, most likely because the wires to where it’s wanted were full.";
  }
  if (t.up > t.gwh * 0.4 && t.up > 0.05 && s.kind === "gas") {
    return "A lot of that was by request, to fill in where the wires can’t reach.";
  }
  return null;
}

const SAVED: Record<StationKind, string> = {
  wind: "It had already sold that power and kept the money, so it gave some of it back.",
  solar: "It had already sold that power and kept the money, so it gave some of it back.",
  nuclear: "It had already sold that power and kept the money, so it gave some of it back.",
  gas: "It had already sold that power and kept the money. Not generating it saved on gas, so it paid some of the saving back.",
  biomass:
    "It had already sold that power and kept the money. Not generating it saved on fuel, so it paid some of the saving back.",
  hydro:
    "It had already sold that power and kept the money. It got to keep the water too, so it paid some of that back.",
  pumped: "Mostly that’s it buying cheap power to pump water back up with.",
  battery: "Mostly that’s it buying cheap power to fill up with.",
};

/** Who paid who for being moved, how much, and why. Nothing's said about pennies. */
function paidFor(
  kind: StationKind,
  way: "less" | "more",
  gwh: number,
  paid: number,
  year: boolean,
) {
  if (Math.abs(paid) < 500 || gwh < 0.05) return null;
  const sum = `${money(Math.abs(paid))} (${pounds(Math.abs(paid) / (gwh * 1000))} a MWh)`;
  // Over a year it can go both ways, and this is what's left
  const it = year ? "All in, it" : "It";
  if (way === "more") {
    return paid > 0
      ? `${it} was paid ${sum} to generate more.`
      : `${it} paid ${sum} to generate more.`;
  }
  if (paid < 0) return `${it} paid ${sum} to generate less. ${SAVED[kind]}`;
  return `${it} was paid ${sum} to generate less.${kind === "wind" || kind === "solar" ? " There’s no fuel to save, and it can miss out on support payments for what it doesn’t generate." : ""}`;
}

function Card({
  s,
  day,
  live,
  planned,
  avg,
  at,
  play,
}: {
  s: Seen;
  day: Priced | null;
  live: boolean;
  planned: boolean;
  avg: number;
  at: number | null;
  play: Playing;
}) {
  const t = s.now;
  const note = live ? null : remark(s);
  const store = isStore(s.kind);
  const about = s.shift?.about ? "About " : "";
  const paid = [
    paidFor(s.kind, "less", t.down, t.downPaid, day === null),
    paidFor(s.kind, "more", t.up, t.upPaid, day === null),
  ].filter((l) => l !== null);
  const rows: [string, string][] = [
    [
      `${store ? "Gave back" : "Generated"}${live ? " so far" : ""}`,
      `${about}${num(t.gwh, t.gwh < 10 ? 1 : 0)} GWh`,
    ],
  ];
  if (t.gwa !== null) {
    rows.push([
      store ? "Sold it at" : "Earned (GWA)",
      `${about}${pounds(t.gwa)} a MWh${avg > 1 ? `, ${num((t.gwa / avg) * 100)}% of the average` : ""}`,
    ]);
  }
  if (t.filledAt !== null) {
    rows.push([
      "Filled up at",
      `${about}${pounds(t.filledAt)} a MWh, with ${num(t.filled, t.filled < 10 ? 1 : 0)} GWh`,
    ]);
  }
  if (t.down >= 0.05) {
    rows.push(["Told to generate less", `${num(t.down, t.down < 10 ? 1 : 0)} GWh`]);
  }
  if (t.up >= 0.05) rows.push(["Asked for more", `${num(t.up, t.up < 10 ? 1 : 0)} GWh`]);
  if (t.down < 0.05 && t.up < 0.05) rows.push(["Balancing", "Not asked to change"]);
  return (
    <div
      aria-live={play.running ? "off" : "polite"}
      className="rounded-2xl border-2 px-4 py-3"
      style={{ borderColor: INK[s.kind] }}
    >
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="display text-2xl">{s.name}</span>
        <span className="text-[15px] text-muted">
          {KIND_NAMES[s.kind]}
          {at !== null && day
            ? `, ${s.mw < 0 ? "filling up at " : ""}${num(Math.abs(s.mw))} MW ${live && at === day.price.length - 1 ? "now" : `at ${clock(at)}`}`
            : ""}
        </span>
      </p>
      <dl className="mt-1.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      {paid.map((line) => (
        <p key={line} className="mt-2 text-[15px]">
          {line}
        </p>
      ))}
      {day && s.shift && (
        <div className="mt-3">
          <ShiftChart s={s} day={day} at={at} onAt={play.pick} />
        </div>
      )}
      {note && <p className="mt-2 text-[15px]">{note}</p>}
      {s.shift?.about && !planned && (
        <p className="mt-2 text-sm text-muted">
          Some of its meter readings are missing for this day, so this goes by what it planned and
          what it was told to change.
        </p>
      )}
      {day && s.gwa !== null && (
        <p className="mt-2 text-[15px] text-muted">
          Over the year it {store ? "gave back" : "generated"} {num(s.gwh)} GWh at {pounds(s.gwa)} a
          MWh
          {s.down >= 1 ? `, and was told not to generate ${num(s.down)} more` : ""}.
        </p>
      )}
      {s.near && (
        <p className="mt-2 text-sm text-muted">
          Drawn at the nearest town, so it’s only roughly there.
        </p>
      )}
    </div>
  );
}

const gwhOf = (n: number) => `${num(n, n < 10 ? 1 : 0)} GWh`;
/** £ a MWh it was paid to be moved, or paid itself if it's below nothing. */
const pricedAt = (gwh: number, paid: number) => (gwh >= 0.05 ? paid / (gwh * 1000) : null);

const LISTS: Record<Show, { name: string; by: (s: Seen) => number; says: (s: Seen) => string }[]> =
  {
    made: [{ name: "Generated the most", by: (s) => s.now.gwh, says: (s) => gwhOf(s.now.gwh) }],
    earned: [
      {
        name: "Earned the most a MWh",
        by: (s) => s.now.gwa ?? 0,
        says: (s) => pounds(s.now.gwa ?? 0),
      },
      {
        name: "Earned the least",
        by: (s) => -(s.now.gwa ?? 0),
        says: (s) => pounds(s.now.gwa ?? 0),
      },
    ],
    moved: [
      {
        name: "Told to generate less",
        by: (s) => s.now.down,
        says: (s) => `${gwhOf(s.now.down)} at ${pounds(pricedAt(s.now.down, s.now.downPaid) ?? 0)}`,
      },
      {
        name: "Asked for more",
        by: (s) => s.now.up,
        says: (s) => `${gwhOf(s.now.up)} at ${pounds(pricedAt(s.now.up, s.now.upPaid) ?? 0)}`,
      },
    ],
  };

/** Somewhere that only ran for ten minutes can earn anything, so what's earned is only ranked for the ones that generated a fair bit. */
const counts = (s: Seen, show: Show, day: boolean) =>
  show !== "earned" || (s.now.gwa !== null && s.now.gwh >= (day ? 0.3 : 30));

const COLUMNS = [
  "Output, GWh",
  "GWA",
  "Told less, GWh",
  "Price of less",
  "Told more, GWh",
  "Price of more",
];
const priced = (gwh: number, paid: number) => {
  const at = pricedAt(gwh, paid);
  return at === null ? "" : pounds(at);
};
function Table({ seen, by }: { seen: Seen[]; by: (s: Seen) => number }) {
  const [open, setOpen] = useState(false);
  return (
    <details onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-2.5 font-semibold underline underline-offset-3">
        All {seen.length} in numbers
      </summary>
      {open && (
        <div
          className="max-h-[60vh] overflow-auto rounded-xl border border-edge"
          // Somewhere that scrolls has to be reachable by keyboard
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          role="region"
          aria-label="Every station in numbers"
        >
          <table className="w-full text-sm tabular-nums">
            <thead className="sticky top-0 bg-card">
              <tr>
                {["Station", ...COLUMNS].map((c, i) => (
                  <th
                    key={c}
                    scope="col"
                    className={cn("px-2 py-2 align-bottom", i ? "text-right" : "text-left")}
                  >
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...seen]
                .toSorted((a, b) => by(b) - by(a))
                .map((s) => (
                  <tr key={s.id} className="border-t border-edge">
                    <th scope="row" className="px-2 py-1.5 text-left font-semibold">
                      {s.name}
                      <span className="block font-normal text-muted">{KIND_NAMES[s.kind]}</span>
                    </th>
                    {[
                      num(s.now.gwh, 1),
                      s.now.gwa === null ? "" : pounds(s.now.gwa),
                      num(s.now.down, 1),
                      priced(s.now.down, s.now.downPaid),
                      num(s.now.up, 1),
                      priced(s.now.up, s.now.upPaid),
                    ].map((v, i) => (
                      <td key={COLUMNS[i]} className="px-2 py-1.5 text-right">
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
    </details>
  );
}

function Lists({
  seen,
  show,
  picked,
  onPick,
  day,
}: {
  seen: Seen[];
  show: Show;
  picked: number | null;
  onPick: (id: number) => void;
  day: boolean;
}) {
  return (
    <div className={cn("grid gap-4", LISTS[show].length > 1 && "sm:grid-cols-2")}>
      {LISTS[show].map(({ name, by, says }) => (
        <div key={name}>
          <h2 className="font-bold">{name}</h2>
          <ol className="mt-1">
            {seen
              .filter((s) => counts(s, show, day) && (show === "earned" || by(s) >= 0.05))
              .toSorted((a, b) => by(b) - by(a))
              .slice(0, 5)
              .map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    aria-pressed={picked === s.id}
                    onClick={() => onPick(s.id)}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-[15px] hover:bg-soft",
                      picked === s.id && "bg-soft font-semibold",
                    )}
                  >
                    <span
                      aria-hidden
                      className="size-3 shrink-0 rounded-full"
                      style={{ background: INK[s.kind] }}
                    />
                    <span className="min-w-0 flex-1">{s.name}</span>
                    <span className="tabular-nums">{says(s)}</span>
                  </button>
                </li>
              ))}
          </ol>
        </div>
      ))}
    </div>
  );
}

/** What's on the map, in a line or two. */
const explained = (show: Show, at: number | null, avg: number, over: string) => {
  if (show === "made") {
    return `The bigger the circle, the more it ${at === null ? "generated" : "was generating"}. A hollow one’s filling up.`;
  }
  if (show === "earned") {
    return `The GWA is the average price each station got ${over}, counting each half hour by how much it generated in it. They all get the same price at the same time, so what sets them apart is when they generate. The average was ${pounds(avg)}.`;
  }
  return "Who the National Energy System Operator told to turn down, and who it asked to generate more, often because the wires in between were full. Each station names its own price for it, so they’re all different. A minus is what the station paid back.";
};

/** Every big power station, on the day or over the year, and what each was up to. */
export function StationMap({
  days,
  day,
  live,
  play,
  looking,
}: {
  days: Day[];
  day: Priced | null;
  live?: Live;
  play: Playing;
  looking: Looking;
}) {
  const slider = useId();
  const find = useId();
  const { data: stations, isError: lost } = useStations();
  const { data: week, isError: missing } = useStationDays(day && !live ? day.date : null);
  const [show, setShow] = useState<Show>("made");
  const [off, setOff] = useState<Set<Group>>(new Set());
  const [chosen, setChosen] = useState<number | null>(null);
  const found = day && week?.find((d) => d.date === day.date);
  const all = live ? live.all : found?.all;
  const planned = live !== undefined || (found ? "planned" in found : false);
  if (lost || missing || (day && week && !found)) {
    return (
      <div className="rounded-xl bg-soft px-4 py-3">
        <p className="font-bold">No map for this one</p>
        <p>
          {lost || !day
            ? "It wouldn’t load. Try the page again."
            : "Elexon hasn’t got what each station generated that day. The days either side are fine."}
        </p>
      </div>
    );
  }
  if (!stations || (day && !all)) {
    return (
      <p
        role="status"
        className="grid min-h-[60vw] place-items-center rounded-xl bg-soft px-4 py-3 sm:min-h-[400px]"
      >
        Finding everyone on the map…
      </p>
    );
  }
  // In any one half hour there's only the one price, so what was earned is only ever over them all
  const timed = day !== null && show !== "earned";
  const at = timed ? play.at : null;
  const some = days.filter((d) => d.date <= stations.to);
  const avg = day ? average(day) : averageOver(some);
  const seen = look(stations.all, day, all ?? null, at, some.length * 24);
  const shown = show === "made" ? seen.filter((s) => !off.has(groupOf(s.kind))) : seen;
  const lead = shown
    .filter((s) => counts(s, show, day !== null))
    .toSorted((a, b) => LISTS[show][0].by(b) - LISTS[show][0].by(a))[0];
  // A wind farm goes first, where there's a choice
  const windy =
    show === "made"
      ? shown
          .filter((s) => s.kind === "wind" && s.now.gwh > 0)
          .toSorted((a, b) => b.now.gwh - a.now.gwh)[0]
      : null;
  const picked = shown.find((s) => s.id === chosen) ?? windy ?? lead;
  /** Picked by name, so it might not be in view */
  const goTo = (id: number) => {
    setChosen(id);
    const s = shown.find((x) => x.id === id);
    if (s) looking.glide((v) => showing(v, s));
  };
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <Pick
          label="What the map shows"
          options={Object.keys(SHOWS) as Show[]}
          names={SHOWS}
          value={show}
          onChange={setShow}
        />
        <p className="max-w-[75ch] text-[15px]">
          {explained(show, at, avg, live ? "so far today" : day ? "over the day" : "over the year")}
        </p>
      </div>
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,460px)_minmax(0,1fr)] lg:gap-8">
        <div className="mx-auto flex w-full max-w-[460px] flex-col gap-3">
          {timed && (
            <div className="flex items-center gap-2">
              <Quiet
                aria-label={play.running ? "Stop" : "Play the day on the map"}
                className="w-11 shrink-0 px-0"
                onClick={play.toggle}
              >
                {play.running ? (
                  <Pause className="size-4" aria-hidden />
                ) : (
                  <Play className="size-4" aria-hidden />
                )}
              </Quiet>
              <label htmlFor={slider} className="sr-only">
                Time of day
              </label>
              <input
                id={slider}
                type="range"
                min={-1}
                max={day.price.length - 1}
                value={at ?? -1}
                aria-valuetext={at === null ? (live ? "Today so far" : "The whole day") : clock(at)}
                onChange={(e) =>
                  play.pick(Number(e.target.value) < 0 ? null : Number(e.target.value))
                }
                className="h-11 min-w-0 flex-1 accent-chart"
              />
              <output
                htmlFor={slider}
                className="w-20 text-right text-[15px] font-semibold tabular-nums"
              >
                {at === null
                  ? live
                    ? "So far"
                    : "All day"
                  : live && at === day.price.length - 1
                    ? "Now"
                    : clock(at)}
              </output>
            </div>
          )}
          <Drawing
            seen={shown}
            show={show}
            avg={avg}
            looking={looking}
            picked={picked?.id ?? null}
            onPick={setChosen}
            label={`Map of ${shown.length} power stations${day ? ` on ${dayName(day.date)}` : " over the year"}. The lists say the same.`}
          />
          <p className="text-sm text-muted">
            Pinch to zoom, or hold Ctrl and scroll. Drag to move about.
          </p>
          <Key
            show={show}
            off={off}
            onOff={(g) => {
              const next = new Set(off);
              if (!next.delete(g)) next.add(g);
              setOff(next);
            }}
          />
          {planned && (
            <p className="rounded-xl bg-soft px-4 py-3 text-[15px]">
              <strong>Near enough, not exact.</strong> Every station has to say what it’s about to
              generate. This is that, plus what the grid’s told it to change. The meters take about
              a week to be read{live ? "" : ", and then they’ll be used instead"}.
            </p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex items-center gap-2">
            <label htmlFor={find} className="shrink-0 font-semibold">
              Find one
            </label>
            <select
              id={find}
              value={picked?.id ?? ""}
              onChange={(e) => goTo(Number(e.target.value))}
              className="min-h-11 min-w-0 flex-1 rounded-lg border border-edge bg-card px-3 text-base"
            >
              {shown
                .toSorted((a, b) => a.name.localeCompare(b.name))
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
            </select>
          </div>
          {picked && (
            <Card
              s={picked}
              day={day}
              live={live !== undefined}
              planned={planned}
              avg={avg}
              at={at}
              play={play}
            />
          )}
          <Lists
            seen={shown}
            show={show}
            picked={picked?.id ?? null}
            onPick={goTo}
            day={day !== null}
          />
        </div>
      </div>
      <Table seen={shown} by={LISTS[show][0].by} />
      <p className="text-sm text-muted">
        These are the stations that sell straight into the national market. Rooftop solar and most
        smaller sites don’t, so they’re not here. What they earned is before any contract or
        subsidy.
      </p>
    </div>
  );
}
