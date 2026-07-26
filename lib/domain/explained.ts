/**
 * Provenance wrapper. Every value that reaches the screen is carried in one of
 * these, so the UI can always answer "where did this number come from?".
 *
 * The `Stat` component accepts only `Explained<number>`, which means an
 * unexplained figure fails to typecheck rather than merely failing review.
 */

export type Source =
  /** Read verbatim from publishers.json / shopper_personas.json. */
  | "catalog"
  /** Derived arithmetically by lib/campaign. Always carries a formula. */
  | "computed"
  /** A judgment call made by the LLM. */
  | "model"
  /** A default the user can override. Always exposed as an editable knob. */
  | "assumption";

export type Explained<T> = {
  value: T;
  source: Source;
  /** Plain English, always present. Written for an advertiser, not an engineer. */
  rationale: string;
  /** Symbolic form, e.g. "budget / CPM * 1000". Expected on `computed` values. */
  formula?: string;
  /** The actual substituted values, so the popover can show real arithmetic. */
  inputs?: Record<string, string | number>;
};

export function explained<T>(
  value: T,
  source: Source,
  rationale: string,
  detail?: { formula?: string; inputs?: Record<string, string | number> },
): Explained<T> {
  return { value, source, rationale, ...detail };
}

export const fromCatalog = <T>(value: T, rationale: string): Explained<T> =>
  explained(value, "catalog", rationale);

export const fromModel = <T>(value: T, rationale: string): Explained<T> =>
  explained(value, "model", rationale);

export const assumed = <T>(value: T, rationale: string): Explained<T> =>
  explained(value, "assumption", rationale);

export const computed = (
  value: number,
  rationale: string,
  formula: string,
  inputs: Record<string, string | number>,
): Explained<number> => explained(value, "computed", rationale, { formula, inputs });

/** Human-readable legend, rendered in the UI so the colour coding is learnable. */
export const SOURCE_LABEL: Record<Source, string> = {
  catalog: "From the publisher catalog",
  computed: "Calculated by the planner",
  model: "Judgment call by the model",
  assumption: "Assumption you can change",
};
