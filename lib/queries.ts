import { useQuery } from "@tanstack/react-query";

import { get } from "@/lib/api";
import type { Day, Forecast } from "@/lib/day";
import { ALONE } from "@/lib/site";
import { fileOf, type Live, type StationDay, type Stations } from "@/lib/station";

/*
 * Everything the site asks for. Components use these and never fetch for themselves, so each thing's asked
 * for once, tried again if it fails, and kept.
 */

/** Where the days are: beside the page when it's one file, and in /days on the site. */
const DATA = ALONE ? "" : "/days/";
const EVERY = 5 * 60_000;

/** Every day there is. */
export const useDays = () =>
  useQuery({ queryKey: ["days"], queryFn: () => get<Day[]>(`${DATA}days.json`) });

/** Every station, and its year. */
export const useStations = () =>
  useQuery({ queryKey: ["stations"], queryFn: () => get<Stations>(`${DATA}stations.json`) });

/** What each station did on the days around one. Nothing's asked without a date. */
export const useStationDays = (date: string | null) => {
  const file = date && fileOf(date);
  return useQuery({
    queryKey: ["station-days", file],
    queryFn: () => get<StationDay[]>(`${DATA}map/${file}.json`),
    enabled: file !== null,
  });
};

/** Today so far, which keeps itself up to date for as long as it's being looked at. */
export const useLive = () =>
  useQuery({
    queryKey: ["now"],
    queryFn: () => get<Live>("/now"),
    staleTime: EVERY,
    refetchInterval: EVERY,
    enabled: !ALONE,
  });

/** The wind that's forecast for a day that's still to come. It's looked at again every half hour. */
export const useForecast = (date: string) =>
  useQuery({
    queryKey: ["forecast", date],
    queryFn: () => get<Forecast>(`/forecast/${date}`),
    staleTime: 6 * EVERY,
    refetchInterval: 6 * EVERY,
  });
