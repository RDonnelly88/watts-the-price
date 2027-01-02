"use client";

import { Levels, Scene } from "@/components/scene";
import { Quiet } from "@/components/ui";
import { allGwh, average, dayName } from "@/lib/day";
import { useDays, useLive } from "@/lib/queries";
import { ALONE } from "@/lib/site";
import { num, pounds } from "@/lib/units";

const TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
export const timeOf = (at: string) => TIME.format(new Date(at)).replace(" ", "");

/** Where Britain's power is coming from this minute, or on the last whole day if there's no finding out. */
export function Now() {
  const { data: days } = useDays();
  const { data: live, isError, refetch } = useLive();
  const last = days?.at(-1);
  // Nothing's drawn from the day before while there's still a chance of the real thing
  const day = live ?? (isError || ALONE ? last : undefined);
  const at = live ? live.price.length - 1 : null;
  return (
    <section aria-labelledby="now" className="overflow-hidden rounded-2xl bg-card text-text">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 px-4 pt-3 pb-2">
        <h2 id="now" className="display text-2xl">
          {live ? "Britain right now" : day ? dayName(day.date) : "Britain right now"}
        </h2>
        <p role="status" className="font-semibold tabular-nums">
          {live
            ? `${timeOf(live.at)}, ${pounds(live.price[live.price.length - 1])} a MWh`
            : day
              ? `${pounds(average(day))} a MWh`
              : "Ringing round…"}
        </p>
      </header>
      <div className="relative aspect-[2/1] overflow-hidden bg-soft">
        {day && <Scene day={day} at={at} className="block w-full" />}
      </div>
      <div className="min-h-[5.5rem] px-1 pt-3 pb-3 sm:px-3">
        {day && <Levels day={day} at={at} />}
        {day && (
          <p className="mt-2 text-center text-sm text-muted">
            {at === null ? `GWh over the day, out of ${num(allGwh(day))}` : "GW, this minute"}
          </p>
        )}
      </div>
      {isError && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-edge px-4 py-3 text-[15px]">
          <p>
            {live
              ? "Elexon’s not picking up, so that’s the last we heard."
              : "Elexon’s not picking up, so this is the last whole day."}
          </p>
          <Quiet onClick={() => void refetch()}>Try again</Quiet>
        </div>
      )}
    </section>
  );
}
