/**
 * Writes the days to public/days, which is never committed. The repo keeps only
 * data/days.lock: a moment, and the hash of the last year's data as it was by then. Rows in the
 * gridgame schema are only ever added, so that names the data exactly.
 *
 *   npm run days                 the data the lock names; runs before every build
 *   npm run days -- --refresh    lock to the data as it is now
 *   DAYS=made-up npm run days    a year that never happened, for checks that aren't allowed the login
 *
 * Builds read what's locked, so loading new days changes nothing until a refresh moves the lock.
 *
 * DATABASE_URL is the site's read-only login, gridgame_reader. Without it the files already
 * here are checked against the lock instead.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

import postgres from "postgres";

import { spot } from "@/lib/coast";
import { withStores, type Day, type Fetched } from "@/lib/day";
import {
  fileOf,
  soldAndFilled,
  storesIn,
  type Listed,
  type Shift,
  type Station,
  type StationDay,
} from "@/lib/station";

import { madeUp } from "./made-up";

const folder = new URL("../public/days/", import.meta.url);
const lockFile = new URL("../data/days.lock", import.meta.url);
const refresh = process.argv.includes("--refresh");
const [lockedAt, lockedHash] = existsSync(lockFile)
  ? readFileSync(lockFile, "utf8").trim().split("\n")
  : [];

type Files = Map<string, string>;
type Row = {
  date: string;
  station: number;
  mw: number[] | null;
  down: number[] | null;
  up: number[] | null;
  down_paid: number;
  up_paid: number;
  mwh: number;
  earned: number;
  most: number;
  about: boolean;
};
type Placed = Listed & Pick<Station, "name" | "lon" | "lat" | "near">;

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

const sum = (all: number[] | null) => (all ?? []).reduce((a, b) => a + b, 0);
const tenth = (n: number) => Math.round(n * 10) / 10;
const lines = (all: unknown[]) => `[\n${all.map((x) => JSON.stringify(x)).join(",\n")}\n]`;

/** Each station's year, and where it goes on the map: pushed apart from any it'd sit right on top of. */
function totalled(listed: Placed[], rows: Row[], days: Day[]): Station[] {
  const mine = Map.groupBy(rows, (r) => r.station);
  const prices = new Map(days.map((d) => [d.date, d.price]));
  const stations = listed.flatMap((s): Station[] => {
    const all = mine.get(s.id) ?? [];
    const of = (n: (r: Row) => number) => sum(all.map(n));
    const [mwh, most] = [of((r) => r.mwh), Math.max(0, ...all.map((r) => r.most))];
    if (!most) return [];
    const fills = all.map((r) => soldAndFilled(r.mw ?? [], prices.get(r.date) ?? []).filled);
    const filled = sum(fills.map((f) => f.mwh));
    return [
      {
        id: s.id,
        name: s.name,
        kind: s.kind,
        lon: s.lon,
        lat: s.lat,
        near: s.near,
        ...spot(s.lon, s.lat),
        most,
        gwh: tenth(mwh / 1000),
        gwa: mwh ? tenth(of((r) => r.earned) / mwh) : null,
        filled: tenth(filled / 1000),
        filledAt: filled ? tenth(sum(fills.map((f) => f.worth)) / filled) : null,
        down: tenth(of((r) => sum(r.down)) / 1000),
        downPaid: of((r) => r.down_paid),
        up: tenth(of((r) => sum(r.up)) / 1000),
        upPaid: of((r) => r.up_paid),
      },
    ];
  });
  stations.sort((a, b) => b.most - a.most || a.id - b.id);
  for (let go = 0; go < 60; go++) {
    for (const [i, a] of stations.entries()) {
      for (const b of stations.slice(i + 1)) {
        const [dx, dy] = [b.x - a.x || 0.01 * (b.id - a.id), b.y - a.y || 0.01];
        const far = Math.hypot(dx, dy);
        if (far < 6) {
          const by = (6 - far) / 2 / far;
          a.x -= dx * by * 0.5;
          a.y -= dy * by * 0.5;
          b.x += dx * by * 1.5;
          b.y += dy * by * 1.5;
        }
      }
    }
  }
  for (const s of stations) [s.x, s.y] = [tenth(s.x), tenth(s.y)];
  return stations;
}

