# RAG Pipeline

1. Setup the Qdrant account
2. Create a Cluster
3. Setup the project - empty repo
4. npm init
5. Create .env file and paste the QDRANT_API_KEY and QDRANT_HOST here
6. git init and add a gitignore file
7. npm install @qdrant/js-client-rest
8. Connect to Qdrant Cloud
9. npm i -D @types/node
10. Add node type in tsconfig
11. Creating a collection which is named items
12. Building points array out of data
13. Upsert points to the collection
14. npm install dotenv and add import "dotenv/config" into indexing.ts
15. Run the code and you should see the collection getting updated

## HOMEWORK:

Add 500 quotes to the Qdrant DB and fetch "motivational quotes", "time quotes".


# Basic RAG Project

## Anime catalog demo

The `src/anime-rag/` pipeline uses a separate `anime_catalog` collection, preserving
the original `people` demo. Python 3 is used only for robust CSV ingestion; the
retrieval, generation and evaluation code runs in Node.js. No new npm dependencies.

### Reproduce

Create a local `.env` with `OPENAI_API_KEY`, `QDRANT_HOST`, and `QDRANT_API_KEY`.
Optional: `ANSWER_MODEL` (defaults to `gpt-4o-mini`) and `ANIME_COLLECTION`.
From the repository root:

```bash
npm ci
npm run anime:download
npm run anime:prepare
npm run anime:ingest -- --limit=20
npm run anime:ingest
npm run anime:query -- "Who gives Ichigo his Soul Reaper powers in Bleach?"
RETRIEVAL_MODE=bm25 npm run anime:query -- "Which studio produced Naruto?"
npm run anime:eval
npm run anime:eval -- --answers
npm test
python3 scripts/test_prepare_anime.py
```

Ingestion and evaluation require network access. Ingestion calls the embedding API;
`anime:eval` calls it only for uncached questions. `--answers` additionally generates
24 hybrid answers. Full imports do not delete existing points: if selection rules
change and remove IDs, use a new collection rather than leaving a mixed snapshot.
The evaluator verifies point counts and content hashes before reporting results.

### Data and attribution

