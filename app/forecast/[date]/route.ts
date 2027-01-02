import { daysAfter, londonNow } from "@/lib/daily";
import { fetchForecast } from "@/lib/elexon";

/* How windy a day that's still to come should be, from Elexon. There's only a forecast for the next day or two. */

export async function GET(_: Request, { params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const { date: today } = londonNow(new Date());
  if (![0, 1, 2].some((n) => daysAfter(today, n) === date)) {
    return new Response(null, { status: 404, headers: { "Cache-Control": "public, s-maxage=60" } });
  }
  try {
    return Response.json(await fetchForecast(date), {
      headers: { "Cache-Control": "public, max-age=60, s-maxage=900, stale-while-revalidate=900" },
    });
  } catch (error) {
    console.error("Couldn’t get the forecast", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "public, s-maxage=30" } });
  }
}
