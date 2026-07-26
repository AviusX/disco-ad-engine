/**
 * Turns catalog records into embeddable chunks. Each record becomes N
 * hand-written "views" — natural-language slices of the record aimed at a
 * different kind of query — rather than a generic recursive text split,
 * which would fragment a structured record mid-object.
 */

import type { Chunk } from "@/lib/rag/types";
import type { Persona, Publisher } from "@/lib/domain/catalog";

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "are",
  "but",
  "not",
  "you",
  "all",
  "can",
  "her",
  "was",
  "one",
  "our",
  "out",
  "get",
  "has",
  "him",
  "his",
  "how",
  "new",
  "now",
  "see",
  "two",
  "way",
  "who",
  "did",
  "its",
  "let",
  "say",
  "she",
  "too",
  "use",
  "with",
  "that",
  "this",
  "from",
  "they",
  "have",
  "more",
  "will",
  "your",
  "which",
  "their",
  "would",
  "there",
  "been",
  "were",
  "also",
  "into",
]);

function humanize(token: string): string {
  return token.replace(/_/g, " ");
}

function joinNatural(items: string[]): string {
  if (items.length === 0) return "";
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")}, and ${items[items.length - 1]}`;
}

function formatImpressions(monthlyImpressions: number): string {
  return `${(monthlyImpressions / 1e6).toFixed(1)}M`;
}

function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

/** Splits on everything except letters, digits, and underscores, so a catalog
 * token like "pet_food" survives tokenization as a single unit. */
export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9_]+/)
    .filter((token) => token.length > 0);
}

/**
 * Lowercases, tokenizes, and filters to meaningful lexical terms. Underscored
 * catalog tokens are kept both whole and split into parts (`pet_food` ->
 * `pet_food`, `pet`, `food`) because an advertiser writes "pet food" in prose
 * while the catalog encodes it as a single snake_case field value — without
 * the split, the two vocabularies would never overlap.
 */
export function extractKeywords(text: string): string[] {
  const candidates = new Set<string>();
  for (const token of tokenize(text)) {
    candidates.add(token);
    if (token.includes("_")) {
      for (const part of token.split("_")) candidates.add(part);
    }
  }

  const keywords = new Set<string>();
  for (const token of candidates) {
    if (token.length < 3) continue;
    if (STOPWORDS.has(token)) continue;
    keywords.add(token);
  }
  return [...keywords];
}

export function publisherChunks(p: Publisher): Chunk[] {
  const identityText = `${p.name} is a ${humanize(p.category)} publisher. It sells ${joinNatural(
    p.subcategories.map(humanize),
  )}. ${p.notes}`;
  const identityKeywords = extractKeywords(
    [p.name, p.category, ...p.subcategories, p.notes].join(" "),
  );

  const { female, male, other } = p.audience.gender_split;
  const genderPhrase =
    other > 0
      ? `${formatPercent(female)} female, ${formatPercent(male)} male, and ${formatPercent(other)} other`
      : `${formatPercent(female)} female and ${formatPercent(male)} male`;
  const audienceText = `${p.name}'s audience skews ${p.audience.age_skew} years old, split ${genderPhrase}. They are ${humanize(
    p.audience.income_tier,
  )}-income shoppers concentrated in ${joinNatural(p.audience.top_geos)}. Average order value is $${
    p.avg_order_value_usd
  }, across ${formatImpressions(p.monthly_impressions)} monthly impressions.`;
  const audienceKeywords = extractKeywords(
    [p.name, p.audience.age_skew, p.audience.income_tier, ...p.audience.top_geos, p.notes].join(
      " ",
    ),
  );

  return [
    {
      id: `${p.id}:identity`,
      parentId: p.id,
      parentName: p.name,
      kind: "publisher",
      view: "identity",
      text: identityText,
      keywords: identityKeywords,
    },
    {
      id: `${p.id}:audience`,
      parentId: p.id,
      parentName: p.name,
      kind: "publisher",
      view: "audience",
      text: audienceText,
      keywords: audienceKeywords,
    },
  ];
}

export function personaChunks(p: Persona): Chunk[] {
  const affinityText = `${p.name} is typically ${p.age_range} years old, gender skew ${p.gender_skew}. ${
    p.description
  } They show strong affinity for ${joinNatural(p.category_affinities.map(humanize))}.`;
  const affinityKeywords = extractKeywords(
    [p.name, p.age_range, p.gender_skew, p.description, ...p.category_affinities].join(" "),
  );

  const messagingText = `${p.name} responds to messaging around ${joinNatural(
    p.messaging_preferences,
  )}. They are turned off by ${joinNatural(p.disinterested_in.map(humanize))}. Price sensitivity is ${
    p.price_sensitivity
  }, with a typical order value around $${p.typical_aov_usd}.`;
  const messagingKeywords = extractKeywords(
    [p.name, ...p.messaging_preferences, ...p.disinterested_in, p.price_sensitivity, p.description].join(
      " ",
    ),
  );

  return [
    {
      id: `${p.id}:affinity`,
      parentId: p.id,
      parentName: p.name,
      kind: "persona",
      view: "affinity",
      text: affinityText,
      keywords: affinityKeywords,
    },
    {
      id: `${p.id}:messaging`,
      parentId: p.id,
      parentName: p.name,
      kind: "persona",
      view: "messaging",
      text: messagingText,
      keywords: messagingKeywords,
    },
  ];
}

export function buildAllChunks(publishers: Publisher[], personas: Persona[]): Chunk[] {
  return [...publishers.flatMap(publisherChunks), ...personas.flatMap(personaChunks)];
}
