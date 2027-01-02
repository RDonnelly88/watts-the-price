"use client";

import { ArrowRight, Check, Share } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useState } from "react";

import { ForecastChart } from "@/components/charts";
import { WithDays } from "@/components/days";
import { Dials } from "@/components/dials";
import { Lately } from "@/components/lately";
import { Now } from "@/components/now";
import { Outcome } from "@/components/outcome";
import { Rich } from "@/components/rich";
import { Card, GO, Go, Quiet, WIDE } from "@/components/ui";
import { useMinute } from "@/hooks/use-minute";
import { useShare } from "@/hooks/use-share";
import { useStored } from "@/hooks/use-stored";
import { cn } from "@/lib/cn";
import {
  CALLS,
  daysAfter,
  howLong,
  londonNow,
  settled,
  shareDay,
  shortDay,
  streak,
  waiting,
  type Calls,
  type Done,
} from "@/lib/daily";
import { average, dayName, forecastGwh, gwh, mean, weekday, type Day } from "@/lib/day";
import { look } from "@/lib/looking";
import { POP } from "@/lib/motion";
import { useForecast, useLive } from "@/lib/queries";
import { clues } from "@/lib/story";
import { num, pounds } from "@/lib/units";
import type { Call } from "@/lib/week";

const STEPS = [
  {
    title: "See what’s coming",
    says: "How windy it’s forecast to be, and what power’s been costing.",
  },
  {
    title: "Make your call",
    says: "The day’s wind and the average price. You’ve until midnight to change it.",
  },
  {
    title: "Find out",
    says: "The real numbers come in the morning after. You get up to 100 points a day.",
  },
];

const Intro = () => (
  <div>
    <h1 className="display text-4xl text-balance sm:text-5xl">
      How windy will tomorrow be, and what will power cost?
    </h1>
    <p className="mt-3 max-w-[46ch] text-lg">
      When it blows, Britain burns less gas and power gets cheaper. Call both for tomorrow, every
      day, and see if you can beat the forecast.
    </p>
  </div>
);

/** How it works, for anybody who hasn't had a go. */
function Steps() {
  const { value: calls } = useStored(CALLS);
  if (Object.keys(calls).length) return null;
  return (
    <ol className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
      {STEPS.map((s, i) => (
        <li key={s.title} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-3">
          <span
            aria-hidden
            className="display grid size-8 place-items-center rounded-full bg-sun text-lg text-ink"
          >
            {i + 1}
          </span>
          <p className="text-[15px]">
            <strong className="block text-base">{s.title}</strong>
            {s.says}
          </p>
        </li>
      ))}
    </ol>
  );
}

/** What's been said for a day, as two big numbers. */
const Said = ({ call }: { call: Call }) => (
  <dl className="grid grid-cols-2 gap-3">
    {[
      { name: "Wind", is: num(call.wind), of: "GWh" },
      { name: "Average price", is: pounds(call.price), of: "a MWh" },
    ].map(({ name, is, of }) => (
      <div key={name} className="rounded-xl bg-soft px-4 py-3">
        <dt className="text-[15px] text-muted">{name}</dt>
        <dd>
          <span className="display text-2xl tabular-nums">{is}</span> {of}
        </dd>
      </div>
    ))}
  </dl>
);

