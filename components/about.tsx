import Link from "next/link";

import { Card, MAIN, PageHead } from "@/components/ui";

const FRESH = [
  {
    name: "Right now",
    what: "Where the country’s power’s coming from is a few minutes old. What each station’s up to is what it said it was about to do, plus what the grid’s told it to change.",
  },
  {
    name: "Mid-morning",
    what: "Yesterday’s power, prices and balancing come in, and calls on it are scored.",
  },
  {
    name: "A week or so on",
    what: "The meters have been read, so each station shows what it really did.",
  },
  {
    name: "After a month",
    what: "The readings have been checked and corrected, and that’s the one that’s kept.",
  },
];

const PRICES = [
  {
    name: "Market price",
    what: "The market index price: the average that power changed hands for just before each half hour. It’s the one you guess, and GWA’s worked out from it. It’s not the day-ahead price, and it’s before any contract or subsidy.",
  },
  {
    name: "System price",
    what: "What anyone pays, or gets, for generating or using a different amount from what they’d said. There’s one for the whole country each half hour.",
  },
  {
    name: "Balancing prices",
    what: "What each station’s paid to turn up or down when the grid asks. Every station names its own, so there isn’t one for the country. They’re on the map.",
  },
  {
    name: "GWA",
    what: "Generation-weighted average: what a station’s power fetched on average, counting each half hour by how much it generated in it. In any one half hour everybody gets the same, so it only means something over a day or more.",
  },
];

const Terms = ({ all }: { all: { name: string; what: string }[] }) => (
  <dl className="mt-2">
    {all.map(({ name, what }) => (
      <div
        key={name}
        className="border-t border-edge py-3 first:border-0 sm:grid sm:grid-cols-[150px_1fr] sm:gap-4"
      >
        <dt className="font-bold">{name}</dt>
        <dd>{what}</dd>
      </div>
    ))}
  </dl>
);

export function About() {
  return (
    <main className={MAIN}>
      <PageHead
        title="About"
        help="What this is, where the numbers come from, and how far to trust them."
      />
      <div className="flex flex-col gap-4">
        <Card>
          <h2 className="display text-2xl">What this is</h2>
          <div className="mt-2 flex max-w-[66ch] flex-col gap-3">
            <p>
              A daily guessing game about Britain’s power. Say how much wind there’ll be tomorrow
              and what power will cost, by midnight. You get up to 50 points for each, and the real
              numbers come in the morning after it’s over.
            </p>
            <p>
              If that’s too long to wait, you can{" "}
              <Link href="/week" className="font-bold underline underline-offset-2">
                play a week that’s already been
              </Link>
              .
            </p>
            <p>
              If you’d rather run the company, try{" "}
              <a
                href="https://playturbinetycoon.vercel.app"
                target="_blank"
                rel="noopener"
                className="font-bold underline underline-offset-2"
              >
                Turbine Tycoon
              </a>
              .
            </p>
          </div>
        </Card>
        <Card>
          <h2 className="display text-2xl">Which price is which</h2>
          <Terms all={PRICES} />
        </Card>
        <Card>
          <h2 className="display text-2xl">How fresh it is</h2>
          <Terms all={FRESH} />
        </Card>
        <Card>
          <h2 className="display text-2xl">What to watch for</h2>
          <ul className="mt-2 flex list-disc flex-col gap-2 pl-5">
            <li>
              Wind is the farms that are metered nationally. Smaller ones feed the local network,
              and generate getting on for a quarter as much again.
            </li>
            <li>
              Solar’s an estimate, as nobody meters every roof. It counts them all on the charts,
              but rooftops and most small sites aren’t on the map.
            </li>
            <li>What came from abroad is what came in down the cables, less what went out.</li>
            <li>
              The batteries are the big ones. Smaller ones, and a few that aren’t on the map yet,
              are in with the rest.
            </li>
            <li>
              What a station earned is worked out from the market price, so it’s not what its owner
              was really paid.
            </li>
            <li>
              The cost of balancing is what went through the balancing mechanism. The National
              Energy System Operator pays for some help in other ways, so its whole bill is bigger.
            </li>
            <li>
              A wind farm’s plan is a forecast, so until the meters are in it can be a fair bit out.
              Gas is usually spot on.
            </li>
            <li>
              Now and again a meter isn’t read, or a price is missing. Where that’s been filled in
              for a station, it says “about”.
            </li>
          </ul>
        </Card>
        <Card>
          <h2 className="display text-2xl">What’s kept</h2>
          <p className="mt-2 max-w-[66ch]">
            Your calls and your scores stay on your own device. Visits are counted, without cookies
            or names.
          </p>
        </Card>
      </div>
    </main>
  );
}
