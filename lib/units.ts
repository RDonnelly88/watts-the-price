const grouped = (n: number, dp: number) =>
  n.toLocaleString("en-GB", { minimumFractionDigits: dp, maximumFractionDigits: dp });
/** The sign to show, once rounded: never a minus in front of nothing. */
const signOf = (n: number, plus: boolean, dp = 2) => {
  const shown = Number(n.toFixed(dp));
  return shown < 0 ? "−" : plus && shown > 0 ? "+" : "";
};

export const num = (n: number, dp = 0) => signOf(n, false, dp) + grouped(Math.abs(n), dp);
export const pounds = (n: number) => `${n < -0.5 ? "−" : ""}£${num(Math.abs(n))}`;
/** £, in millions or thousands: for P&L and exposures. */
export function money(n: number, plus = false) {
  const a = Math.abs(n);
  const s = signOf(n, plus);
  if (a >= 999_500) {
    return `${s}£${grouped(a / 1e6, a >= 99.95e6 ? 0 : a >= 9.995e6 ? 1 : 2).replace(/(\.\d)0$/, "$1")}m`;
  }
  if (a >= 1000) return `${s}£${grouped(a / 1000, 0)}k`;
  return `${s}£${grouped(a, 0)}`;
}
