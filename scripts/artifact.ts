import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import tailwind from "@tailwindcss/postcss";
import { build } from "esbuild";
import postcss from "postcss";

import { NAME } from "@/lib/site";

/*
 * The game as one HTML file with its days beside it, for putting up as a Claude artifact. It's made of the
 * same components as the site, with next/link and next/navigation swapped for ones that use the #name in the
 * address. It can't reach Elexon, so it leaves out what's happening right now and calling tomorrow.
 */
const at = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));
const ABOUT =
  "A guessing game played on real days from Britain’s electricity grid. A cartoon turbine, sun, nuclear plant, gas plant, battery and interconnector show where the power’s coming from, over charts of the power mix, half-hourly prices, and batteries and pumped hydro filling and emptying. The player guesses the next day’s wind and average price for a week, for points. A map shows every big power station, what it generated and earned, and which were told to turn down. Also: capture price chart, power station map, wind forecast game, power price prediction.";

const { outputFiles } = await build({
  entryPoints: [at("artifact/main.tsx")],
  bundle: true,
  write: false,
  format: "iife",
  target: "es2022",
  jsx: "automatic",
  minify: true,
  define: {
    "process.env.NODE_ENV": '"production"',
    "process.env.NEXT_PUBLIC_ONE_FILE": '"yes"',
    "process.env.VERCEL_PROJECT_PRODUCTION_URL": '""',
  },
  alias: {
    "next/link": at("artifact/next-link.tsx"),
    "next/navigation": at("artifact/next-navigation.tsx"),
    "@": at("."),
  },
});
const css = await postcss([tailwind({ optimize: true })]).process(
  await readFile(at("app/globals.css")),
  { from: at("app/globals.css") },
);
// A closing tag inside the script would end it early
const js = outputFiles[0].text.replaceAll("</script", "<\\/script");
const html = `<!DOCTYPE html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<title>${NAME}</title>
<meta name="claude:search" content="${ABOUT}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;600;700&family=Jost:wght@700&display=swap">
<style>:root{--font-display-face:"Jost";--font-sans-face:"IBM Plex Sans"}${css.css}</style>
</head>
<body class="font-sans antialiased">
<div id="app" class="flex min-h-dvh flex-col"><p style="padding:24px">${NAME} is loading…</p></div>
<script>${js}</script>
</body>
</html>
`;
await rm(at("dist"), { recursive: true, force: true });
await mkdir(at("dist"), { recursive: true });
await writeFile(at("dist/index.html"), html);
await cp(at("public/days"), at("dist"), { recursive: true });
// Only the site's live view reads this one
await rm(at("dist/units.json"));
console.log(`dist/index.html, ${Math.round(html.length / 1024)} KB`);
