"use client";

import { Minus, Plus } from "lucide-react";

import { Quiet } from "@/components/ui";
import { num, pounds } from "@/lib/units";
import { FULL, LOSE, type Call } from "@/lib/week";

type Mark = { name: string; at: number };

function Dial({
  label,
  value,
  set,
  low,
  high,
  by,
  unit,
  marks,
}: {
  label: string;
  value: number;
  set: (n: number) => void;
  low: number;
  high: number;
  by: number;
  unit: (n: number) => string;
  marks: Mark[];
}) {
  const to = (n: number) => set(Math.min(high, Math.max(low, n)));
  return (
    <div>
      <p className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-bold">{label}</span>
        <output className="display text-3xl tabular-nums">{unit(value)}</output>
      </p>
      <div className="mt-1 flex items-center gap-2">
        <Quiet
          aria-label={`${label}: less`}
          className="w-11 shrink-0 px-0"
          onClick={() => to(value - by)}
        >
          <Minus className="size-4" aria-hidden />
        </Quiet>
        <input
          type="range"
          aria-label={label}
          aria-valuetext={unit(value)}
          min={low}
          max={high}
          step={1}
          value={value}
          onChange={(e) => to(Number(e.target.value))}
          className="h-11 min-w-0 flex-1 accent-chart"
        />
        <Quiet
          aria-label={`${label}: more`}
          className="w-11 shrink-0 px-0"
          onClick={() => to(value + by)}
        >
          <Plus className="size-4" aria-hidden />
        </Quiet>
      </div>
      <p className="flex flex-wrap gap-x-4 text-[15px] text-muted">
        {marks.map((m) => (
          <button
            key={m.name}
            type="button"
            onClick={() => to(Math.round(m.at))}
            className="min-h-9 underline decoration-dotted underline-offset-3"
          >
            {m.name}: <span className="font-semibold tabular-nums">{unit(m.at)}</span>
          </button>
        ))}
      </p>
    </div>
  );
}

/** The two numbers that make a call, and what there is to go by for each. */
export function Dials({
  call,
  onCall,
  wind,
  price,
}: {
  call: Call;
  onCall: (c: Call) => void;
  wind: Mark[];
  price: Mark[];
}) {
  return (
    <>
      <Dial
        label="Wind tomorrow"
        value={call.wind}
        set={(n) => onCall({ ...call, wind: n })}
        low={0}
        high={600}
        by={5}
        unit={(n) => `${num(n)} GWh`}
        marks={wind}
      />
      <Dial
        label="Average price tomorrow"
        value={call.price}
        set={(n) => onCall({ ...call, price: n })}
        low={-20}
        high={Math.max(200, ...price.map((m) => Math.ceil((m.at * 2) / 50) * 50))}
        by={1}
        unit={pounds}
        marks={price}
      />
      <p className="text-[15px] text-muted">
        {FULL} points for each. You lose one for every {LOSE.gwh} GWh you’re out, and one for every{" "}
        {pounds(LOSE.pounds)}. The price is a MWh, averaged over the day.
      </p>
    </>
  );
}
