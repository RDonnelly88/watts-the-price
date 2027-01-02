"use client";

import { motion, stagger } from "motion/react";
import { useState } from "react";

import { colour } from "@/components/charts";
import { cn } from "@/lib/cn";
import { EASE } from "@/lib/motion";
import { num, pounds } from "@/lib/units";
import { WIDE, type Band } from "@/lib/why";

/** Up from the bottom, one after another. */
const GROW = { down: { scaleY: 0 }, up: { scaleY: 1 } };

/** What power averaged, by how much of it was wind or sun. */
export function Bands({
  all,
  what,
  title,
  note,
}: {
  all: Band[];
  what: "wind" | "solar";
  title: string;
  note: string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const on = all.find((b) => b.from === picked);
  const most = Math.max(...all.map((b) => b.price));
  const halves = all.reduce((n, b) => n + b.halves, 0);
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption>
        <h3 className="display text-xl">{title}</h3>
        <p aria-live="polite" className="min-h-[4.75rem] text-[15px] text-muted">
          {on
            ? `${num((100 * on.halves) / halves)}% of the time. Half of those were between ${pounds(on.low)} and ${pounds(on.high)}${on.under ? `, and ${num(on.under)} half hours were under nothing` : ""}.`
            : note}
        </p>
      </figcaption>
      <motion.div
        role="group"
        aria-label={title}
        initial="down"
        whileInView="up"
        viewport={{ once: true, amount: 0.3 }}
        transition={{ delayChildren: stagger(0.05) }}
        className="flex h-56 items-stretch gap-1"
      >
        {all.map((b, i) => (
          <div key={b.from} className="flex min-w-0 flex-1 flex-col">
            <button
              type="button"
              aria-pressed={b.from === picked}
              aria-label={`${b.from} to ${b.from + WIDE}%: ${pounds(b.price)} a MWh`}
              onClick={() => setPicked(b.from === picked ? null : b.from)}
              className="group flex min-h-0 flex-1 flex-col justify-end rounded-md"
            >
              <span className="text-[15px] font-bold tabular-nums">{pounds(b.price)}</span>
              <motion.span
                variants={GROW}
                transition={{ duration: 0.5, ease: EASE }}
                className={cn(
                  "block origin-bottom rounded-t group-hover:brightness-110",
                  on && b !== on && "opacity-45",
                )}
                style={{
                  background: colour(what),
                  height: `${(Math.max(0, b.price) / most) * 86}%`,
                }}
              />
            </button>
            {/* Each bar's between the two it stands on */}
            <span
              aria-hidden
              className="relative h-6 border-t border-text text-[13px] text-muted tabular-nums"
            >
              <span className="absolute top-1 -left-0.5 -translate-x-1/2">{b.from}%</span>
              {i === all.length - 1 && (
                <span className="absolute top-1 right-0 translate-x-1/2">{b.from + WIDE}%</span>
              )}
            </span>
          </div>
        ))}
      </motion.div>
      <p className="text-center text-[13px] text-muted">
        How much of the power was {what === "wind" ? "wind" : "solar"}
      </p>
    </figure>
  );
}