/** The days and the stations, as the game reads them. */
function filesOf(fetched: Fetched[], rows: Row[], listed: Placed[]): Files {
  const byDate = [...Map.groupBy(rows, (r) => r.date)].map(([date, all]): StationDay => {
    const shift = (r: Row): Shift => ({
      ...(r.mw && { mw: r.mw }),
      ...(r.down && { down: r.down }),
      ...(r.up && { up: r.up }),
      ...((r.down_paid || r.up_paid) && { paid: [r.down_paid, r.up_paid] }),
      ...(r.about && { about: true }),
    });
    // Before the meters are read, it's all from the plans
    const planned = all.every((r) => r.about);
    return {
      date,
      ...(planned && { planned }),
      all: Object.fromEntries(all.map((r) => [r.station, shift(r)])),
    };
  });
  const shiftsOn = new Map(byDate.map((d) => [d.date, d.all]));
  const days = fetched.map((day): Day => ({
    ...day,
    ...withStores(day.made, storesIn(shiftsOn.get(day.date) ?? {}, listed, day.price.length)),
  }));

  const files: Files = new Map([
    ["days.json", lines(days)],
    ["stations.json", `{"to":"${rows.at(-1)?.date}","all":${lines(totalled(listed, rows, days))}}`],
    // Only the live view's route reads this one
    ["units.json", lines(listed.map(({ id, kind, units }) => ({ id, kind, units })))],
  ]);
  for (const [week, all] of Map.groupBy(byDate, (d) => fileOf(d.date))) {
    files.set(`map/${week}.json`, lines(all));
  }
  return files;
}

/** The last year of what had been fetched by then, as the game reads it. Without a moment, it's now. */
async function read(databaseUrl: string, by?: string): Promise<{ at: string; files: Files }> {
  // prepare: false because the pooler in transaction mode has no prepared statements
  const sql = postgres(databaseUrl, {
    ssl: databaseUrl.includes("localhost") ? false : "require",
    max: 1,
    prepare: false,
    connect_timeout: 30,
  });
  try {
    const [{ at }] = await sql<
      { at: string }[]
    >`select to_char(coalesce(${by ?? null}::timestamptz, now()) at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') as at`;
    const fetched = await sql<{ day: Fetched }[]>`
      select distinct on (date) day from gridgame.days where fetched_at <= ${at}::timestamptz
      and date >= (select max(date) from gridgame.days where fetched_at <= ${at}::timestamptz) - 365 order by date, fetched_at desc`;
    if (!fetched.length) fail("There aren't any days in the database.");
    const rows = await sql<Row[]>`
      select date::text, station, mw, down, up, down_paid, up_paid, mwh::float, earned::float, most, about from gridgame.station_days s
      where date >= ${fetched[0].day.date} and fetched_at = (select max(fetched_at) from gridgame.station_days x where x.date = s.date and x.fetched_at <= ${at}::timestamptz) order by date, station`;
    const listed = await sql<
      Placed[]
    >`select id, name, kind, lon::float, lat::float, near, units from gridgame.stations order by id`;

    return {
      at,
      files: filesOf(
        fetched.map((d) => d.day),
        rows,
        listed,
      ),
    };
  } finally {
    await sql.end();
  }
}

function hash(files: Files) {
  const all = createHash("sha256");
  for (const [name, text] of [...files].toSorted(([a], [b]) => (a < b ? -1 : 1))) {
    all.update(`${name}\n${text}\n`);
  }
  return all.digest("hex");
}

function save(files: Files) {
  rmSync(folder, { recursive: true, force: true });
  mkdirSync(new URL("map/", folder), { recursive: true });
  for (const [name, text] of files) writeFileSync(new URL(name, folder), text);
}

const here = (): Files =>
  new Map(
    (readdirSync(folder, { recursive: true }) as string[])
      .filter((f) => f.endsWith(".json"))
      .map((f) => [f, readFileSync(new URL(f, folder), "utf8")]),
  );

const url = process.env.DATABASE_URL;
// Only the message, never the error itself, which can carry the connection string
const reason = (e: Error) => fail(`Couldn't fetch the days: ${e.message}`);

if (process.env.DAYS === "made-up") {
  // Vercel's builds are the ones people see
  if (process.env.VERCEL) fail("The site only goes up with real days.");
  const { days, rows, listed } = madeUp();
  save(filesOf(days, rows, listed));
  console.log("Days made up. None of them happened.");
} else if (refresh) {
  if (!url) {
    fail("A refresh reads the database, so it needs DATABASE_URL, the site's read-only login.");
  }
  const { at, files } = await read(url).catch(reason);
  const now = hash(files);
  save(files);
  if (now === lockedHash) console.log("Nothing's new since the lock.");
  else {
    mkdirSync(new URL(".", lockFile), { recursive: true });
    writeFileSync(lockFile, `${at}\n${now}\n`);
    console.log(`Locked to the days as they are now, ${now}.`);
  }
} else if (!lockedHash) {
  fail("There's no data/days.lock. Run npm run days -- --refresh to make one.");
} else if (url) {
  const { files } = await read(url, lockedAt).catch(reason);
  if (hash(files) !== lockedHash) {
    fail(
      "The database doesn't give the data the lock names. If a station's been added or moved, run npm run days -- --refresh.",
    );
  }
  save(files);
  console.log("Days fetched, as the lock names them.");
} else if (!existsSync(new URL("days.json", folder))) {
  fail("The days aren't here. Set DATABASE_URL, the site's read-only login, and run npm run days.");
} else if (hash(here()) === lockedHash) {
  console.log("The days match the lock.");
} else {
  fail(
    "The files in public/days aren't the data the lock names. Set DATABASE_URL and run npm run days to fetch it.",
  );
}
