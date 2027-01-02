import { useId, type CSSProperties } from "react";

import { Ron } from "@/components/people";
import { CAST, amount, doing, type Blow, type Doing } from "@/lib/cast";
import { cn } from "@/lib/cn";
import { MADE_NAMES, type Power } from "@/lib/day";
import { num } from "@/lib/units";

const INK = "#0b2f35";

type Mood = "asleep" | "fine" | "thrilled" | "worn";

/** Two eyes and a mouth, about (0, 0). */
function Face({ mood, s = 1 }: { mood: Mood; s?: number }) {
  return (
    <g
      transform={`scale(${s})`}
      fill="none"
      stroke={INK}
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="-11" cy="4" r="3.4" fill="#ff8f6b" stroke="none" opacity="0.6" />
      <circle cx="11" cy="4" r="3.4" fill="#ff8f6b" stroke="none" opacity="0.6" />
      {mood === "asleep" ? (
        <>
          <path d="M-9 -3q2.500 2.500 5 0M4 -3q2.500 2.500 5 0" />
          <ellipse cx="0" cy="7" rx="2.200" ry="2.800" fill={INK} stroke="none" />
        </>
      ) : mood === "worn" ? (
        <>
          <path d="M-9 -5l4 2l-4 2M9 -5l-4 2l4 2" />
          <path d="M-6 8q2 -3 4 0t4 0t4 0" />
        </>
      ) : (
        <>
          <ellipse cx="-6" cy="-3" rx="2.200" ry="3" fill={INK} stroke="none" />
          <ellipse cx="6" cy="-3" rx="2.200" ry="3" fill={INK} stroke="none" />
          <circle cx="-5.300" cy="-4" r="0.800" fill="#ffffff" stroke="none" />
          <circle cx="6.700" cy="-4" r="0.800" fill="#ffffff" stroke="none" />
          {mood === "thrilled" ? (
            <path d="M-6.500 4q6.500 1.500 13 0q-1 8 -6.500 8t-6.500 -8Z" fill="#a8321f" />
          ) : (
            <path d="M-5 5q5 4.500 10 0" />
          )}
        </>
      )}
    </g>
  );
}

