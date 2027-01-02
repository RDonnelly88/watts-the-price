import type { ComponentProps, ReactNode } from "react";

import { cn } from "@/lib/cn";

export const MAIN = "mx-auto w-full max-w-[760px] px-4 pt-6 pb-14";
export const WIDE = "mx-auto w-full max-w-[1080px] px-4 pt-6 pb-14";
// Its colours change at once, as halfway between the two you can't read what it says
export const GO =
  "display inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-sun px-5 text-lg text-ink shadow-[0_3px_0_#b98a00] transition-[filter,translate,box-shadow] hover:brightness-105 active:translate-y-[2px] active:shadow-[0_1px_0_#b98a00]";

/** The thing to press. */
export function Go({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        GO,
        "disabled:translate-y-0 disabled:bg-soft disabled:text-muted disabled:shadow-none disabled:brightness-100",
        className,
      )}
    />
  );
}

/** The other thing to press. */
export function Quiet({ className, ...props }: ComponentProps<"button">) {
  return (
    <button
      type="button"
      {...props}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-edge px-4 font-semibold hover:bg-soft disabled:opacity-50 disabled:hover:bg-transparent",
        className,
      )}
    />
  );
}

export function Card({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-2xl bg-card p-4 text-text sm:p-6", className)}>{children}</div>
  );
}

/** Stands in for something that's on its way, or that isn't coming. */
export const Waiting = ({
  failed,
  onAgain,
  children,
}: {
  /** What went wrong, if it has */
  failed: string | false;
  onAgain: () => void;
  children: ReactNode;
}) => (
  <div className="grid min-h-[50vh] place-items-center rounded-xl bg-soft px-4 py-3 text-center">
    <div>
      <p role="status">{failed || children}</p>
      {failed && (
        <Quiet className="mt-3" onClick={onAgain}>
          Try again
        </Quiet>
      )}
    </div>
  </div>
);

export function PageHead({ title, help }: { title: string; help: ReactNode }) {
  return (
    <header className="mb-5">
      <h1 className="display text-4xl text-balance sm:text-5xl">{title}</h1>
      <p className="mt-2 max-w-[60ch] text-[17px]">{help}</p>
    </header>
  );
}

/** One of a few, side by side. */
export function Pick<T extends string>({
  label,
  options,
  value,
  onChange,
  names,
}: {
  label: string;
  options: readonly T[];
  value: T | null;
  onChange: (v: T) => void;
  names?: Partial<Record<T, string>>;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={cn(
            "min-h-11 rounded-lg border px-2.5 text-[15px] font-semibold sm:px-3",
            value === o ? "border-chart bg-chart text-card" : "border-edge hover:bg-soft",
          )}
        >
          {names?.[o] ?? o}
        </button>
      ))}
    </div>
  );
}

const TONES = {
  good: "bg-good-soft text-good",
  fair: "bg-fair-soft text-fair",
  bad: "bg-bad-soft text-bad",
};
type Tone = keyof typeof TONES;

/** What came of an answer. The word at the front says it, so the colour never has to. */
export function Verdict({
  tone,
  title,
  children,
}: {
  tone: Tone;
  title: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("rounded-xl px-4 py-3", TONES[tone])}>
      <p className="display text-lg">{title}</p>
      {children && <div className="mt-1 flex flex-col gap-2 text-text">{children}</div>}
    </div>
  );
}
