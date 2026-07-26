---
name: Disco ad engine
overview: A Next.js 16 app where an advertiser describes their business, an optional clarification step sharpens the brief, a streaming agent retrieves grounded publisher/persona evidence from a committed local vector index, and deterministic TypeScript computes all campaign economics — rendered as a four-scene, motion-driven UI.
todos:
  - id: scaffold
    content: "Scaffold: add openai/motion/zod/clsx deps, copy data files into data/, configure outputFileTracingIncludes in next.config.ts, verify .env wiring, set up Tailwind v4 design tokens"
    status: completed
  - id: domain
    content: "Build the domain layer: lib/domain types for Publisher/Persona/Campaign, the Explained<T> provenance wrapper, and the catalog repository that loads the JSON files"
    status: pending
  - id: rag-ingest
    content: "Build RAG ingestion: lib/rag/chunking.ts multi-view document builder, EmbeddingProvider interface + OpenAI implementation, scripts/ingest.ts writing normalized data/vectors.json, wire `bun run ingest`"
    status: pending
  - id: rag-retrieval
    content: "Build retrieval: VectorStore interface + InMemoryVectorStore singleton, pure scoring functions, HybridRetriever composing dense + lexical scores with parent dedupe"
    status: pending
  - id: campaign-math
    content: "Build deterministic economics returning Explained<number> for every figure: rate-card CPM derivation, pure planner with largest-remainder rounding and AOV-based ROAS, guardrails module"
    status: pending
  - id: llm-tools
    content: "Build lib/llm/tools/: the Tool interface, one file per single-responsibility tool (get-clarifications, search-publishers, search-personas, build-campaign-plan), and the registry"
    status: pending
  - id: llm-agent
    content: "Build the generic agent runner: prompts/*.md loader, Responses API streaming loop driven purely by the tool registry, SSE event encoder, and the ID validator enforcing groundedness"
    status: pending
  - id: api-routes
    content: "Build API routes as thin adapters: POST /api/clarify (fast triage, max 3 questions) and POST /api/campaign (SSE streaming run)"
    status: pending
  - id: ui-foundation
    content: "Build UI foundation: LazyMotion provider, motion variants, reduced-motion gate, base primitives, and the Explained/Inspector explainability system"
    status: pending
  - id: ui-scenes
    content: "Build the four scenes: Brief input, Clarify cards, SSE-driven Thinking timeline, and Result output sections with layoutId morph transitions"
    status: pending
  - id: ui-interactive
    content: Add the reasoning inspector rail, global 'explain everything' toggle, and live assumption sliders that recompute all figures client-side via the shared pure planner
    status: pending
  - id: creative-ext
    content: "Add creative visual extensibility: CreativeRender discriminated union, sandboxed iframe CreativeRenderer, and stubbed /api/creative/visual second pass"
    status: pending
  - id: polish
    content: "Performance and polish pass: verify transform/opacity-only animations, bundle check, tabular-nums, error and empty states, end-to-end run against example advertiser prompts"
    status: pending
  - id: docs
    content: Write one-page README and finalize prompts/, then write the six study notes to ~/Documents/disco-ad-engine-notes/ (walkthrough, RAG from first principles, rejected alternatives with study material, LangChain rationale, interview Q&A bank, future work) and summarize in chat
    status: pending
isProject: false
---

# Disco Ad Engine — Implementation Plan

## The framing that ties this together

At n=20 publishers, RAG is not load-bearing — you could paste the whole catalog into the prompt. The reason to build it properly is that the retrieval layer is the one component that has to survive n=20,000, and I want the swap point to be a single file. Everything below is designed so that **judgment comes from the LLM and arithmetic comes from TypeScript**, because those are the two things that fail differently and should be debugged differently.

Three correctness mechanisms, stated up front:

- **Grounding by ID.** Retrieval tools return records with real IDs. The output schema requires every recommendation to cite one. A server-side validator drops any ID not in the catalog before it reaches the UI.
- **Arithmetic by construction.** The model never emits a dollar figure. It emits allocation *weights* and *assumptions*; the planner computes every number. This is why no code-interpreter round-trip is needed.
- **Nothing is a black box.** Every value that reaches the screen is wrapped in `Explained<T>`, which carries its source, its plain-English rationale, its formula, and the actual numbers substituted into that formula. The UI primitive that renders numbers *only accepts* `Explained<number>`, so an unexplained figure fails to typecheck. Section 7 covers how this surfaces.

