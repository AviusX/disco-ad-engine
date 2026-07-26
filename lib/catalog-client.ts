/**
 * Client-safe mirror of lib/data/catalog.ts. That module reads from
 * `node:fs` and can only run on the server; this one imports the same JSON
 * directly so client components can join names/details onto ids without a
 * network round trip. The catalog is public data, safe to bundle.
 */
import type { Persona, Publisher } from "@/lib/domain/catalog";
import publishersData from "@/data/publishers.json";
import personasData from "@/data/shopper_personas.json";

export const publishers: Publisher[] = publishersData as Publisher[];
export const personas: Persona[] = personasData as Persona[];

const publisherById = new Map(publishers.map((publisher) => [publisher.id, publisher]));
const personaById = new Map(personas.map((persona) => [persona.id, persona]));

export function getPublisher(id: string): Publisher | undefined {
  return publisherById.get(id);
}

export function getPersona(id: string): Persona | undefined {
  return personaById.get(id);
}