const Zed = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y})`}>
    <g fill="none" stroke="#ffffff" strokeLinejoin="round" strokeLinecap="round" className="hop">
      <path d="M0 0h8l-8 9h8" strokeWidth="2.600" />
      <path d="M13 -11h6l-6 7h6" strokeWidth="2.200" />
    </g>
  </g>
);

const blade = "M-3.500 0C-9 -20 -6 -56 0 -92C5 -56 6 -20 3.500 0Z";
const Blades = ({ spin }: { spin: string }) => (
  <g className="blades" style={{ "--spin": spin } as CSSProperties}>
    <circle r="92" fill="none" />
    {[20, 140, 260].map((a) => (
      <path
        key={a}
        d={blade}
        fill="#ffffff"
        stroke="#b9d2d3"
        strokeWidth="1.500"
        transform={`rotate(${a})`}
      />
    ))}
  </g>
);

/** One of the others, further off. */
const Far = ({ x, y, s, spin }: { x: number; y: number; s: number; spin: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path d="M-5 0L-3 -150H3L5 0Z" fill="#f3f8f7" />
    <g transform="translate(0 -150)">
      <Blades spin={spin} />
      <circle r="6" fill="#dfeceb" />
    </g>
  </g>
);

const Cloud = ({
  x,
  y,
  s = 1,
  fill = "#ffffff",
}: {
  x: number;
  y: number;
  s?: number;
  fill?: string;
}) => (
  <path
    transform={`translate(${x} ${y}) scale(${s})`}
    d="M-44 14a15 15 0 0 1 4 -29a21 21 0 0 1 39 -8a17 17 0 0 1 29 9a14 14 0 0 1 10 28Z"
    fill={fill}
  />
);

const SCARF = ["#00897b", "#ffffff", "#00897b", "#ffffff", "#00897b"];
/** The wind, who's fast asleep when there isn't any. */
function Turbine({ blow, spin }: { blow: Blow; spin: string }) {
  const out = { gale: -8, breezy: 14, light: 48, calm: 78 }[blow];
  return (
    <g transform="translate(62 292) scale(0.78)">
      <ellipse rx="44" ry="10" fill={INK} opacity="0.18" />
      {/* Wellies */}
      <path d="M-20 -14h15v14h-22q-2 -8 7 -9ZM5 -14h15v5q9 1 7 9h-22Z" fill="#00897b" />
      <path d="M-15 -12L-8 -172H8L15 -12Q0 -6 -15 -12Z" fill="#ffffff" />
      <path d="M2 -9L2 -172H8L15 -12Q9 -9.500 2 -9Z" fill="#cfe1e0" />
      <g transform="translate(0 -176)">
        <Blades spin={spin} />
      </g>
      {/* The scarf's in front of the tower and behind the chin */}
      <g transform="translate(6 -148)">
        <g transform={`rotate(${out})`}>
          <g
            className={blow === "calm" ? undefined : "flap"}
            style={{ "--flap": blow === "gale" ? "0.35s" : "0.9s" } as CSSProperties}
          >
            {SCARF.map((c, i) => (
              <path
                key={i}
                d={`M${i * 13} ${-6 + (i % 2) * 2}q6.500 ${i % 2 ? -4 : 4} 13.500 0v12q-6.500 ${i % 2 ? -4 : 4} -13.500 0Z`}
                fill={c}
              />
            ))}
          </g>
        </g>
      </g>
      <path d="M-15 -157q15 9 30 0v11q-15 9 -30 0Z" fill="#00897b" />
      <circle cy="-176" r="27" fill="#ffffff" stroke="#b9d2d3" strokeWidth="2" />
      <g transform="translate(0 -176)">
        <Face mood={blow === "calm" ? "asleep" : blow === "gale" ? "thrilled" : "fine"} s={1.1} />
      </g>
      {blow === "calm" && <Zed x={28} y={-206} />}
    </g>
  );
}

/** The sun, which climbs with the daylight and goes down at night. */
function Sun({ light, sun }: { light: number; sun: Doing["sun"] }) {
  return (
    <g transform={`translate(160 ${176 - light * 96}) scale(0.9)`}>
      <g className="blades" style={{ "--spin": "40s" } as CSSProperties}>
        <circle r="54" fill="none" />
        {Array.from({ length: 10 }, (_, i) => (
          <path key={i} d="M-5 -39L0 -53L5 -39Z" fill="#ffb21e" transform={`rotate(${i * 36})`} />
        ))}
      </g>
      <circle r="34" fill="#ffcb2e" />
      <path d="M0 -34A34 34 0 0 1 0 34Q22 12 0 -34Z" fill="#ffb21e" opacity="0.5" />
      <g transform="translate(0 -1)">
        <Face mood={sun === "low" ? "asleep" : sun === "big" ? "thrilled" : "fine"} s={1.15} />
      </g>
      {sun === "big" ? (
        <path d="M-17 -10H17L15 -1Q9 5 3 -1L0 -6L-3 -1Q-9 5 -15 -1Z" fill={INK} />
      ) : (
        <Cloud
          x={sun === "low" ? 2 : 26}
          y={sun === "low" ? 40 : 30}
          s={sun === "low" ? 1.1 : 0.8}
        />
      )}
    </g>
  );
}

const PANELS = [130, 158, 186];
const Panels = ({ on }: { on: boolean }) =>
  PANELS.map((x) => (
    <g key={x} transform={`translate(${x} 292)`}>
      <path d="M0 0V-9" stroke="#5b7376" strokeWidth="2.500" />
      <path d="M-13 -6L-8 -24H13L8 -6Z" fill={on ? "#2b6f9e" : "#274760"} />
      <path
        d="M-10.500 -15H10.500M-2.500 -6L2.500 -24"
        stroke={on ? "#bfe3f5" : "#4d6f88"}
        strokeWidth="1"
      />
    </g>
  ));

/** Nuclear, which does the same thing all day and all night. */
const Dome = () => (
  <g transform="translate(254 296)">
    <ellipse rx="50" ry="8" fill={INK} opacity="0.18" />
    <path d="M26 -84V-34H34V-84Z" fill="#e5e9ee" />
    <path d="M26 -84h8v7h-8Z" fill="#7c5bd6" />
    <path d="M-36 0V-48A36 36 0 0 1 36 -48V0Z" fill="#ffffff" />
    <path d="M12 -82Q36 -73 36 -48V0H12Z" fill="#dfe4ec" />
    <path d="M-36 -12H36V-4H-36Z" fill="#7c5bd6" />
    <path d="M-46 -20H-20V0H-46Z" fill="#c9cfda" />
    <path d="M-42 -14h5v5h-5ZM-33 -14h5v5h-5Z" fill="#ffe28a" />
    <g transform="translate(0 -46)">
      <Face mood="fine" s={1.15} />
    </g>
  </g>
);

/** Gas, which sweats when everybody's relying on it. */
function Plant({ part }: { part: number }) {
  const on = part > 0.08;
  const busy = part > 0.35;
  return (
    <g transform="translate(353 298) scale(0.84)">
      <ellipse cx="0" cy="0" rx="62" ry="9" fill={INK} opacity="0.18" />
      {on &&
        [0, 1, 2].map((i) => (
          <g key={i}>
            <g transform="translate(-24 -112)">
              <circle
                className="puff"
                r="10"
                fill="#ffffff"
                opacity="0"
                style={{ animationDelay: `${-i * 1.6}s` }}
              />
            </g>
            {part > 0.2 && (
              <g transform="translate(14 -104)">
                <circle
                  className="puff"
                  r="10"
                  fill="#ffffff"
                  opacity="0"
                  style={{ animationDelay: `${-i * 1.6 - 0.8}s` }}
                />
              </g>
            )}
          </g>
        ))}
      <path d="M-33 -50L-30 -108H-18L-15 -50ZM5 -50L8 -100H20L23 -50Z" fill="#f4f1e4" />
      <path d="M-31 -90L-30 -108H-18L-17 -90ZM7 -84L8 -100H20L21 -84Z" fill="#b5651d" />
      <rect x="-50" y="-62" width="100" height="62" rx="6" fill="#f0a24a" />
      <path d="M30 -62H44Q50 -62 50 -56V-6Q50 0 44 0H30Z" fill="#d98a30" />
      <path d="M-50 -56Q-50 -62 -44 -62H44Q50 -62 50 -56V-50H-50Z" fill="#b5651d" />
      <g transform="translate(-4 -26)">
        <Face mood={on ? (busy ? "worn" : "fine") : "asleep"} s={1.3} />
      </g>
      {busy && <path d="M26 -44q6 8 0 11q-6 -3 0 -11Z" fill="#8fd3e6" className="hop" />}
      {!on && <Zed x={26} y={-76} />}
    </g>
  );
}

const TURNED = { left: 0, up: 90, right: 180, down: 270 };
/** Which way the power's going: more of them for more of it. */
const Arrows = ({ way, gw }: { way: keyof typeof TURNED; gw: number }) => (
  <g transform={`rotate(${TURNED[way]})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
    <g className="stream">
      {[0, 1, 2].slice(0, gw > 3 ? 3 : gw > 0.8 ? 2 : 1).map((i, _, all) => (
        <g key={i} transform={`translate(${(i - (all.length - 1) / 2) * 13} 0)`}>
          <path d="M5 -9L-4 0L5 9" stroke="#ffffff" strokeWidth="9" />
          <path d="M5 -9L-4 0L5 9" stroke={INK} strokeWidth="4.500" />
        </g>
      ))}
    </g>
  </g>
);

