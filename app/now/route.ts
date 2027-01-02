import { fetchLive } from "@/lib/elexon";
import type { Listed } from "@/lib/station";
import stations from "@/public/days/units.json";

/* What every station's up to, from Elexon. It takes a few seconds to gather, so one go does for everybody for the next few minutes. */

export const maxDuration = 60;

export async function GET() {
  try {
    return Response.json(await fetchLive(stations as Listed[]), {
      headers: { "Cache-Control": "public, max-age=60, s-maxage=240, stale-while-revalidate=120" },
    });
  } catch (error) {
    console.error("Couldn’t get what’s happening now", error);
    return new Response(null, { status: 503, headers: { "Cache-Control": "public, s-maxage=30" } });
  }
}
