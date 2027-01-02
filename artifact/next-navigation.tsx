import { useSyncExternalStore } from "react";

const watch = (onChange: () => void) => {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
};

/** The page in the address, as next/navigation would give it. */
export function usePathname() {
  const name = useSyncExternalStore(watch, () => window.location.hash.slice(1));
  return name && name !== "home" ? `/${name}` : "/";
}