/** The batteries, filling up when it's cheap and emptying when it isn't. */
function Battery({ state, gw }: { state: Doing["battery"]; gw: number }) {
  const lit = { filling: 2, emptying: 3, resting: 4 }[state];
  return (
    <g transform="translate(450 298)">
      <ellipse rx="38" ry="8" fill={INK} opacity="0.18" />
      <path d="M-19 -6v8M19 -6v8" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      <path d="M-13 -96h26v10h-26Z" fill="#dfeceb" />
      <rect x="-31" y="-88" width="62" height="86" rx="11" fill="#e0559a" />
      <path d="M12 -88H20Q31 -88 31 -77V-13Q31 -2 20 -2H12Z" fill="#c23f81" />
      <g transform="translate(0 -62)">
        <rect x="-22" y="-15" width="44" height="30" rx="13" fill="#ffeaf4" />
        <Face mood={state === "resting" ? "asleep" : "fine"} s={0.95} />
      </g>
      <rect x="-21" y="-38" width="42" height="26" rx="6" fill={INK} />
      {[0, 1, 2, 3].map((i) => (
        <rect
          key={i}
          x={-17 + i * 9}
          y="-34"
          width="6.500"
          height="18"
          rx="2"
          fill={i < lit ? "#7fe3a6" : "#24454c"}
          className={state !== "resting" && i === lit - 1 ? "blink" : undefined}
        />
      ))}
      {state !== "resting" && (
        <g transform="translate(0 -116)">
          <Arrows way={state === "filling" ? "down" : "up"} gw={gw * 2} />
        </g>
      )}
    </g>
  );
}

