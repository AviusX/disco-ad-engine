/**
 * Formatting used inside explanation strings. It lives in the domain layer
 * rather than the UI utils because the rationales are built by the planner,
 * which must stay isomorphic — no DOM, no `node:`, runs on both sides.
 */

const USD = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  maximumFractionDigits: 2,
});

export const usd = (value: number): string => USD.format(value);

export const count = (value: number): string => new Intl.NumberFormat("en-US").format(value);
