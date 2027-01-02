import { usePathname } from "next/navigation";
import { useEffect, type ComponentType } from "react";
import { createRoot } from "react-dom/client";

import { About } from "@/components/about";
import { ChartsPage } from "@/components/charts-page";
import { MapPage } from "@/components/map-page";
import { Providers } from "@/components/providers";
import { SiteFooter } from "@/components/site-footer";
import { SiteHeader } from "@/components/site-header";
import { Week } from "@/components/week";
import { WhyPage } from "@/components/why-page";

/** There's no forecast to be had from in here, so there's no calling tomorrow. What there is to play is the week. */
const PAGES: Record<string, ComponentType> = {
  "/": Week,
  "/why": WhyPage,
  "/map": MapPage,
  "/charts": ChartsPage,
  "/about": About,
};

function App() {
  const path = usePathname();
  const Page = PAGES[path] ?? Week;
  // In braces: newer browsers return a promise from scrollTo, and React would call it as a clean-up
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [path]);
  return (
    <>
      <SiteHeader />
      <div className="flex-1">
        <Page />
      </div>
      <SiteFooter />
    </>
  );
}

createRoot(document.querySelector("#app")!).render(
  <Providers>
    <App />
  </Providers>,
);
