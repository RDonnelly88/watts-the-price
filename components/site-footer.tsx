"use client";

import { Credits } from "@/components/credits";
import { useTheme } from "@/hooks/use-theme";
import { chooseTheme } from "@/lib/preferences";

export function SiteFooter() {
  const other = useTheme() === "dark" ? "light" : "dark";
  return (
    <footer className="mx-auto w-full max-w-[1080px] px-4 pb-24 text-sm sm:pb-8">
      <Credits />
      <button
        type="button"
        onClick={() => chooseTheme(other)}
        className="inline-flex min-h-11 items-center font-semibold underline underline-offset-2"
      >
        Switch to {other} mode
      </button>
    </footer>
  );
}
