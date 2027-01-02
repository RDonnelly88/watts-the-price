"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import { useSyncExternalStore } from "react";

import { Pick, Quiet } from "@/components/ui";
import type { Day } from "@/lib/day";
import { SPANS, START, look, lookingAt, watchLooking, type Span } from "@/lib/looking";
import { ALONE } from "@/lib/site";

/** The day that's being looked at, if there's only the one, and what it's over. */
export function useLooking(days: Day[]) {
  const { span, date } = useSyncExternalStore(watchLooking, lookingAt, () => START);
  const found = days.findIndex((d) => d.date === date);
  const at = found < 0 ? days.length - 1 : found;
  return { span: span === "now" && ALONE ? "day" : span, at, day: days[at] };
}

const ALL = Object.keys(SPANS) as Span[];

/** Today, a day or the year, and which day. */
export function LookAt({ days, span, at }: { days: Day[]; span: Span; at: number }) {
  const go = (to: number) => {
    const day = days.at(to);
    if (day) look({ span: "day", date: day.date });
  };
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Pick
        label="Over how long"
        options={ALL.filter((s) => s !== "now" || !ALONE)}
        names={SPANS}
        value={span}
        onChange={(to) => look({ span: to })}
      />
      {span === "day" && (
        <div className="flex items-center gap-1.5">
          <Quiet
            aria-label="The day before"
            className="w-11 px-0"
            disabled={at === 0}
            onClick={() => go(at - 1)}
          >
            <ChevronLeft className="size-5" aria-hidden />
          </Quiet>
          <input
            type="date"
            aria-label="Which day"
            value={days[at].date}
            min={days[0].date}
            max={days[days.length - 1].date}
            onChange={(e) => {
              const to = days.findIndex((d) => d.date === e.target.value);
              if (to >= 0) go(to);
            }}
            className="min-h-11 rounded-lg border border-edge bg-card px-3 text-base font-semibold"
          />
          <Quiet
            aria-label="The day after"
            className="w-11 px-0"
            disabled={at === days.length - 1}
            onClick={() => go(at + 1)}
          >
            <ChevronRight className="size-5" aria-hidden />
          </Quiet>
        </div>
      )}
    </div>
  );
}
