/** Shapes mirroring data/publishers.json and data/shopper_personas.json. */

export type IncomeTier = "mid" | "mid-high" | "high";

export type Publisher = {
  id: string;
  name: string;
  category: string;
  subcategories: string[];
  monthly_impressions: number;
  avg_order_value_usd: number;
  audience: {
    age_skew: string;
    gender_split: { female: number; male: number; other: number };
    top_geos: string[];
    income_tier: IncomeTier;
  };
  notes: string;
};

export type PriceSensitivity = "low" | "low-medium" | "medium" | "medium-high" | "high";

export type Persona = {
  id: string;
  name: string;
  age_range: string;
  gender_skew: string;
  description: string;
  category_affinities: string[];
  price_sensitivity: PriceSensitivity;
  messaging_preferences: string[];
  disinterested_in: string[];
  typical_aov_usd: number;
};