/** The cables to the neighbours: a plug on the beach, with its lead running out to sea. */
function Plug({ state, gw }: { state: Doing["abroad"]; gw: number }) {
  return (
    <g transform="translate(548 300)">
      <ellipse rx="34" ry="7" fill={INK} opacity="0.18" />
      <path
        d="M22 -14Q44 -8 54 -24T96 -34T170 -30T290 -40T460 -38T840 -46"
        fill="none"
        stroke={INK}
        strokeWidth="7"
        strokeLinecap="round"
      />
      <path
        d="M22 -14Q44 -8 54 -24T96 -34T170 -30T290 -40T460 -38T840 -46"
        fill="none"
        stroke={state === "still" ? "#2f74c8" : "#9fd0ff"}
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="5 9"
        className={state === "still" ? undefined : "flow"}
        style={{ animationDirection: state === "out" ? "reverse" : "normal" }}
      />
      <path d="M-11 -4v6M11 -4v6" stroke={INK} strokeWidth="7" strokeLinecap="round" />
      {/* Two round pins, as it's from over the water */}
      <path d="M-11 -66V-84M11 -66V-84" stroke="#dfeceb" strokeWidth="7" strokeLinecap="round" />
      <path d="M-11 -66V-72M11 -66V-72" stroke="#8fa6ab" strokeWidth="7" />
      <path d="M-30 -58Q-30 -68 -20 -68H20Q30 -68 30 -58V-24Q30 -2 0 -2T-30 -24Z" fill="#2f74c8" />
      <path d="M12 -68H20Q30 -68 30 -58V-24Q30 -8 12 -3.500Z" fill="#245ea6" />
      <g transform="translate(0 -38)">
        <rect x="-23" y="-16" width="46" height="32" rx="14" fill="#e3efff" />
        <Face mood={state === "still" ? "asleep" : "fine"} s={1} />
      </g>
      {state !== "still" && (
        <g transform="translate(0 -106)">
          <Arrows way={state === "in" ? "left" : "right"} gw={gw} />
        </g>
      )}
    </g>
  );
}

