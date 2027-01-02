/** Under or over the average price, in five steps */
export const STEPS = [
  { to: 80, ink: "var(--map-low)", name: "Under 80%" },
  { to: 95, ink: "var(--map-lowish)", name: "80 to 95%" },
  { to: 105, ink: "var(--map-even)", name: "About average" },
  { to: 120, ink: "var(--map-highish)", name: "105 to 120%" },
  { to: Number.POSITIVE_INFINITY, ink: "var(--map-high)", name: "Over 120%" },
];
/** Which one a price is in, as a percentage of the average. */
export const stepOf = (part: number) => STEPS.find((s) => part < s.to)!;
