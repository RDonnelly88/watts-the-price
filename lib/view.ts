import { MAP } from "./coast";

/* Which part of the map's in view. It's always the same shape, so it only takes a corner and a width. */
export type View = { x: number; y: number; w: number };
type Spot = { x: number; y: number };

export const ALL: View = { x: 0, y: 0, w: MAP.width };
export const SHAPE = MAP.height / MAP.width;
/** Any nearer and the coast's all straight lines */
export const CLOSEST = 8;

const within = (n: number, low: number, high: number) => Math.min(high, Math.max(low, n));
/** Never off the edge of the map. */
const kept = ({ x, y, w }: View): View => ({
  x: within(x, 0, MAP.width - w),
  y: within(y, 0, MAP.height - w * SHAPE),
  w,
});

export const zoomOf = (v: View) => MAP.width / v.w;
export const middle = (v: View): Spot => ({ x: v.x + v.w / 2, y: v.y + (v.w * SHAPE) / 2 });
export const moved = (v: View, x: number, y: number) => kept({ ...v, x: v.x + x, y: v.y + y });

/** That many times closer, and whatever's at a spot stays where it is on the screen. */
export function closer(v: View, times: number, spot: Spot = middle(v)) {
  const w = within(v.w / times, MAP.width / CLOSEST, MAP.width);
  const by = w / v.w;
  return kept({ x: spot.x - (spot.x - v.x) * by, y: spot.y - (spot.y - v.y) * by, w });
}

/** Moved over to a spot, if it's out of sight or right at the edge. */
export function showing(v: View, spot: Spot) {
  const edge = v.w * 0.08;
  const tall = v.w * SHAPE;
  const seen =
    spot.x > v.x + edge &&
    spot.x < v.x + v.w - edge &&
    spot.y > v.y + edge &&
    spot.y < v.y + tall - edge;
  return seen ? v : kept({ x: spot.x - v.w / 2, y: spot.y - tall / 2, w: v.w });
}

/** Part of the way from one to the other, closing in as steadily at the end as at the start. */
export function between(from: View, to: View, part: number): View {
  const w = from.w * (to.w / from.w) ** part;
  const along = from.w === to.w ? part : (w - from.w) / (to.w - from.w);
  return { x: from.x + (to.x - from.x) * along, y: from.y + (to.y - from.y) * along, w };
}