const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: ((i * 397) % 1900) - 710,
  y: ((i * 53) % 140) - 20,
  r: 0.8 + (i % 3) * 0.5,
}));
const Thistle = ({ x, y }: { x: number; y: number }) => (
  <g transform={`translate(${x} ${y}) scale(1.250)`}>
    <path
      d="M0 0V-15M0 -4L-7 -10M0 -5L7 -11"
      stroke="#2f7a58"
      strokeWidth="2"
      strokeLinecap="round"
      fill="none"
    />
    <path d="M-5 -20L-6 -27L-2.500 -24L0 -29L2.500 -24L6 -27L5 -20Z" fill="#9b5fc0" />
    <ellipse cy="-18" rx="4.800" ry="4.200" fill="#3f8f69" />
  </g>
);
const Sheep = ({ x, y, tumbling }: { x: number; y: number; tumbling: boolean }) => (
  <g transform={`translate(${x} ${tumbling ? y - 14 : y})`}>
    <g className={tumbling ? "hop" : undefined}>
      <g transform={tumbling ? "rotate(-38)" : undefined}>
        <path d="M-5 -3V3M5 -3V3" stroke="#2b2b2b" strokeWidth="2" />
        <ellipse cy="-6" rx="10" ry="6.500" fill="#ffffff" />
        <ellipse cx="10" cy="-8" rx="4" ry="3.400" fill="#2b2b2b" />
      </g>
    </g>
  </g>
);
const Gust = ({ y, x, delay }: { x: number; y: number; delay: number }) => (
  <path
    className="gust"
    style={{ animationDelay: `${delay}s` }}
    d={`M${x} ${y}h70q16 0 16 -11t-13 -9q-8 1 -7 8`}
    fill="none"
    stroke="#ffffff"
    strokeWidth="3"
    strokeLinecap="round"
  />
);

