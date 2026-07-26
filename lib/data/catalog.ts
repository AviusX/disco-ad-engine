import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Persona, Publisher } from "@/lib/domain/catalog";

/**
 * The only module that knows the catalog lives in JSON files. Everything else
 * depends on this interface, so moving the catalog into a real database later
 * touches exactly one file.
 */
export interface CatalogRepository {
  publishers(): Publisher[];
  personas(): Persona[];
  publisher(id: string): Publisher | undefined;
  persona(id: string): Persona | undefined;
  /** Compact "id | name | category" listing given to the model for coverage. */
  roster(): string;
  medianPublisherAov(): number;
}

function read<T>(file: string): T {
  return JSON.parse(readFileSync(join(process.cwd(), "data", file), "utf-8")) as T;
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function create(): CatalogRepository {
  const publishers = read<Publisher[]>("publishers.json");
  const personas = read<Persona[]>("shopper_personas.json");
  const publisherById = new Map(publishers.map((p) => [p.id, p]));
  const personaById = new Map(personas.map((p) => [p.id, p]));
  const medianAov = median(publishers.map((p) => p.avg_order_value_usd));

  return {
    publishers: () => publishers,
    personas: () => personas,
    publisher: (id) => publisherById.get(id),
    persona: (id) => personaById.get(id),
    medianPublisherAov: () => medianAov,
    roster: () =>
      publishers
        .map(
          (p) =>
            `${p.id} | ${p.name} | ${p.category} | AOV $${p.avg_order_value_usd} | ${p.audience.income_tier} income | ${(p.monthly_impressions / 1e6).toFixed(1)}M impressions/mo`,
        )
        .join("\n"),
  };
}

let instance: CatalogRepository | null = null;

/** Lazily read once per process; the catalog is static for the lifetime of a run. */
export function getCatalog(): CatalogRepository {
  instance ??= create();
  return instance;
}
