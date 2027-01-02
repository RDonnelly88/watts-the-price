/**
 * What the game's called. This is the only place that says so: pages, the header, the phone icon and the
 * one-file build all read it from here. Nothing in the code, the database or the saved games is named after it.
 */
export const NAME = "Watts the Price";

/** The address people are given. next.config.mjs sends the old one here. */
export const SITE = "https://wattstheprice.vercel.app";
export const ABOUT =
  "Guess how windy tomorrow will be and what power will cost, every day, on Britain’s real grid. With a map of what every power station’s up to right now.";

/** The one-file build can't reach anything live, so it's only got days that have been. */
export const ALONE = process.env.NEXT_PUBLIC_ONE_FILE === "yes";