/** A colour part of the way from one to another. */
function mix(a: string, b: string, t: number) {
  const [x, y] = [a, b].map((h) => Number.parseInt(h.slice(1), 16));
  return `#${[16, 8, 0]
    .map((by) =>
      Math.round(((x >> by) & 255) + (((y >> by) & 255) - ((x >> by) & 255)) * t)
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;
}

const SPIN: Record<Blow, string> = { gale: "1.4s", breezy: "3s", light: "7s", calm: "40s" };

type Shown = { day: Power; at: number | null; className?: string };

/** Everyone out in the weather, over a whole day or at one half hour of it. */
export function Scene({ day, at, className }: Shown) {
  const air = useId();
  const now = doing(day, at);
  const { blow } = now;
  const spin = SPIN[blow];
  const light = Math.min(1, now.light * 1.3);
  const grey = blow === "gale" ? 0.35 : 0;
  const sky = mix("#122a4a", mix("#6fc7dc", "#8fb3bd", grey), light);
  const low = mix("#2c4a6e", mix("#d8f1ee", "#dfe8e4", grey), light);
  const near = mix("#234f4d", "#6db795", 0.25 + light * 0.75);
  const far = mix("#1f4550", "#93cfb4", 0.2 + light * 0.8);
  const sea = mix("#153a5c", "#4fa3c4", 0.15 + light * 0.85);
  return (
    <svg viewBox="0 20 600 300" aria-hidden className={cn("overflow-visible", className)}>
      <defs>
        <linearGradient id={air} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={sky} />
          <stop offset="1" stopColor={low} />
        </linearGradient>
      </defs>
      <rect x="-1200" y="-60" width="3000" height="330" fill={`url(#${air})`} />
      {light < 0.35 &&
        STARS.map((s) => (
          <circle key={s.x} cx={s.x} cy={s.y} r={s.r} fill="#ffffff" opacity={0.85 - light * 2} />
        ))}
      {now.sun === "set" ? (
        <path d="M166 62a27 27 0 1 0 14 44a22 22 0 0 1 -14 -44Z" fill="#fff3c9" />
      ) : (
        <Sun light={light} sun={now.sun} />
      )}
      <g
        opacity={0.35 + light * 0.6}
        className={blow === "calm" ? undefined : "drift"}
        style={{ "--drift": blow === "gale" ? "5s" : "14s" } as CSSProperties}
      >
        <Cloud x={262} y={74} s={0.8} />
        <Cloud x={400} y={54} s={0.6} />
        <Cloud x={-190} y={68} s={1.1} />
        <Cloud x={680} y={72} s={1} />
        <Cloud x={900} y={50} s={0.8} />
        <Cloud x={-420} y={56} s={0.9} />
      </g>
      <rect x="440" y="238" width="1360" height="200" fill={sea} />
      {[690, 790, 880, 1010, 1120].map((x, i) => (
        <Far key={x} x={x} y={244} s={0.34 + (i % 2) * 0.1} spin={spin} />
      ))}
      <path
        d="M-1200 236Q-900 170 -620 210Q-380 160 -180 212Q40 176 220 216Q340 190 430 222Q490 240 520 262V376H-1200Z"
        fill={far}
      />
      {[
        [-520, 212, 0.46],
        [-330, 210, 0.42],
        [-150, 218, 0.5],
        [212, 222, 0.34],
        [304, 214, 0.38],
        [404, 226, 0.34],
      ].map(([x, y, s]) => (
        <Far key={x} x={x} y={y} s={s} spin={spin} />
      ))}
      {/* The land stops at the beach */}
      <path
        d="M-1200 262Q-500 226 -160 258Q60 236 260 256Q400 246 490 264Q560 276 596 300Q612 312 640 376H-1200Z"
        fill="#efdcae"
        opacity={0.35 + light * 0.65}
      />
      <path
        d="M-1200 262Q-500 226 -160 258Q60 236 260 256Q400 246 480 264Q520 276 536 300Q544 320 548 376H-1200Z"
        fill={near}
      />
      <Thistle x={14} y={308} />
      <Thistle x={304} y={314} />
      <Thistle x={404} y={312} />
      <Thistle x={-120} y={308} />
      <Sheep x={104} y={314} tumbling={blow === "gale"} />
      <Sheep x={-60} y={292} tumbling={false} />
      <Sheep x={-250} y={284} tumbling={false} />
      <Panels on={now.sun !== "set"} />
      <Turbine blow={blow} spin={spin} />
      <Dome />
      <Plant part={now.gas} />
      <Battery state={now.battery} gw={Math.abs(amount(day, "battery", at).n)} />
      <Plug
        state={now.abroad}
        gw={Math.abs(amount(day, "abroad", at).n) / (at === null ? 24 : 1)}
      />
      {/* The cat, who hangs on to a fence post when it blows */}
      <g transform="translate(196 318)">
        {blow === "gale" ? (
          <>
            <path d="M0 0V-30" stroke="#a8743f" strokeWidth="6" strokeLinecap="round" />
            <g transform="translate(4 -22)">
              <g className="flap" style={{ "--flap": "0.5s" } as CSSProperties}>
                <g transform="rotate(-8) translate(14 5)">
                  <Ron />
                </g>
              </g>
            </g>
          </>
        ) : (
          <Ron />
        )}
      </g>
      {blow === "gale" && (
        <>
          <Gust x={120} y={132} delay={0} />
          <Gust x={20} y={66} delay={-0.7} />
          <Gust x={300} y={156} delay={-1.3} />
          <Gust x={-240} y={150} delay={-0.4} />
          <Gust x={660} y={130} delay={-1} />
        </>
      )}
    </svg>
  );
}

/** Which way it's going, for the two that can go either. */
const WAYS = {
  battery: { filling: "filling", emptying: "emptying", resting: "resting" },
  abroad: { in: "in", out: "out", still: "still" },
} as const;

/** How much from each of them, in the same order and under the same places. */
export function Levels({ day, at, className }: Shown) {
  const now = doing(day, at);
  const way = { battery: WAYS.battery[now.battery], abroad: WAYS.abroad[now.abroad] };
  return (
    <ul className={cn("grid grid-cols-6 text-center leading-tight", className)}>
      {CAST.map((who) => {
        const { n, unit } = amount(day, who, at);
        return (
          <li key={who} className="min-w-0">
            <span className="display block text-[19px] tabular-nums sm:text-2xl">
              {num(Math.abs(n), unit === "GW" ? 1 : 0)}
            </span>
            <span className="sr-only">{unit}</span>
            <span className="block text-[13px] sm:text-[15px]">
              {who === "abroad" ? "Abroad" : MADE_NAMES[who]}
            </span>
            {at !== null && (who === "battery" || who === "abroad") && (
              <span className="block text-[13px] text-muted">{way[who]}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
