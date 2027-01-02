import type { ComponentProps } from "react";

/** Stands in for next/link in the single-page build, where a page is a #name. */
export default function Link({ href, ...props }: ComponentProps<"a"> & { href: string }) {
  // oxlint-disable-next-line jsx-a11y/anchor-has-content
  return <a {...props} href={`#${href.slice(1) || "home"}`} />;
}
