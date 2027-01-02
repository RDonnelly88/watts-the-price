/**
 * Fetches the days the gridgame schema hasn't got from Elexon, and adds them to it:
 *
 *   npm run days:fetch
 *
 * A day's own figures are in by the next morning, and so is what each station planned to generate and was told
 * to change. About a week later that's fetched again from the meters, and then once more after a month, as
 * the first readings get corrected. Each goes in beside what was there before, and the newest is the one
 * that counts. Anything that isn't out yet, or won't load, is left for the next run.
 *
 * A day that has nothing filling up in it is fetched again, as there's always a battery that is. The newest go
 * first, and only so many at a time, so it can take a few runs to get round them all.
 *
 * It logs in as gridgame_loader, with LOADER_DATABASE_URL.
 */
import postgres from "postgres";

import type { Fetched } from "@/lib/day";
import { fetchDay, fetchUnits, inStations, unitFuels, type Unit } from "@/lib/elexon";
import { soldAndFilled, type Listed } from "@/lib/station";

const FIRST = "2025-12-30";
/** Days until the meters have been read, and until they've been gone over again */
const METERED = 8;
const CORRECTED = 30;
/** When what's made of Elexon's figures last changed. A day that was fetched before then is fetched again */
const READ_SINCE = "2027-01-02T10:30:00Z";
/** As many days as are gone back over in one run, so it's never long */
const AT_ONCE = 120;

const url = process.env.LOADER_DATABASE_URL;
if (!url) {
  console.error(
    "Fetching adds to the database, so it needs LOADER_DATABASE_URL, the loader's login.",
  );
  process.exit(1);
}
// prepare: false because the pooler in transaction mode has no prepared statements
const sql = postgres(url, {
  ssl: url.includes("localhost") ? false : "require",
  max: 2,
  prepare: false,
  connect_timeout: 30,
});
const sum = (all: number[]) => all.reduce((a, b) => a + b, 0);

type Due = {
  date: string;
  day: Fetched;
  age: number;
  held: boolean;
  metered: boolean;
  corrected: boolean;
};

/** A day's rows, one to a station, leaving out any that did nothing at all. */
function together(date: string, day: Fetched, units: Record<string, Unit>, stations: Listed[]) {
  const rows = Object.entries(inStations(units, stations, day.price.length)).map(
    ([station, { mw, down, up, paid, about }]) => {
      const { sold } = soldAndFilled(mw ?? [], day.price);
      return {
        date,
        station: Number(station),
        mw: mw ?? null,
        down: down ?? null,
        up: up ?? null,
        down_paid: paid?.[0] ?? 0,
        up_paid: paid?.[1] ?? 0,
        mwh: sold.mwh,
        earned: Number(sold.worth.toFixed(2)),
        most: Math.max(0, ...(mw ?? [])),
        about: about ?? false,
      };
    },
  );
  // These make most of the country's power, so if they don't here, some of it isn't in yet
  const { wind, nuclear, gas, other } = day.made;
  if (sum(rows.map((r) => r.mwh)) < 0.6 * 500 * sum([...wind, ...nuclear, ...gas, ...other])) {
    throw new Error("Not all there yet");
  }
  return rows;
}

/** Two at once is plenty to ask of something free. One that fails doesn't stop the rest. */
async function each<T extends { date: string }>(
  what: string,
  dates: readonly T[],
  go: (due: T) => Promise<unknown>,
) {
  const queue = [...dates];
  let added = 0;
  await Promise.all(
    [0, 1].map(async () => {
      for (let due = queue.shift(); due; due = queue.shift()) {
        try {
          await go(due);
          added++;
        } catch (error) {
          console.log(`${what}, ${due.date}: ${(error as Error).message}`);
        }
      }
    }),
  );
  console.log(`${what}: ${added} of ${dates.length} added.`);
}

const today = sql`(now() at time zone 'Europe/London')::date`;

try {
  const fuels = await unitFuels();
  const due = await sql<{ date: string; age: number }[]>`
    select d::date::text as date, ${today} - d::date as age from generate_series(${FIRST}::date, ${today} - 1, interval '1 day') d
    where not exists (select from gridgame.days x where x.date = d::date) order by d`;
  await each("Days", due, async ({ date, age }) => {
    // A gap in yesterday may only be late, and a day can't be changed once it's in. By the day after, it isn't coming
    const day = await fetchDay(date, fuels, age === 1);
    await sql`insert into gridgame.days (date, day) values (${date}, ${sql.json(day)})`;
  });

  const again = await sql<{ date: string }[]>`
    select date::text from gridgame.days group by date having max(fetched_at) < ${READ_SINCE} order by date desc limit ${AT_ONCE}`;
  await each("Days again", again, async ({ date }) => {
    await sql`insert into gridgame.days (date, day) values (${date}, ${sql.json(await fetchDay(date, fuels, false))})`;
  });

  const stations = await sql<Listed[]>`select id, kind, units from gridgame.stations order by id`;
  const wanted = await sql<Due[]>`
    select * from (
      select d.date::text as date, d.day, ${today} - d.date as age, count(s.station) > 0 as held, coalesce(bool_or(not s.about), false) as metered,
        coalesce(bool_or(not s.about and (s.fetched_at at time zone 'Europe/London')::date - d.date >= ${CORRECTED}), false) as corrected,
        coalesce(bool_or(0 > any (s.mw)), false) as filling
      from (select distinct on (date) date, day from gridgame.days order by date, fetched_at desc) d
      left join gridgame.station_days s using (date) group by d.date, d.day
    ) x where not held or (age >= ${METERED} and not metered) or (age >= ${CORRECTED} and not corrected) or not filling order by date desc limit ${AT_ONCE}`;
  await each("Stations", wanted, async ({ date, day, age, held }) => {
    const save = async (metered: boolean) => {
      const made = together(
        date,
        day,
        await fetchUnits(
          date,
          stations.flatMap((s) => s.units),
          metered,
        ),
        stations,
      );
      await sql`
        insert into gridgame.station_days (date, station, mw, down, up, down_paid, up_paid, mwh, earned, most, about)
        select * from jsonb_to_recordset(${sql.json(made)}) as r (date date, station smallint, mw smallint[], down smallint[], up smallint[], down_paid integer, up_paid integer, mwh numeric, earned numeric, most smallint, about boolean)`;
    };
    try {
      await save(age >= METERED);
    } catch (error) {
      if (held || age < METERED) throw error;
      // The plans will do until the meters are in
      await save(false);
    }
  });
} catch (error) {
  // Only the message, never the error itself, which can carry the connection string
  console.error(`Couldn't fetch the days: ${(error as Error).message}`);
  process.exitCode = 1;
} finally {
  await sql.end();
}
