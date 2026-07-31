import type { Explained } from "./explained";

export type Objective = "awareness" | "consideration" | "conversion";

/**
 * What the model is allowed to decide. Note the absence of any dollar figure:
 * the model supplies judgment (which publishers, relative emphasis, what to
 * assume) and lib/campaign/planner.ts supplies every number.
 */
export type PlanRequest = {
  total_budget_usd: number;
  flight_days: number;
  objective: Objective;
  /** Relative emphasis, any positive scale. Normalised by the planner. */
  allocations: { publisher_id: string; weight: number; rationale: string }[];
  /** Share of clicks expected to become orders, 0-1. */
  assumed_conversion_rate: number;
  /** The advertiser's own price point, when they stated one. */
  advertiser_aov_usd: number | null;
  budget_rationale: string;
};

export type AllocationRow = {
  publisher_id: string;
  publisher_name: string;
  weight: number;
  model_rationale: string;
  budget_usd: Explained<number>;
  cpm_usd: Explained<number>;
  impressions: Explained<number>;
  share_of_voice: Explained<number>;
  clicks: Explained<number>;
  orders: Explained<number>;
  est_cpa_usd: Explained<number>;
  est_revenue_usd: Explained<number>;
  est_roas: Explained<number>;
};

export type Guardrail = {
  severity: "info" | "warn" | "danger";
  code: string;
  publisher_id: string | null;
  message: string;
};

/** An assumption the user can move, which re-runs the planner client-side. */
export type AssumptionKnob = {
  key: "total_budget_usd" | "flight_days" | "assumed_conversion_rate";
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit: "usd" | "days" | "percent";
  rationale: string;
};

export type BidStrategy = {
  type: Explained<string>;
  target_cpc_usd: Explained<number>;
  cpc_floor_usd: Explained<number>;
  cpc_ceiling_usd: Explained<number>;
  pacing: Explained<string>;
};

export type CampaignPlan = {
  /**
   * The inputs that produced this plan. Carried on the result so the client can
   * re-run the same pure planner when an assumption slider moves, without a
   * round trip and without the model.
   */
  request: PlanRequest;
  objective: Explained<Objective>;
  flight_days: Explained<number>;
  daily_budget_usd: Explained<number>;
  allocations: AllocationRow[];
  totals: {
    budget_usd: Explained<number>;
    impressions: Explained<number>;
    clicks: Explained<number>;
    orders: Explained<number>;
    revenue_usd: Explained<number>;
    blended_cpa_usd: Explained<number>;
    blended_roas: Explained<number>;
  };
  bid_strategy: BidStrategy;
  guardrails: Guardrail[];
  assumptions: AssumptionKnob[];
};

export type RecommendedPublisher = {
  publisher_id: string;
  rank: number;
  /** 0-100. Retrieval score, so its provenance is the retriever, not the model. */
  fit_score: Explained<number>;
  rationale: string;
  matched_signals: string[];
};

export type ExcludedPublisher = {
  publisher_id: string;
  reason: string;
};

export type SelectedPersona = {
  persona_id: string;
  why_plausible: string;
  confidence: Explained<number>;
};

/**
 * Discriminated union so a creative can gain a visual rendering without any
 * change to the surrounding types. The HTML arm is defined now and produced by
 * a later pass; see components/creative/CreativeRenderer.tsx.
 */
export type CreativeRender =
  | { format: "text" }
  | { format: "html"; html: string; css: string; width: number; height: number };

export type Creative = {
  id: string;
  persona_id: string;
  headline: string;
  body: string;
  cta: string;
  /** Why this copy suits this persona specifically. */
  reasoning: string;
  tone_notes: string;
  render: CreativeRender;
};

export type BriefInterpretation = {
  summary: string;
  inferred_category: string;
  inferred_price_tier: "value" | "mid" | "premium" | "luxury";
  confidence: Explained<number>;
};

export type Brand = {
  tone: string;
  palette_hint: string;
};

export type CampaignResult = {
  brief_interpretation: BriefInterpretation;
  recommended_publishers: RecommendedPublisher[];
  excluded_publishers: ExcludedPublisher[];
  personas: SelectedPersona[];
  creatives: Creative[];
  plan: CampaignPlan;
  brand: Brand;
};

/** Emitted by the clarify phase when the brief is too thin to plan against. */
export type ClarificationQuestion = {
  id: string;
  question: string;
  why_asked: string;
  options: string[];
};

export type ClarificationAnswer = {
  question_id: string;
  question: string;
  answer: string;
};

/**
 * Result of the triage phase, before any retrieval or planning begins.
 * `out_of_scope` is distinct from `clarify`: a thin brief is still an ad
 * brief and just needs more information, while an out-of-scope prompt isn't
 * one at all and should never reach the planner.
 */
export type ClarifyOutcome =
  | { status: "ready" }
  | { status: "clarify"; questions: ClarificationQuestion[] }
  | { status: "out_of_scope"; message: string };