## Architecture

```mermaid
flowchart TD
  Brief["Scene 1: Brief input"] --> Clarify["POST /api/clarify"]
  Clarify -->|"needs_clarification: false"| Run
  Clarify -->|"up to 3 questions"| Questions["Scene 2: Clarify cards"]
  Questions --> Run["POST /api/campaign (SSE)"]
  Run --> Thinking["Scene 3: Thinking timeline"]
  Thinking --> Result["Scene 4: Output"]

  subgraph agent [Agent loop]
    Run --> SP["search_publishers"]
    Run --> SPer["search_personas"]
    Run --> BCP["build_campaign_plan"]
  end

  SP --> Store["In-memory vector store"]
  SPer --> Store
  Store --> Vectors["data/vectors.json (committed)"]
  BCP --> Planner["Deterministic planner (pure TS)"]
```

## 1. Backend architecture

Four layers, each depending only on the one beneath it. The rule is that **`lib/domain` has zero imports**, and nothing in `lib/` imports from `app/` or `components/`.

- `lib/domain` — types and pure value objects. `Publisher`, `Persona`, `CampaignResult`, `Explained<T>`. No I/O, no OpenAI, no filesystem.
- `lib/data` — the catalog repository. The only module that knows JSON files exist.
- `lib/rag` and `lib/campaign` — capabilities. Retrieval and economics. Neither knows an LLM exists.
- `lib/llm` — orchestration. Knows about tools and prompts, but reaches capabilities only through interfaces.
- `app/api/*` — thin adapters. Parse the request, call the orchestrator, encode the stream. No business logic.

How the SOLID principles actually land here, concretely rather than as decoration:

- **Single responsibility** — one tool is one file with one job. `chunking.ts` builds documents and cannot embed; `embeddings.ts` embeds and cannot score; `scoring.ts` is pure functions over numbers and knows nothing about publishers.
- **Open/closed** — adding a capability means adding a file to `lib/llm/tools/` and one line to the registry. The agent loop never changes. The future creative-visual pass is exactly this: a new tool, zero edits to the runner.
- **Liskov** — `VectorStore` is an interface. `InMemoryVectorStore` today; a `PgVectorStore` later swaps in without the retriever, the tools, or the agent noticing.
- **Interface segregation** — `EmbeddingProvider` is a single method, `embed(texts: string[]): Promise<number[][]>`. Tools depend on that, not on the OpenAI client.
- **Dependency inversion** — the agent depends on the `Tool` abstraction and the retriever interface. Concrete implementations are injected once, at the composition root in the route handler.

The practical payoff is testability and reading speed: the planner and the scorers are pure functions you can reason about without a network, and the agent loop stays around 60 lines because all the variation lives behind the registry.

## 2. RAG: chunking strategy

The single most important design decision. These are **structured records, not prose**, so recursive character splitting is actively wrong — it fragments a record mid-object and destroys field context.

**Strategy: record-as-document, with multiple semantic views.**

Each record produces 2 chunks, each a hand-written natural-language serialization targeting a different query flavour:

- Publisher `identity` view — name, category, subcategories, notes. Matches *"premium dog food, grain-free"*.
- Publisher `audience` view — age skew, gender split, income tier, geos, AOV, impressions. Matches *"owners who care about joint health"*.
- Persona `affinity` view — description + category affinities.
- Persona `messaging` view — messaging preferences + disinterested_in + price sensitivity.

That's 60 chunks total from 30 records. Each is ~60–90 tokens, well under any limit, and semantically atomic. Retrieval dedupes by parent record, keeping the best-scoring view.

In [lib/rag/chunking.ts](lib/rag/chunking.ts):