/** Tomorrow: what's forecast, and the call on it. */
function Tomorrow({
  days,
  today,
  left,
  saved,
  onSave,
}: {
  days: Day[];
  today: string;
  left: number;
  saved: Call | undefined;
  onSave: (date: string, c: Call) => void;
}) {
  const date = daysAfter(today, 1);
  const { data: next, isError, refetch } = useForecast(date);
  const { data: live } = useLive();
  const [changing, setChanging] = useState(false);
  // Until a dial's moved, it's whatever there is to go by, which can still be on its way
  const [moved, setMoved] = useState<Call | null>(null);
  const last = days[days.length - 1];
  const soFar = live?.date === today ? live : null;
  const start = saved ?? {
    wind: Math.round(next ? forecastGwh(next) : gwh(last, "wind")),
    price: Math.round(average(soFar ?? last)),
  };
  const call = moved ?? start;
  const done = saved && !changing;
  return (
    <Card className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
        <div>
          <p className="font-semibold text-muted">
            {done ? "Your call’s in for" : "Make your call for"}
          </p>
          <h2 className="display text-3xl sm:text-4xl">{dayName(date)}</h2>
        </div>
        <p className="text-[15px]">
          Closes at midnight, in <strong>{howLong(left)}</strong>.
        </p>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:gap-10">
        <div className="flex flex-col gap-5">
          {next ? (
            <>
              <ul className="flex flex-col gap-1.5">
                {clues(days.slice(-7), next).map((l) => (
                  <li key={l}>
                    <Rich>{l}</Rich>
                  </li>
                ))}
              </ul>
              <ForecastChart
                next={next.forecast}
                was={(soFar ?? last).made.wind}
                name={soFar ? "Today so far" : weekday(last.date)}
              />
            </>
          ) : (
            <div className="grid min-h-[13rem] place-items-center rounded-xl bg-soft px-4 py-3 text-center">
              <div>
                <p role="status">
                  {isError ? "The forecast wouldn’t load." : "Getting tomorrow’s forecast…"}
                </p>
                {isError && (
                  <Quiet className="mt-3" onClick={() => void refetch()}>
                    Try again
                  </Quiet>
                )}
              </div>
            </div>
          )}
          {!done && <Lately days={days.slice(-30)} call={call} />}
        </div>
        {done ? (
          <motion.div
            key="in"
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={POP}
            className="flex flex-col gap-4"
          >
            <p role="status" className="flex gap-2 font-bold text-good">
              <Check className="mt-0.5 size-5 shrink-0" aria-hidden />
              Locked in. Come back on {weekday(daysAfter(date, 1))} morning to see how you did.
            </p>
            <Said call={saved} />
            <Lately days={days.slice(-30)} call={saved} />
            <Quiet
              className="self-start"
              onClick={() => {
                setMoved(saved);
                setChanging(true);
              }}
            >
              Change it
            </Quiet>
          </motion.div>
        ) : (
          <div className="flex flex-col gap-5">
            <Dials
              call={call}
              onCall={setMoved}
              wind={[
                ...(next ? [{ name: "Forecast", at: forecastGwh(next) }] : []),
                { name: weekday(last.date), at: gwh(last, "wind") },
              ]}
              price={[
                ...(soFar ? [{ name: "Today so far", at: average(soFar) }] : []),
                { name: weekday(last.date), at: average(last) },
              ]}
            />
            <Go
              className="w-full"
              disabled={!next && !isError}
              onClick={() => {
                onSave(date, call);
                setChanging(false);
                setMoved(null);
              }}
            >
              Lock it in
            </Go>
          </div>
        )}
      </div>
    </Card>
  );
}

/** Calls that are made and can't be changed, on days that aren't in yet. */
function Waiting({ dates, calls, today }: { dates: string[]; calls: Calls; today: string }) {
  const { data: live } = useLive();
  return dates.map((date) => {
    const on = date === today && live?.date === date ? live : null;
    return (
      <Card key={date} className="flex flex-col gap-3">
        <div>
          <p className="font-semibold text-muted">
            {date === today ? "Today’s call" : "Your call"}
          </p>
          <h2 className="display text-2xl">{dayName(date)}</h2>
        </div>
        <Said call={calls[date]} />
        <p className="text-[15px]">
          {on
            ? `So far there’s been ${num(gwh(on, "wind"))} GWh of wind, and power’s averaged ${pounds(average(on))}. You’ll get your score tomorrow morning.`
            : date === today
              ? "You’ll get your score tomorrow morning."
              : "The numbers come in mid-morning, and then you’ll get your score."}
        </p>
      </Card>
    );
  });
}

function ShareDay({ last }: { last: Done }) {
  const { copied, share } = useShare();
  return (
    <Quiet onClick={() => void share(shareDay(last, window.location.origin))}>
      {copied ? <Check className="size-5" aria-hidden /> : <Share className="size-5" aria-hidden />}
      {copied ? "Copied" : "Share it"}
    </Quiet>
  );
}

/** The last call that's been settled, next to how the easy way would've done. */
function Latest({ last }: { last: Done }) {
  const { mine, easy, call, before, day } = last;
  const by = mine.total - easy.total;
  return (
    <Card className="flex flex-col gap-3">
      <div>
        <p className="font-semibold text-muted">How you did</p>
        <h2 className="display text-2xl">{dayName(last.date)}</h2>
      </div>
      <Outcome r={mine} call={call} before={before} day={day} fresh={false} />
      <p>
        Going with the forecast and {weekday(before.date)}’s price would’ve got{" "}
        <strong>{easy.total}</strong>
        {by > 0 ? `, so you beat it by ${by}.` : by < 0 ? `, which is ${-by} more.` : ", the same."}
      </p>
      <div className="flex flex-wrap gap-2">
        <ShareDay last={last} />
        <Link
          href="/charts"
          onClick={() => look({ span: "day", date: last.date })}
          className="inline-flex min-h-11 items-center rounded-xl border border-edge px-4 font-semibold hover:bg-soft"
        >
          See the day’s charts
        </Link>
      </div>
    </Card>
  );
}

