"use client";

import Link from "next/link";
import { useState } from "react";

import {
  DayCharts,
  DayTable,
  WhichPrice,
  YearCharts,
  usePlaying,
  type Charted,
} from "@/components/charts";
import { WithDays } from "@/components/days";
import { EarnedChart, Year } from "@/components/earned";
import { LookAt, useLooking } from "@/components/looking";
import { timeOf } from "@/components/now";
import { Rich } from "@/components/rich";
import { Card, MAIN, PageHead, Waiting } from "@/components/ui";
import { average, averageOver, dayName, type Day } from "@/lib/day";
import { look } from "@/lib/looking";
import { useLive } from "@/lib/queries";
import { gridSays, headline, standfirst, yearSays } from "@/lib/story";
import { pounds } from "@/lib/units";

function Played({ day }: { day: Charted }) {
  const [at, setAt] = useState<number | null>(null);
  return <DayCharts day={day} play={usePlaying(day.price.length, at, setAt)} />;
}

function Today() {
  const { data: live, isError, refetch } = useLive();
  if (!live) {
    return (
      <Waiting
        failed={isError && "Elexon’s not picking up. The days that have been are all still here."}
        onAgain={() => void refetch()}
      >
        Fetching today so far…
      </Waiting>
    );
  }
  return (
    <>
      <div>
        <h2 className="display text-3xl">{dayName(live.date)}</h2>
        <p className="mt-1">
          As of {timeOf(live.at)}, power’s averaged {pounds(average(live))} a MWh today.
          {isError && " That’s the last we heard."}
        </p>
      </div>
      <Played day={live} />
      <DayTable day={live} />
    </>
  );
}

function OneDay({ days, at }: { days: Day[]; at: number }) {
  const day = days[at];
  return (
    <>
      <div>
        <h2 className="display text-3xl">{dayName(day.date)}</h2>
        <p className="mt-1 font-semibold">
          {headline(day, averageOver(days.slice(Math.max(0, at - 29), at + 1)))}
        </p>
        <p className="mt-1">
          {standfirst(day)}{" "}
          <Link
            href="/map"
            onClick={() => look({ span: "day", date: day.date })}
            className="font-semibold underline underline-offset-2"
          >
            See it on the map
          </Link>
        </p>
      </div>
      <Played key={day.date} day={day} />
      <EarnedChart days={days} at={at} />
      <Balancing lines={gridSays(day)} />
      <DayTable day={day} />
    </>
  );
}

const Balancing = ({ lines }: { lines: string[] }) => (
  <section aria-label="What balancing cost" className="flex flex-col gap-1.5">
    <h2 className="display text-2xl">What balancing cost</h2>
    {lines.map((l) => (
      <p key={l}>
        <Rich>{l}</Rich>
      </p>
    ))}
  </section>
);

const COUNTED = [
  "**Wind** is the farms that are metered nationally. Smaller ones feed the local network, and generate getting on for a quarter as much again.",
  "**Solar** is an estimate, as nobody meters every roof. It does count the roofs.",
  "**From abroad** is what came in down the cables, less what went out.",
  "**Batteries** are the big ones, which are on the map too. Smaller ones are in with the rest.",
  "**The rest** is mostly wood pellets, with some hydro.",
];

/** What generated the power, what was stored, and what it all cost. */
export function ChartsPage() {
  return (
    <main className={MAIN}>
      <PageHead
        title="Charts"
        help="Where Britain’s power came from, what the batteries did and what it cost: today so far, any day, or the whole year."
      />
      <WithDays>{(days) => <Charts days={days} />}</WithDays>
    </main>
  );
}

function Charts({ days }: { days: Day[] }) {
  const { span, at } = useLooking(days);
  return (
    <Card className="flex flex-col gap-6">
      <LookAt days={days} span={span} at={at} />
      {span === "now" ? (
        <Today />
      ) : span === "day" ? (
        <OneDay days={days} at={at} />
      ) : (
        <>
          <YearCharts days={days} onDay={(date) => look({ span: "day", date })} />
          <Year days={days} />
          <Balancing lines={yearSays(days)} />
        </>
      )}
      <div className="flex flex-col gap-2">
        <WhichPrice />
        <details className="rounded-xl bg-soft px-4 py-1 text-[15px]">
          <summary className="min-h-11 cursor-pointer py-2.5 font-semibold">
            What’s counted?
          </summary>
          <ul className="flex flex-col gap-1.5 pb-3">
            {COUNTED.map((l) => (
              <li key={l}>
                <Rich>{l}</Rich>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </Card>
  );
}
