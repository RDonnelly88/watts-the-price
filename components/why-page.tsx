"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";

import { Bands } from "@/components/bands";
import { WithDays } from "@/components/days";
import { DuckCurve } from "@/components/duck";
import { DurationCurves } from "@/components/duration";
import { Scene } from "@/components/scene";
import { Card, GO, MAIN, PageHead } from "@/components/ui";
import { average, dayName, share, type Day } from "@/lib/day";
import { num, pounds } from "@/lib/units";
import { bands, ducks, windiestAndCalmest } from "@/lib/why";

/** What a day looked like, and what it cost. */
const Postcard = ({ day, name }: { day: Day; name: string }) => (
  <figure className="min-w-0 overflow-hidden rounded-xl border border-edge">
    <div className="relative aspect-[2/1] overflow-hidden">
      <Scene day={day} at={null} className="block w-full" />
    </div>
    <figcaption className="px-4 py-3">
      <p className="flex items-baseline justify-between gap-3">
        <span className="font-bold">{name}</span>
        <span className="display text-2xl tabular-nums">{pounds(average(day))}</span>
      </p>
      <p className="text-[15px] text-muted">
        {dayName(day.date)}, {num(share(day, "wind") * 100)}% wind
      </p>
    </figcaption>
  </figure>
);

function Reasons({ days }: { days: Day[] }) {
  const [windiest, calmest] = windiestAndCalmest(days);
  return (
    <div className="flex flex-col gap-4">
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="display text-2xl">The last one in sets the price</h2>
          <p>
            Every half hour, the cheapest power goes first. Wind and sun have no fuel to buy, so
            they’re at the front of the queue. Everybody gets the price of the last one that’s
            needed, and that’s often gas. The more it blows, the less gas there is at the back.
          </p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
          <Postcard day={windiest} name="The windiest day" />
          <Postcard day={calmest} name="The calmest day" />
        </div>
        <p className="text-sm text-muted">£ a MWh, averaged over the day.</p>
      </Card>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="display text-2xl">More wind or sun, cheaper power</h2>
          <p>
            Every half hour of the past year, by how much of the power was wind or sun, and what it
            cost on average. Tap a bar for more.
          </p>
        </div>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-8 sm:grid-cols-2">
          <Bands
            all={bands(days, "wind")}
            what="wind"
            title="Wind"
            note="£ a MWh. It can blow at any time of day, and any time of year."
          />
          <Bands
            all={bands(days, "solar")}
            what="solar"
            title="Sun"
            note="£ a MWh, while the sun’s up. Winter’s dearer and darker, so some of this is the time of year."
          />
        </div>
      </Card>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="display text-2xl">How often is it there?</h2>
          <p>
            Line up every half hour of the year, from the one with the most wind to the one with the
            least, and you get a <strong>duration curve</strong>. A flat one’s always there. A steep
            one comes and goes. The colour under it is what power cost at the time.
          </p>
        </div>
        <DurationCurves days={days} />
      </Card>
      <Card className="flex flex-col gap-4">
        <div className="flex flex-col gap-2">
          <h2 className="display text-2xl">The duck</h2>
          <p>
            The sun’s best around lunchtime, and it’s on its way down just as everybody gets home
            and puts the tea on. Take it off what’s being used and the line that’s left sags in the
            middle and shoots up at the end. Somebody thought it looked like a duck, and it’s been
            the <strong>duck curve</strong> ever since.
          </p>
        </div>
        <DuckCurve all={ducks(days)} />
        <p>
          That’s what batteries are for. They fill up in the belly, when it’s cheap, and empty in
          the neck, when it isn’t.
        </p>
      </Card>
      <Card className="flex flex-col gap-3">
        <div>
          <h2 className="display text-2xl">So what’ll tomorrow bring?</h2>
          <p className="mt-1">See how windy it’s forecast to be, and call the price.</p>
        </div>
        <Link href="/" className={`${GO} self-start`}>
          Make your call
          <ArrowRight className="size-5" aria-hidden />
        </Link>
      </Card>
    </div>
  );
}

/** Why wind and sun make power cheaper, from the year's own half hours. */
export function WhyPage() {
  return (
    <main className={MAIN}>
      <PageHead
        title="Why prices move"
        help="What the wind and the sun do to the price, and why it’s dearest in the evening."
      />
      <WithDays>{(days) => <Reasons days={days} />}</WithDays>
    </main>
  );
}
