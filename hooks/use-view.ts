import { animate, useReducedMotion } from "motion/react";
import { useRef, useState } from "react";

import { EASE } from "@/lib/motion";
import { ALL, between, type View } from "@/lib/view";

type Change = (v: View) => View;
export type Looking = {
  view: View;
  /** Straight there, for following a finger */
  put: (to: Change) => void;
  /** Smoothly, for a button */
  glide: (to: Change) => void;
};

/** Which part of the map's in view, and how to change it. */
export function useView(): Looking {
  const [view, setView] = useState(ALL);
  const still = useReducedMotion();
  const going = useRef<{ stop: () => void; to: View } | null>(null);
  const halt = () => {
    going.current?.stop();
    going.current = null;
  };
  return {
    view,
    put: (to) => {
      halt();
      setView(to);
    },
    glide: (change) => {
      // Pressed again on the way, it carries on from where it was going
      const to = change(going.current?.to ?? view);
      halt();
      if (still) {
        setView(to);
        return;
      }
      const run = animate(0, 1, {
        duration: 0.35,
        ease: EASE,
        onUpdate: (part) => setView(between(view, to, part)),
        onComplete: () => (going.current = null),
      });
      going.current = { stop: () => run.stop(), to };
    },
  };
}