```ts
export function publisherViews(p: Publisher): Chunk[] {
  const a = p.audience;
  return [
    { id: `${p.id}:identity`, parentId: p.id, kind: 'publisher', view: 'identity',
      text: `${p.name} is a ${label(p.category)} publisher. Sells: ${p.subcategories.join(', ')}. ${p.notes}` },
    { id: `${p.id}:audience`, parentId: p.id, kind: 'publisher', view: 'audience',
      text: `${p.name} audience: ages ${a.age_skew}, ${pct(a.gender_split.female)} female, ${a.income_tier} income, ${a.top_geos.join(' and ')}. Average order value $${p.avg_order_value_usd}. ${fmt(p.monthly_impressions)} monthly impressions.` },
  ];
}
```

**Retrieval is hybrid**, meaning it blends two independent notions of relevance:

`score = 0.7 · dense + 0.3 · lexical`

- *Dense* is embedding similarity — catches meaning, so "joint health for older dogs" can match a pet publisher that never uses those words.
- *Lexical* is exact-term overlap — catches the literal signals embeddings routinely wash out, like the subcategory token `pet_food` or a brand-shaped word in the brief.

Pure embedding similarity alone is unreliable here because every record in this catalog is a short, structurally identical blob of e-commerce marketing language; they crowd together in vector space and a vague brief like *"we help people feel better"* returns near-ties. Exact-term matching alone is worse, because it fails the moment the advertiser's vocabulary differs from the catalog's. Blending them is standard practice and each half covers the other's failure mode.

Vectors are **normalised at ingest** so runtime similarity collapses to a plain dot product — same ranking, less arithmetic, and it removes a whole class of length-related scoring bug.

