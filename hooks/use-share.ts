import { useState } from "react";

/** Hands some text to somebody else: a phone's own share sheet, or the clipboard where there isn't one. */
export function useShare() {
  const [copied, setCopied] = useState(false);
  const share = async (text: string) => {
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        setCopied(true);
      }
    } catch {
      // Closing the share sheet isn't a mistake
    }
  };
  return { copied, share };
}