const KEPT = 10;
/** Every call so far, and how they're going. */
function Record({ done, run }: { done: Done[]; run: number }) {
  const [all, setAll] = useState(false);
  const [mine, easy] = [mean(done.map((d) => d.mine.total)), mean(done.map((d) => d.easy.total))];
  const stats = [
    { name: done.length === 1 ? "day called" : "days called", is: num(done.length) },
    { name: run === 1 ? "day in a row" : "days in a row", is: num(run) },
    { name: "points on average", is: num(mine) },
    { name: "for going with the forecast", is: num(easy) },
  ];
  return (
    <Card className="flex flex-col gap-3">
      <h2 className="display text-2xl">Your record</h2>
      <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4">
        {stats.map((s) => (
          <div key={s.name} className="flex flex-col-reverse justify-end">
            <dt className="text-sm text-muted">{s.name}</dt>
            <dd className="display text-3xl tabular-nums">{s.is}</dd>
          </div>
        ))}
      </dl>
      <table className="w-full text-right text-[15px] tabular-nums [&_td]:py-1.5 [&_th]:py-1.5">
        <thead>
          <tr className="border-b border-edge text-sm">
            <th scope="col" className="text-left">
              Day
            </th>
            <th scope="col">Wind</th>
            <th scope="col">Price</th>
            <th scope="col">You</th>
            <th scope="col">Forecast</th>
          </tr>
        </thead>
        <tbody>
          <AnimatePresence initial={false}>
            {(all ? done : done.slice(0, KEPT)).map((d) => (
              <motion.tr
                key={d.date}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="border-b border-edge"
              >
                <th scope="row" className="text-left font-normal">
                  {shortDay(d.date)}
                </th>
                <td>{d.mine.windPoints}</td>
                <td>{d.mine.pricePoints}</td>
                <td className="font-bold">{d.mine.total}</td>
                <td className="text-muted">{d.easy.total}</td>
              </motion.tr>
            ))}
          </AnimatePresence>
        </tbody>
      </table>
      {done.length > KEPT && (
        <Quiet className="self-start" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${done.length}`}
        </Quiet>
      )}
    </Card>
  );
}

const Practise = () => (
  <Card className="flex flex-col gap-3">
    <div>
      <h2 className="display text-2xl">Can’t wait till tomorrow?</h2>
      <p className="mt-1">
        Play a week that’s already been. Seven calls in a row, scored as you go, and a link to send
        somebody to beat.
      </p>
    </div>
    <Link href="/week" className={`${GO} self-start`}>
      Play a past week
      <ArrowRight className="size-5" aria-hidden />
    </Link>
  </Card>
);

/** Side by side where there's room, and all the way across for one on its own. */
const SIDES = "flex flex-wrap gap-5 *:min-w-0 *:flex-1 *:basis-[320px]";

function Board({ days }: { days: Day[] }) {
  const now = useMinute();
  const { value: calls, set } = useStored(CALLS);
  if (!now) return null;
  const { date: today, left } = londonNow(now);
  const done = settled(days, calls);
  const dates = waiting(days, calls, today);
  return (
    <div className="flex flex-col gap-5">
      {/* How the last one went is what somebody's come back for */}
      {(done.length > 0 || dates.length > 0) && (
        <div className={SIDES}>
          {done.length > 0 && <Latest last={done[0]} />}
          {dates.length > 0 && <Waiting dates={dates} calls={calls} today={today} />}
        </div>
      )}
      <Tomorrow
        // A new day's a new call
        key={today}
        days={days}
        today={today}
        left={left}
        saved={calls[daysAfter(today, 1)]}
        onSave={(date, c) => set({ ...calls, [date]: c })}
      />
      <div className={SIDES}>
        {done.length > 0 && <Record done={done} run={streak(calls, today)} />}
        <Practise />
      </div>
    </div>
  );
}

/** One call a day, on tomorrow. */
export function Daily() {
  return (
    <main className={cn(WIDE, "flex flex-col gap-8")}>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] lg:items-center lg:gap-10">
        {/* On a phone, what's happening goes in between what this is and how it works */}
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <Intro />
          <div className="order-1 lg:order-none">
            <Steps />
          </div>
        </div>
        <Now />
      </div>
      <WithDays>{(days) => <Board days={days} />}</WithDays>
    </main>
  );
}