*(You said these terms are unfamiliar — that's expected and fine. The final deliverable includes a from-first-principles explanation of embeddings, dense vs. lexical retrieval, normalisation, the term-weighting scheme, and the alternatives I rejected, with study material, so you can defend each choice rather than recite it.)*

Alongside retrieval, the system prompt carries a **compact roster** of all 20 publishers (id, name, category — about 20 lines). Retrieval supplies depth; the roster supplies coverage, which is what makes the *"why were these excluded"* requirement answerable honestly rather than only over the top-K.

## 3. Ingestion and storage

- `scripts/ingest.ts`, run via `bun run ingest`. One function end to end: read both JSON files, build views, embed with `text-embedding-3-small`, normalise, write `data/vectors.json`.
- **`data/vectors.json` is committed.** A fresh clone runs `bun install && bun dev` with only `OPENAI_API_KEY` set — no ingest, no DB, no Postgres, no boot-time embedding cost. Your key is already in `.env`, so this works immediately.
- `InMemoryVectorStore` is a module-level singleton that lazily reads the file once and holds `Float32Array` vectors in memory.
- Runtime query embeddings are cached in a `Map` so repeated searches within a run cost nothing.

Files land in the repo as `data/publishers.json`, `data/shopper_personas.json`, `data/example_advertisers.txt`, copied from the take-home pack.

**Deployment detail (Next 16):** `fs` reads need explicit tracing. In [next.config.ts](next.config.ts):

```ts
outputFileTracingIncludes: { '/api/**': ['./data/**/*.json', './prompts/**/*.md'] }
```

**Small gotcha to fix during scaffold:** [.gitignore](.gitignore) currently ignores `.env*`, which would also swallow `.env.example`. Adding `!.env.example` means a reviewer cloning the repo can see which key they need.

## 4. Deterministic campaign math

The catalog has **no CPM field**, so it must be derived. One defensible line, clearly labelled in the UI as a modelled estimate rather than a vendor quote — priced off the two signals that actually drive display rates: audience affluence and audience value.

In [lib/campaign/rate-card.ts](lib/campaign/rate-card.ts):

```ts
const INCOME_MULT = { mid: 0.9, 'mid-high': 1.1, high: 1.35 } as const;

export function estimateCpm(p: Publisher, medianAov: number): number {
  return clamp(BASE_CPM * INCOME_MULT[p.audience.income_tier]
    * Math.sqrt(p.avg_order_value_usd / medianAov), 6, 30);
}
```

`lib/campaign/planner.ts` is a **pure function, shared by server and client**, and every figure it returns is an `Explained<number>` rather than a bare number. Given total budget, flight length, objective, per-publisher weights and CVR assumptions, it computes:

- Budget split by weight, using **largest-remainder rounding** so allocations sum to exactly the total (the classic off-by-a-cent allocation bug).
- Impressions, estimated clicks (objective-dependent CTR), estimated orders, **estimated CPA**.
- **Estimated revenue = orders × that publisher's AOV**, and ROAS. This is where the AOV requirement becomes load-bearing rather than decorative.
- **Share-of-voice cap** — flags any publisher where planned impressions exceed ~15% of monthly inventory.
- **Unit-economics guardrail** — flags any publisher where estimated CPA exceeds a viable fraction of its AOV, which is exactly the check the glossary describes.
- Bid strategy: derived CPC = `cpm / 1000 / ctr`, with a suggested `[0.7×, 1.3×]` band, and a strategy type keyed off objective.

Because this is pure and instant, the results panel gets **live sliders** for budget, flight length and CVR that recompute every figure client-side with zero LLM calls. Strong demo moment, near-zero cost.

## 5. The LLM layer

The model gets exactly two things: **instructions** and **small, single-responsibility tools**. Nothing else. No hidden preprocessing, no logic smuggled into the loop.

### Tools live in one directory

`lib/llm/tools/`, one file per tool, all conforming to a single interface:

```ts
export interface Tool<TIn, TOut> {
  name: string;
  description: string;          // the only thing the model reads
  input: z.ZodType<TIn>;        // becomes the JSON Schema, and validates the call
  execute(input: TIn, ctx: RunContext): Promise<TOut>;
}
```

```
lib/llm/tools/
  tool.ts                    interface + helper to convert a Tool into an API tool def
  registry.ts                name -> Tool map; the agent's only view of capability
  get-clarifications.ts      emit up to 3 questions; terminal
  search-publishers.ts       hybrid retrieval over publisher chunks
  search-personas.ts         hybrid retrieval over persona chunks
  build-campaign-plan.ts     weights + assumptions in, computed economics out
```

Each tool is thin. `search-publishers.ts` validates input, calls the retriever, shapes the result — it does not embed, score, or rank itself. `build-campaign-plan.ts` calls the pure planner and returns its output verbatim.

The runner in `lib/llm/agent.ts` is then generic: loop, read `function_call` items, look the name up in the registry, validate with the tool's zod schema, execute, push a `function_call_output`, repeat until the model stops calling tools. It has no knowledge of what any individual tool does, which is what keeps it around 60 lines and what makes adding the creative-visual tool a zero-diff change to the loop.

### Two phases, two endpoints

This maps 1:1 onto the user flow and keeps each loop trivial to read.

**Phase A — [app/api/clarify/route.ts](app/api/clarify/route.ts)** (fast, non-streaming, `gpt-5.6-luna`, low reasoning). Registry filtered to one tool, `get_clarifications`. Returns either `null` or **at most 3** questions, each with 3–4 options plus a free-text field. The cap is enforced twice: `maxItems: 3` in the schema and a server-side `slice(0, 3)`. All questions are skippable.

**Phase B — [app/api/campaign/route.ts](app/api/campaign/route.ts)** (SSE, `gpt-5.6-terra`, medium reasoning). The retrieval and planning tools, then a strict structured-output final turn.

Responses API specifics confirmed against current docs — tool defs are flat, results return as separate items:

```ts
tools: [{ type: 'function', name: 'search_publishers', strict: true,
          parameters: { type:'object', properties:{...}, required:[...], additionalProperties:false } }]
// then, next turn:
input.push(...response.output, { type: 'function_call_output', call_id, output: JSON.stringify(result) })
```

**Zod v4 is the single source of truth**: `z.toJSONSchema()` feeds the API, `schema.parse()` validates what comes back. Known gotcha to respect throughout — OpenAI strict mode requires `additionalProperties: false` on every object and every property listed in `required`, so use `.nullable()`, never `.optional()`.

**SSE event union** in `lib/llm/events.ts`:

```ts
type RunEvent =
  | { type:'phase'; phase:'retrieving'|'matching'|'planning'|'writing' }
  | { type:'tool'; name:string; status:'start'|'done' }
  | { type:'evidence'; kind:'publisher'|'persona'; items:{id,name,score}[] }
  | { type:'done'; result:CampaignResult }
  | { type:'error'; message:string }
```

The `evidence` event is what makes the thinking screen honest rather than theatrical: publisher chips with real match scores animate in *as retrieval returns*, before the final answer exists.

## 6. Output shape, and the no-black-box guarantee

The core type, in `lib/domain/explained.ts`:

```ts
export type Source = 'catalog' | 'computed' | 'model' | 'assumption';

export type Explained<T> = {
  value: T;
  source: Source;
  rationale: string;                        // plain English, always present
  formula?: string;                         // "budget ÷ CPM × 1000"
  inputs?: Record<string, string | number>; // the actual substituted numbers
};
```

Each source means something specific and is colour-coded in the UI: `catalog` came straight from `publishers.json`, `computed` was derived by the planner, `model` is the LLM's judgment, `assumption` is a default you can override with a slider.

The full result:

```ts
type CampaignResult = {
  brief_interpretation: { summary, inferred_category, inferred_price_tier, confidence }
  recommended_publishers: { publisher_id, rank, fit_score: Explained<number>,
                            rationale, matched_signals[] }[]
  excluded_publishers:   { publisher_id, reason }[]
  personas:  { persona_id, why_plausible, confidence }[]
  creatives: { id, persona_id, headline, body, cta, reasoning, render: CreativeRender }[]
  campaign:  { objective: Explained<Objective>, flight, targeting: Explained<...>[],
               allocations: { publisher_id, budget: Explained<number>,
                              cpm: Explained<number>, impressions: Explained<number>,
                              est_cpa: Explained<number>, est_roas: Explained<number> }[],
               bid_strategy: Explained<BidStrategy>, totals, guardrails[] }
  brand: { tone, palette_hint }   // seeds the future visual pass
}
```

So a single allocation row carries, for example: `budget = $1,200`, source `computed`, formula `total × weight ÷ Σweights`, inputs `{ total: 5000, weight: 30, sumWeights: 125 }`, rationale *"Highest fit score and the only publisher whose AOV clears your price point, so it takes the largest share."* Nothing on screen is unattributed.

## 7. Surfacing the reasoning in the UI

Tooltips alone would be the wrong answer here — they're invisible until hovered, unusable on touch, and impossible to scan. Three complementary layers instead:

- **Inline provenance.** Every figure renders through `<Stat value={Explained<number>} />`. It shows a dotted underline and a small source dot. `<Stat>` accepts *only* `Explained<number>`, so the compiler rejects an unexplained number — the guarantee is structural, not a convention people remember to follow.
- **Hover or focus** opens a popover with the rationale, the formula, and the substituted arithmetic spelled out: `$5,000 × 30 ÷ 125 = $1,200`. Keyboard-accessible, not hover-only.
- **Click pins it to an Inspector rail** that persists on the right. This is what makes it work on touch and lets you compare two figures side by side.
- **A global "Explain everything" toggle** expands every rationale inline at once, turning the whole output into an annotated document. This is the single best thing to hit during a live demo, and it doubles as the accessible fallback.

The same treatment applies beyond the campaign config: publisher fit scores expose their dense/lexical score split, personas expose why they were judged plausible, and creatives expose the persona reasoning.

## 8. Creative visual extensibility

Designed in now, built later, at a cost of roughly 30 lines:

- `type CreativeRender = { format:'text' } | { format:'html'; html:string; css:string; width:number; height:number }` — a discriminated union.
- `components/creative/CreativeRenderer.tsx` switches on `format`. HTML renders into a **sandboxed `<iframe srcDoc>` with scripts disabled**, at a real IAB size (300×250), CSS-scaled to fit the card. Sandboxing is the correct answer for LLM-generated markup and is a good thing to be able to say out loud.
- `POST /api/creative/visual` stubbed as a per-creative second pass, so enabling visuals never slows the main run. Concretely this is one new file in `lib/llm/tools/` plus one registry line — the open/closed test for the architecture above.
- The `brand` field above exists purely so that pass has what it needs.

## 9. UI

Single route, four scenes, `AnimatePresence mode="wait"` — no navigation, so no layout jank.

- **Brief** — centred focus composition, auto-growing textarea, example chips from `example_advertisers.txt` that type themselves into the field.
- **Clarify** — up to 3 question cards, staggered spring entrance, option pills plus free text, all skippable.
- **Thinking** — live phase timeline fed by SSE; evidence chips fly in with counting-up scores; skeletons morph into real cards via `layoutId` shared-element transitions.
- **Result** — ranked publishers with animated score bars and expandable rationale; excluded list collapsed by default; creative cards with persona badges and reasoning disclosure; campaign panel with a stacked allocation bar, per-publisher economics, bid strategy, the live assumption sliders, and the Inspector rail from section 7.

Performance rules, enforced not aspirational:

- Animate **only** `transform` and `opacity`. Layout changes go through Framer's `layout` prop, which FLIPs to transforms.
- `motion@12` via `LazyMotion` + `domAnimation` — about 4.6kb of features instead of 34kb.
- Server Components for the shell; `'use client'` confined to the scenes.
- React Compiler is already enabled in [next.config.ts](next.config.ts), so no manual `memo`/`useCallback` noise.
- `tabular-nums` on every figure so numbers don't jitter mid-animation; `content-visibility: auto` on long lists.
- A single `useReducedMotion()` gate honouring `prefers-reduced-motion`.

## 10. Dependencies

Four additions only: `openai@6`, `motion@12`, `zod@4`, `clsx` + `tailwind-merge`. **No LangChain** — retrieval over 60 vectors is about 40 lines of arithmetic, and a dependency tree you have to defend is worse than code you can read. The final deliverable includes the full argument, plus the conditions under which I *would* reach for it.

## 11. Repo layout

```
app/
  page.tsx  layout.tsx
  api/{clarify,campaign,creative}/route.ts     thin adapters only

components/
  scenes/{Brief,Clarify,Thinking,Result}.tsx
  output/{PublisherList,CreativeGrid,CampaignPanel,AllocationBar}.tsx
  creative/CreativeRenderer.tsx
  explain/{Stat,ExplainPopover,InspectorRail,ExplainToggle}.tsx
  ui/  motion/

lib/
  domain/{publisher,persona,campaign,explained}.ts    zero imports
  data/catalog.ts                                     repository
  rag/{chunking,embeddings,vector-store,scoring,retriever}.ts
  campaign/{rate-card,planner,guardrails}.ts
  llm/
    client.ts  agent.ts  schemas.ts  events.ts  prompts.ts
    tools/{tool,registry,get-clarifications,search-publishers,
           search-personas,build-campaign-plan}.ts

scripts/ingest.ts
data/  prompts/
```

Around 35 source files, most under 100 lines.

## 12. Deliverables

Shipped in the repo:

- One-page `README.md` covering the four required points, per the submission rules.
- `prompts/*.md` as the runtime source of truth for every prompt — satisfies the requirement and makes prompts editable without touching code.

Written as markdown files to `~/Documents/disco-ad-engine-notes/`, outside the repo, since a submitted repo shouldn't read as study notes. Summarised in chat as well.

- `01-walkthrough.md` — **implementation walkthrough.** Every module, why it exists, and how a request flows end to end.
- `02-rag-explained.md` — **RAG from first principles.** What an embedding actually is, dense vs. lexical retrieval and why I blended them, what normalisation does and why it makes similarity a dot product, how the term-weighting works, and why record-level chunking beats character splitting on structured data. Written assuming no prior knowledge.
- `03-alternatives-and-study.md` — **the alternatives I rejected, with study material.** Pure dense retrieval, pure keyword search, cross-encoder reranking, HyDE and query expansion, graph and structured-filter retrieval, fine-tuned embeddings, and just stuffing the whole catalog in the prompt. For each: when it wins, when it loses, and what to read. The goal is that you can defend the choice under pushback rather than recite it.
- `04-langchain.md` — **the LangChain question.** Why it's absent, what it would genuinely buy at larger scale, the specific thresholds at which I'd adopt it, and how the interface boundaries in section 1 make that adoption a contained change.
- `05-interview-qa.md` — **Q&A bank.** The questions this design invites, with answers. Scaling, evaluation, hallucination, cost, latency, multi-tenancy, and the honest weak points.
- `06-future-work.md` — **extensibility considerations.** What another week would buy, including the creative-visual pass that ships stubbed.
