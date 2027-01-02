import { useSyncExternalStore } from "react";

const MINUTE = 60_000;
const watch = (onChange: () => void) => {
  const every = setInterval(onChange, 5000);
  return () => clearInterval(every);
};

/** What time it is, to the minute. Null on the server, which drew the page a while ago. */
export function useMinute() {
  const minute = useSyncExternalStore(
    watch,
    () => Math.floor(Date.now() / MINUTE),
    () => null,
  );
  return minute === null ? null : new Date(minute * MINUTE);
}
