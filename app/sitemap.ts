import type { MetadataRoute } from "next";

import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", "/why", "/map", "/charts", "/week", "/about"].map((r) => ({
    url: `${SITE}${r === "/" ? "" : r}`,
  }));
}
