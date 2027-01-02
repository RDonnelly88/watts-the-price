"use client";

import Link from "next/link";
import { useState } from "react";

import { usePlaying } from "@/components/charts";
import { WithDays } from "@/components/days";
import { LookAt, useLooking } from "@/components/looking";
import { StationMap } from "@/components/map";
import { timeOf } from "@/components/now";
import { Card, PageHead, WIDE, Waiting } from "@/components/ui";
import { useView, type Looking } from "@/hooks/use-view";
import { average, averageOver, dayName, gwh, type Day } from "@/lib/day";
import { look } from "@/lib/looking";
import { useLive } from "@/lib/queries";
import type { Live } from "@/lib/station";
import { num, pounds } from "@/lib/units";

function Today({
  days,
  live,
  stale,
  looking,
}: {
  days: Day[];
  live: Live;
  stale: boolean;
  looking: Looking;
}) {
  const last = live.price.length - 1;
  // Nothing's been picked until it has, so it stays on now as the day moves on
  const [at, setAt] = useState<number | null | "now">("now");
  const play = usePlaying(live.price.length, at === "now" ? last : at, (to) =>
    setAt(to === last ? "now" : to),
  );
  return (
    <>
      <p className="font-semibold" role="status">
        At {timeOf(live.at)}: {num(live.made.wind[last], 1)} GW of wind,{" "}
        {num(live.made.gas[last], 1)} GW of gas, and {pounds(live.price[last])} a MWh.
        {stale && " That’s the last we heard."}
      </p>
      <StationMap days={days} day={live} live={live} play={play} looking={looking} />
    </>
  );
}

function Now({ days, looking }: { days: Day[]; looking: Looking }) {
  const { data: live, isError, refetch } = useLive();
  if (live) return <Today days={days} live={live} stale={isError} looking={looking} />;
  return (
    <Waiting
      failed={isError && "Elexon’s not picking up. The days that have been are all still here."}
      onAgain={() => void refetch()}
    >
      Ringing round every power station…
    </Waiting>
  );
}

function OneDay({ days, day, looking }: { days: Day[]; day: Day; looking: Looking }) {
  const [at, setAt] = useState<number | null>(null);
  return (
    <>
      <p className="font-semibold">
        {dayName(day.date)}: {num(gwh(day, "wind"))} GWh of wind, and {pounds(average(day))} a MWh.{" "}
        <Link
          href="/charts"
          onClick={() => look({ span: "day", date: day.date })}
          className="underline underline-offset-2"
        >
          See its charts
        </Link>
      </p>
      <StationMap
        days={days}
        day={day}
        play={usePlaying(day.price.length, at, setAt)}
        looking={looking}
      />
    </>
  );
}

const STILL = { at: null, running: false, toggle: () => {}, pick: () => {} };
function AllYear({ days, looking }: { days: Day[]; looking: Looking }) {
  return (
    <>
      <p className="font-semibold">
        {dayName(days[0].date)} to {dayName(days[days.length - 1].date)}:{" "}
        {pounds(averageOver(days))} a MWh on average.
      </p>
      <StationMap days={days} day={null} play={STILL} looking={looking} />
    </>
  );
}

/** Every big power station: today, on any day, or over the year. */
export function MapPage() {
  return (
    <main className={WIDE}>
      <PageHead
        title="Map"
        help="Every big power station in Britain: what it generated, what it earned for it, and when it was told to stop. Tap a circle to see what it was up to."
      />
      <WithDays>{(days) => <Stations days={days} />}</WithDays>
    </main>
  );
}

function Stations({ days }: { days: Day[] }) {
  const { span, at, day } = useLooking(days);
  // Kept here, so going from day to day stays on the same part of the map
  const looking = useView();
  return (
    <Card className="flex flex-col gap-4">
      <LookAt days={days} span={span} at={at} />
      {span === "now" ? (
        <Now days={days} looking={looking} />
      ) : span === "day" ? (
        <OneDay key={day.date} days={days} day={day} looking={looking} />
      ) : (
        <AllYear days={days} looking={looking} />
      )}
    </Card>
  );
}