Source: [moviebrain01 / Anime Dataset 2025](https://huggingface.co/datasets/moviebrain01/anime-dataset-2025),
pinned revision `e30a6d9a6e754df9610a038674cdf483733e137b`. The uploader declares
CC-BY-4.0. Synopses, source attribution and artwork remain subject to upstream
rights; this project does not claim ownership or redistribute the source CSVs.
Source URLs and the dataset revision are retained on every point. Images are URLs,
not files stored in Qdrant. Review upstream terms before public redistribution.

Both source CSV splits supply the retrieval corpus; they are NOT our eval split.
The preparation manifest records source hashes, row counts and selection rules.
Empty/very short synopses, invalid IDs, promotional/music formats and explicitly
adult entries are excluded. This is basic filtering, not comprehensive moderation.
The selection includes eligible One Piece, Bleach, Dragon Ball and Naruto titles,
then fills to 2,000 by popularity (members). The four-franchise counts are 54/13/41/24.

Each anime is one point with its stable numeric MAL ID, a 1536-dimensional embedding,
descriptive text and typed metadata. Unknown values stay absent. The local embedding
cache is keyed by model, dimension and text hash. Repeating ingestion updates the
same IDs and reuses unchanged embeddings. Raw data, processed data and cache are ignored
by git; package manifests are tracked so someone else can install the project.

### Retrieval and answers

Qdrant 1.20+ computes native BM25 on `payload.text`. Dense and BM25 each retrieve 20
candidates; RRF (`k=60`) returns five. The collection has indexes for year, episodes,
score, type, genres and franchise. `createRetriever(...)(question, vector, {filter})`
applies structured filters to both branches and the final query. The CLI does not
automatically extract filters from natural language.

Answers use only retrieved catalog records, return numeric source IDs and source
links, and indicate insufficient context. These are synopsis-level records, not
episode transcripts or complete character lore; no episode-level spoiler guarantee.

### Evals

`evals/anime-cases.json` contains 24 developer-authored cases: six per franchise.
Each franchise has exact-title, paraphrase, fact, metadata, unanswerable and filter
cases. Known relevant original-series IDs are One Piece 21, Bleach 269, Dragon Ball
223 and Naruto 20. The questions and labels are not embedded in the catalog.

Reports in `evals/results/` compare hit@5 and MRR@5 across dense, BM25 and hybrid,
plus explicit-filter compliance and retrieval latency. Unanswerable queries are
excluded from hit/MRR denominators. Optional generation checks expected answer terms,
abstention, citation ID validity, citation consistency and whether the expected source
was cited. These mechanical checks do NOT prove semantic faithfulness or entailment.
Review saved answers manually; generated errors are recorded, not counted as passes.

The benchmark is small, franchise-focused and visible during development, not a
held-out generalization benchmark. Labels identify known relevant records rather
than exhaustively judging every sequel/movie. Latency is a sequential remote smoke
measurement, not a load test. Do not claim broad accuracy from these results.

### Recorded baseline — 6 December 2026 (India time)

Full results and generated answers:
[`evals/results/2026-12-05T22-38-27-821Z.json`](evals/results/2026-12-05T22-38-27-821Z.json).
The UTC filename is dated the previous day. This run used 2,000 indexed titles and
24 questions: 20 with a known relevant source and 4 deliberately unanswerable.

| Retrieval | Hit@5 | MRR@5 | Mean retrieval latency |
| --- | --- | --- | --- |
| Dense | 18/20 (90%) | 0.835 | 149 ms |
| BM25 | 12/20 (60%) | 0.567 | 155 ms |
| Hybrid RRF | 17/20 (85%) | 0.555 | 150 ms |

All four explicit-filter cases passed in all three modes. All 24 hybrid generations
completed. Expected answer terms passed for 18/20 answerable questions; all 4/4
unanswerable cases were declined. Expected original-series sources were cited for
17/20 answerable cases. Citation IDs were valid in 24/24 responses, but inline/list
consistency passed in 23/24. Valid IDs alone do not establish that a citation supports a claim.

Manual inspection found these important failures:

- `bleach-title`: hybrid did not retrieve original Bleach (269). The answer cited a
  sequel (41467) and included the Rukia power-transfer detail absent from that cited
  record. This is a grounding failure despite passing keyword and valid-ID checks.
- `db-title` and `naruto-episodes`: sequel/movie candidates displaced the intended
  original record; the model declined even though the fact exists elsewhere in the corpus.
- `op-unknown`: correctly declined to identify the treasure but included `[21]`
  inline while returning an empty `sourceIds` list, so the rendered source list is incomplete.

Hybrid is NOT an improvement over dense on this baseline. Next experiments should
address title/sequel disambiguation, negation in queries and citation consistency,
then use new held-out questions. The original report is preserved, including failures.

The 20-point pilot remained at 20 after re-ingestion and reused all 20 cached
embeddings (zero new embedding tokens). The final collection contains exactly 2,000
points. Initial catalog embedding used 566,750 tokens across pilot and full import;
the answer evaluation used 38,281 input and 1,323 output tokens, excluding question
embedding and the separate pilot question.

## Native BM25 + dense retrieval + RRF

Requires Qdrant server 1.20+ (the installed JavaScript client is already 1.20).
The existing `people` collection keeps its unnamed OpenAI dense vectors.
`ensureBM25Index.js` enables BM25 scoring on the existing `text` payload field.
Qdrant builds the index from stored payloads; no re-embedding or document upload is required.
New points are automatically included in that index.

```bash
# Hybrid is the default. These commands also generate an OpenAI answer.
node src/basic-rag/query.js "What jutsu does Shikamaru use?"

# Baselines for later evaluations:
RETRIEVAL_MODE=dense node src/basic-rag/query.js "What jutsu does Shikamaru use?"
RETRIEVAL_MODE=bm25 node src/basic-rag/query.js "What jutsu does Shikamaru use?"

# Offline tests, without service access or API charges:
node --test src/basic-rag/retrieval.test.js
```

The question text goes to native BM25, while its OpenAI embedding goes to dense search.
Hybrid mode retrieves up to 20 candidates from each and asks Qdrant to fuse the lists
using reciprocal rank fusion, returning the top 3 chunks for context.
BM25 favors matching terms, weighted by rarity, frequency, and document length.
Dense retrieval finds semantic similarity. RRF combines ranks rather than adding
incompatible BM25 and cosine scores. With `k: 60`, Qdrant uses zero-based ranks:
each appearance contributes `1 / (60 + rank)`. This is a starting setting to evaluate,
not a claim that hybrid is always better. Returned hybrid scores are fusion scores,
not cosine similarity or confidence probabilities.

BM25-only mode skips question embedding but still calls OpenAI to generate the final answer.
Only documents already in Qdrant participate; files sitting in `src/docs` are not
automatically indexed. Current ingestion uses random UUIDs, so re-running ingestion
adds duplicate chunks; address repeatable ingestion before benchmarking retrieval.

References: [Qdrant full-text BM25](https://qdrant.tech/documentation/search/text-search/full-text-search/)
and [hybrid queries / RRF](https://qdrant.tech/documentation/search/hybrid-queries/).

## Anime Atlas web app

The working React/Vite frontend lives in `web/`; its Express API lives in `server/`. The earlier HTML mockup remains in `prototype/`.

Use Node 24.2+ (developed and tested on Node 24). Install with `npm ci`. Keep your existing `.env`, or copy `.env.example` and fill in the three server credentials. The Qdrant collection must already be ingested using the commands above.

```sh
npm run dev
```

Open http://127.0.0.1:5173. Vite forwards `/api` to the Node backend on port 3001. Explore performs live retrieval and streams OpenAI Responses text. Dense search is the default based on this development benchmark; BM25 and hybrid are available. Follow-ups are rewritten into standalone questions using at most six previous completed user questions. Conversation state lives in the current browser page and resets on reload. New conversation clears it. Franchise filters are explicit, not extracted from prose.

Compare performs three live retrieval calls using one question embedding and no answer generation. Evaluations reads the checked-in December 5 UTC / December 6 IST report and does not run paid evals. There is no public evaluation-run endpoint. The dashboard's saved answer scores describe the earlier structured-answer prompt, not a fresh evaluation of the web streaming prompt. Both prompts use retrieved records, but their output contracts differ; rerun a dedicated web-answer benchmark before claiming equivalent answer quality.

The streaming endpoint emits newline-delimited JSON events (`status`, `retrieval`, `delta`, `replace`, `done`, `error`). Partial text stays marked incomplete until a `done` event. Inline source IDs are validated against retrieved records before completion, and source links are restricted to MyAnimeList anime URLs. This validates IDs, not factual grounding. The UI renders model content as text, not HTML.

API keys stay on the server. Requests are limited to 1,000 characters, six prior questions, a 16 KB body, 10 paid requests per minute per detected IP, four concurrent paid requests per process, and a 90-second cancellation deadline. Browser cancellation aborts OpenAI calls; a Qdrant request already in progress can run until its SDK timeout. Limits are in-memory, reset on restart, and are not a billing cap. For a public deployment, set provider spending limits and configure trusted proxy/IP handling for the chosen host; the default trusts no forwarded headers. Do not broadly enable `trust proxy`.

### Tests and builds

```sh
npm test                  # Vitest unit/API tests + the original Node test suites
npx playwright install chromium
npm run test:e2e          # desktop + phone Chromium workflows
npm run test:e2e:ui       # interactive Playwright runner
npm run build            # production frontend in dist/
npm start                # Express serves dist/ and /api from one origin
```

Tests mock OpenAI and Qdrant; Playwright intercepts chat/compare API calls. They do not consume cloud credits or mutate the catalog. The report endpoint uses the real saved report. E2E coverage includes questions, citations, follow-up context, conversation reset, retrieval comparison, chart toggling, franchise filters, rate-limit errors, and truncated streams. Vitest covers request validation, citation validation, stream parsing, report denominators, follow-up rewriting, no-result handling, and API behavior.

For deployment, the simplest setup is one Node service: build with `npm ci && npm run build`, start with `npm start`, and configure the server environment variables. Express honors the host's `PORT`. This keeps the frontend and streaming API on the same origin; a separate frontend host uses `VITE_API_BASE_URL` with an allowed CORS origin. The live deployment is documented below.

The Qdrant SDK currently pins an affected Undici release. A package override selects patched Undici 7.30.1 without downgrading Qdrant or losing native BM25 support.

Invalid citation IDs trigger one bounded answer regeneration from the original retrieved context. A `replace` event updates the provisional draft only after the replacement IDs validate. A second invalid answer remains incomplete with a citation-specific error. This can add one model call on citation failure; it does not certify semantic faithfulness. The UI supports bold text through React elements and never interprets model HTML.


## Budget-aware web orchestration (6 December 2026)

The web API now routes ordinary answers and follow-up rewrites to `gpt-5-nano`, and explicit comparisons naming at least two retrieved titles to `gpt-5-mini`. Routing is deterministic and makes no classifier call. These models are marked deprecated in the current model documentation but both passed a live account smoke test on this date; recheck availability before deployment. Model choices/rates are centralized in `server/routing.js` and `server/budget.js`. The CLI evaluation model remains controlled by `ANSWER_MODEL`; changing that variable does not change the web routing pair.

Exact first-turn episode/year questions can use a local structured metadata lookup, with zero embedding or generation calls. This narrow route requires a unique exact title and populated integer metadata. It loads `data/processed/anime.json`; if that file is absent, normal retrieval is used. Follow-ups and ambiguous/compound questions do not use the shortcut. Preserve the processed snapshot on deployments that need this feature and rebuild it whenever the corpus changes.

Defaults: **$0.50 daily, $8 cumulative, $1 cumulative for mini**, all in USD. The mini allowance is part of the total, not an additional budget. The daily boundary is UTC midnight. All web embedding, rewriting, streaming and citation-repair calls reserve budget before sending. Strong-tier exhaustion falls back to nano if overall allowances permit. At most one citation repair remains enabled; it uses the selected model, not an unbounded escalation chain. SDK automatic retries are disabled for these web calls.

The ledger reserves deliberately conservative costs: UTF-8 byte count plus 2,048 framing tokens as an input upper estimate, configured maximum output tokens including reasoning, standard uncached rates, and a 25% margin, rounded up to microdollars. Reservations are never refunded, including on cancellation or failure. Consequently the app will generally stop before that much money is actually spent. This is not the provider invoice or the remaining credit balance. Prices must be reviewed when changing models; unknown model rates fail closed. Context is capped at five retrieved records with up to 6,000 characters each; generated answers are capped at 1,200 output tokens and rewrites at 600 (including reasoning).

Atomic SQLite transactions reserve before the network call, including across processes using the same database file. The ledger defaults to `data/runtime/budget.sqlite` and survives process restarts. **Deploy one service with a persistent local volume** and set `BUDGET_DB_PATH` to that volume. Ephemeral storage, deleting the database, or separate replica files resets/splits protection; do not horizontally scale this design without a shared transactional budget store. Node 24.2+ is required for built-in SQLite.

```sh
npm run budget:status     # reserved and remaining allowances
npm run budget:pause      # block new paid calls, no server restart
npm run budget:resume     # reopen paid usage within existing caps
```

Owner configuration is in `.env` / host environment: `DAILY_BUDGET_USD`, `TOTAL_BUDGET_USD`, `STRONG_BUDGET_USD`, `BUDGET_DB_PATH`. Use `npm run budget:pause` to persist an owner pause in the same SQLite ledger; running processes see it on their next reservation without restarting. `npm run budget:resume` clears that pause without resetting any usage. Set `PAID_REQUESTS_ENABLED=false` and restart as a separate environment-level override; resume cannot bypass that override. In-flight requests can still complete. Owner commands and the server must use the same `BUDGET_DB_PATH`. There is no public budget-administration endpoint. Exact metadata lookups and saved reports remain available when paid calls are disabled or exhausted. Budget errors appear in chat without disclosing internal configuration.

**Coverage boundary:** this budget applies to the web service. Existing CLI ingestion and evaluation commands still call their original clients and are outside this ledger. Keep those private and budget their usage separately. It cannot stop other applications using the same OpenAI project/key; use separate project credentials and available provider controls as well.

The UI's “How this answer was produced” disclosure shows metadata/economy/advanced routing and its reason. Existing saved quality scores predate this model routing and must not be presented as measured quality of the new models. No savings or quality uplift is claimed until a release evaluation measures it.

Model/pricing references checked: [GPT-5 nano](https://developers.openai.com/api/docs/models/gpt-5-nano), [GPT-5 mini](https://developers.openai.com/api/docs/models/gpt-5-mini), [text-embedding-3-small](https://developers.openai.com/api/docs/models/text-embedding-3-small).

Budget UX distinguishes daily exhaustion (resets at 00:00 UTC), cumulative exhaustion (owner action required), and owner pause. Only stronger-tier allowance exhaustion triggers an economical fallback; total/day limits and pause never trigger another model call. The read-only dashboard remains accessible after budget errors.

## Split hosting: Vercel frontend + free Render API

`vercel.json` builds the repository root with `npm run build` and serves `dist/`. Configure **only** the public `VITE_API_BASE_URL=https://<api>.onrender.com` on Vercel. Set Render's `ALLOWED_ORIGINS` to the exact Vercel production origin. The browser connects directly to Render; secret keys never enter Vercel's environment or the frontend bundle.

`render.yaml` provisions a free Node API and free PostgreSQL database in Singapore. The build regenerates metadata from the pinned dataset without modifying or embedding the existing Qdrant corpus. PostgreSQL budget reservations use an advisory transaction lock shared across processes. A missing `DATABASE_URL` on Render fails closed rather than falling back to ephemeral SQLite. PostgreSQL connectivity errors also block new paid calls. Local development continues using SQLite.

The free Render database expires 30 days after creation. Before expiry, migrate the budget history/controls to another persistent PostgreSQL database or upgrade the existing instance. Do not start a fresh ledger without carrying forward spending reservations. Free API instances sleep after inactivity; first requests may take about a minute. Saved report requests need no model credentials but still need the API to wake up. CORS restricts browser origins; it is not authentication or protection from direct API callers. Budget limits remain the cost boundary.

Verification includes mocked database failure and transaction rollback tests. These tests do not substitute for a real PostgreSQL integration smoke test after provisioning. The earlier SQLite-only deployment guidance remains applicable to a paid service with a persistent disk; free Render uses the shared PostgreSQL path instead.

### Live deployment — 6 December 2026

- Public portfolio: https://anime-atlas-ritik.vercel.app
- API: https://anime-atlas-api.onrender.com
- Private source repository: https://github.com/hritikgupta92/anime-atlas
- Render API service: `srv-dcahbagu01pc73d60t3g`
- Render budget database: `dpg-dcahb0ou01pc73d5vqlg-a`

Verified live: API health, the 72-row saved report, exact production CORS origin, and an economical GPT-5 nano RAG response with Bleach source 269. The public browser UI loaded evaluations and completed streaming with source links. Successful generated requests require a successful PostgreSQL reservation before model calls. The deployed corpus remains the existing Qdrant collection; deployment does not ingest or re-embed it.

Both hosts are connected to the repository's `master` branch. Vercel has only `VITE_API_BASE_URL`; provider keys are masked secrets in Render. Preview frontend origins are intentionally not included in `ALLOWED_ORIGINS`.

**Free database lifecycle:** created 6 December 2026, expected 30-day expiry around 5 January 2027; confirm the exact date in Render. Migrate/export the existing ledger before expiry. Budget reservations must carry forward. When PostgreSQL is inaccessible the API fails closed for paid calls. Never solve an outage by disabling the guard or starting an empty ledger.

For Git-triggered Vercel releases, this checkout uses the authenticated GitHub account's noreply email. Commits authored with a machine-local email can be blocked by Vercel even when the initial manually imported deployment succeeds. `.node-version` pins the supported Node runtime for consistent builds.


### Supabase Free budget storage

The API supports Supabase PostgreSQL through the existing `pg` client; no Supabase
browser SDK or service-role API key is needed. Project: `anime-atlas`
(`ezkjbwcwelcufrkeiuzn`). Use **Connect → Direct → Session pooler**, port 5432,
for IPv4 connectivity from Render. Set the complete URI only in Render's secret
`DATABASE_URL`, and set `BUDGET_DB_SCHEMA=atlas_private`. Percent-encode special
characters in the database password. Never put this URI in Vercel or GitHub.

Supabase connections always use TLS with certificate and hostname verification.
If a custom CA is needed, set the PEM in server-only `DATABASE_SSL_CA` from
Supabase's Database Settings. Do not disable verification. The database Data API
is disabled for this project. Budget tables live in a private schema, revoke
PUBLIC access and enable RLS with no browser policies. The database-owning backend
role can access them. OpenAI and Qdrant remain separate services.

For the existing Render ledger, deploy the migration-capable code first, keeping
`DATABASE_URL` unchanged and `BUDGET_DB_SCHEMA` unset (legacy `public`). Then change
these environment variables **together**:

- `BUDGET_MIGRATION_SOURCE_URL`: the previous Render internal database URI.
- `DATABASE_URL`: the new Supabase session-pooler URI with your database password.
- `BUDGET_DB_SCHEMA`: `atlas_private`.

Startup pauses the source under the same advisory transaction lock used by paid
reservations, remembers its original pause state, and imports grouped microdollar
reservations and controls into an empty target in one transaction. It verifies
copied day/model totals and writes a fingerprint receipt. A retry skips an already
imported identical snapshot; a changed source or a nonempty unrecognized target
blocks startup. The source remains paused. Failed imports never start the API,
so no paid requests can use a new empty allowance. Existing in-flight calls may
finish against already reserved amounts.

After a successful import, verify the migration log, target reservation totals,
health, saved reports and a small live request. Then remove
`BUDGET_MIGRATION_SOURCE_URL` so later restarts no longer depend on the old Render
database. Keep the old database as a paused backup until verification is complete;
this change does not delete it. `render.yaml` retains that legacy database resource
but no longer overwrites `DATABASE_URL` with its connection string.

Run owner commands against the same server-only `DATABASE_URL` and
`BUDGET_DB_SCHEMA`. Free Supabase projects can pause after inactivity; if unavailable,
new paid calls fail closed until resumed, while saved reports remain readable.
Do not replace or clear the ledger when resuming. The existing Render database's
30-day expiry still applies until this migration is actually completed.

Connection reference: [Supabase PostgreSQL connections](https://supabase.com/docs/guides/database/connecting-to-postgres).

**Migration verified — 6 December 2026:** the live API imported two day/model
groups with $0.014561 of existing conservative reservations into Supabase,
preserving `paused=false`. The migration receipt and RLS on all three private
tables were checked in Supabase SQL Editor. Supabase's official CA from Database
Settings is installed as `DATABASE_SSL_CA`; TLS verification remains enabled.
A live Bleach question completed with source 269, and the evaluations dashboard
loaded. The temporary `BUDGET_MIGRATION_SOURCE_URL` was removed after verification;
the old Render database remains paused as a backup and is no longer required by
the API. The earlier Render-expiry warnings describe the pre-migration deployment.
