# Ad Engine

An advertiser describes their business in a sentence. The app returns a grounded draft campaign: which publishers to run on, ad copy tuned to specific shopper personas, and a fully-explained campaign configuration.

Every number on screen carries its own reasoning, and none of them were written by the language model.

## Running it

Requires Bun and an OpenAI API key.

```bash
bun install
cp .env.example .env        # then add your OPENAI_API_KEY
bun run ingest              # builds data/vectors.json (~10s, costs a fraction of a cent)
bun dev
```

Open http://localhost:3000. The ingest step only needs re-running if you edit the catalog files in `data/`.

## The flow

```
Brief  ->  Clarification (only if the brief is too thin)  ->  Live agent run  ->  Result
```

A full run takes 50-60 seconds. The waiting screen is not a progress animation — it streams the real search queries the model writes and the actual retrieval scores that come back.

## How it is put together

```
lib/domain/     types and the Explained<T> wrapper. Imports nothing.
lib/data/       catalog repository (reads the JSON files)
lib/rag/        chunking, embeddings, hybrid retrieval
lib/campaign/   deterministic economics. Pure, runs on both server and client.
lib/llm/        agent loop, tools, prompts, result assembly
app/api/        two thin route handlers
components/     scenes, output sections, the explainability system
prompts/        the model's instructions, as reviewable markdown
```

Three ideas carry most of the weight.

**The model never emits a number.** It supplies judgment — which publishers, how much relative emphasis, what to assume — and `lib/campaign/planner.ts` computes every figure from that. The `build_campaign_plan` tool hands the model back only a rounded digest to quote from; the authoritative plan is stashed server-side and merged into the response after the fact. Budget allocations sum to the total exactly, via largest-remainder rounding.

**Nothing is a black box.** Every displayed value is an `Explained<T>` carrying its source, a plain-English rationale, the formula, and the real substituted inputs. The `Stat` component accepts nothing else, so an unexplained figure fails to typecheck rather than merely failing review. Hover any number for its derivation, click to pin it to the inspector, or flip "Explain everything" to annotate the whole page at once.

**Groundedness is structural.** Publisher and persona ids are joined against the catalog during assembly, so a hallucinated id has nothing to join to and is dropped. Match scores come from the retriever and money comes from the planner; neither round-trips through the model.

## Retrieval

Each catalog record becomes two chunks, one per semantic view — what a publisher sells, and who shops there. Records are structured data, so they are serialised into natural-language sentences rather than character-split, which would sever fields from the record they belong to.

Retrieval blends embedding similarity with IDF-weighted keyword overlap at `0.7 / 0.3`. All 30 records are short, near-identical marketing blurbs that crowd together in vector space, so pure cosine similarity returns near-ties on vague briefs; pure keyword matching fails whenever the advertiser's vocabulary differs from the catalog's. Vectors are L2-normalised at ingest, which reduces runtime cosine similarity to a plain dot product.

There is no vector database. `bun run ingest` writes a committed `data/vectors.json` that loads into an in-memory singleton — 60 vectors is a sub-millisecond linear scan, and it means no database setup to run the project. The `VectorStore` and `Retriever` interfaces exist so that swapping in pgvector later is one new implementation plus a line in `lib/llm/runtime.ts`.

## The campaign math

The catalog has no CPM field, so a rate card is modelled from the two signals that move retail-media pricing:

```
cpm = clamp(12 × incomeMultiplier × sqrt(aov / medianAov), 6, 30)
```

The square root damps outliers so a $198-AOV publisher does not price at seven times a $28 one. From there: impressions, share of voice, clicks, orders, CPA, revenue and ROAS, each carrying its formula.

Average order value does real work. Revenue uses the advertiser's own price point when they state one and falls back to the publisher's catalog AOV otherwise, and the same figure sets the margin guardrail that flags publishers likely to lose money.

Because the planner is pure and free of `node:` imports, the browser re-runs the identical function when you drag an assumption slider. The whole plan recalculates instantly, with no server round trip and no LLM call.

## Clarifications

A cheap triage model reads the brief and decides whether it can infer the product, the buyer, and roughly the price point. If it can, it says so and planning starts. If not, it asks at most three questions, each with concrete options and a free-text field. Every question is skippable.

## Extending the creative

Creatives are text today. `CreativeRender` is a discriminated union with an `html` arm already defined and implemented in `components/creative/CreativeRenderer.tsx`, rendering into a sandboxed iframe with scripts disabled. Turning on visual creatives is a matter of adding a tool that produces the markup — no surrounding types change.

## Known limits

- No automated tests. The pure planner is the obvious first target, since it needs no mocking.
- No auth, rate limiting, or cost controls.
- The vector index is loaded whole into memory, which stops being reasonable somewhere around 10,000 records.
- The CPM, click-through and conversion-rate constants are modelled assumptions, not observed data. They are labelled as such throughout and the sliders let you test how much the plan depends on them.
