"use client";

import type { ReactNode } from "react";

import { Card, Waiting } from "@/components/ui";
import type { Day } from "@/lib/day";
import { useDays } from "@/lib/queries";

/** Waits for the days, and says so if they don't come. */
export function WithDays({ children }: { children: (days: Day[]) => ReactNode }) {
  const { data: days, isError, refetch } = useDays();
  if (days) return children(days);
  return (
    <Card>
      <Waiting failed={isError && "The days wouldn’t load."} onAgain={() => void refetch()}>
        Fetching a year of weather…
      </Waiting>
    </Card>
  );
}
