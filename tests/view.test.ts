import { describe, expect, it } from "vitest";

import { MAP } from "@/lib/coast";
import { ALL, CLOSEST, SHAPE, between, closer, middle, moved, showing, zoomOf } from "@/lib/view";

/** How far across and down the screen a spot is, from 0 to 1 */
const onScreen = (v: typeof ALL, s: { x: number; y: number }) => [
  (s.x - v.x) / v.w,
  (s.y - v.y) / (v.w * SHAPE),
];

describe("zooming the map", () => {
  it("keeps whatever’s under a finger there", () => {
    const spot = { x: 300, y: 500 };
    const near = closer(ALL, 3, spot);
    expect(zoomOf(near)).toBeCloseTo(3);
    for (const [i, part] of onScreen(near, spot).entries()) {
      expect(part).toBeCloseTo(onScreen(ALL, spot)[i]);
    }
  });

  it("stops at all of it, and at as close as it goes", () => {
    expect(closer(ALL, 0.5)).toEqual(ALL);
    expect(closer(closer(ALL, 4), 0.01)).toEqual(ALL);
    expect(zoomOf(closer(ALL, 1000))).toBe(CLOSEST);
  });

  it("never goes off the edge", () => {
    const near = closer(ALL, 4);
    expect(moved(near, -9999, -9999)).toMatchObject({ x: 0, y: 0 });
    const far = moved(near, 9999, 9999);
    expect(far.x + far.w).toBeCloseTo(MAP.width);
    expect(far.y + far.w * SHAPE).toBeCloseTo(MAP.height);
    expect(moved(ALL, 50, 50)).toEqual(ALL);
  });

  it("only moves over to a station that’s out of sight", () => {
    const near = closer(ALL, 4);
    expect(showing(near, middle(near))).toBe(near);
    const spot = { x: 200, y: 200 };
    expect(middle(showing(near, spot))).toEqual(spot);
    expect(zoomOf(showing(near, spot))).toBe(zoomOf(near));
  });

  it("gets from one view to another, by way of the ones in between", () => {
    const near = closer(ALL, 4, { x: 100, y: 900 });
    expect(between(ALL, near, 0)).toEqual(ALL);
    expect(between(ALL, near, 1).w).toBeCloseTo(near.w);
    expect(between(ALL, near, 1).y).toBeCloseTo(near.y);
    expect(zoomOf(between(ALL, near, 0.5))).toBeCloseTo(2);
  });
});
