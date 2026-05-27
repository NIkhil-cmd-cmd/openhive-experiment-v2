# OpenHive Validation Experiment V2

V2 redesign of the OpenHive benchmark. Tests whether redesigned Markov routing (per-domain, 2nd-order, first-tool prediction, confidence gating) shows lift over V1's flatline, under harder conditions: 20 tools (5 distractors), long-chain tasks, and 90-task library.

## What changed from V1

| V1 flaw | V2 fix |
|---------|--------|
| Global transition table | Per-domain Markov tables |
| No first-tool hint | First-tool predictor from task embedding |
| First-order only | 2nd-order bigram Markov |
| No confidence gating | Hints only when top prediction > 60% |
| Short sequences | 10 long-chain tasks per domain (5-8 tools) |
| 15 tools | 20 tools (5 distractors) |

## Agent types (5)

- **baseline** — cold start
- **knn** — semantic trace injection
- **markov_v1** — original global 1st-order (control)
- **markov_v2** — redesigned Markov
- **combined_v2** — KNN + Markov V2

## Reduced default sample (cost control)

Default benchmark uses **12 tasks/domain** (8 standard + 4 long-chain) = **36 tasks × 5 agents = 180 runs**.

Full library: 90 tasks × 5 = 450 runs (set `TASKS_PER_DOMAIN=30`).

| Profile | Tasks | Runs | Est. cost | Est. time |
|---------|-------|------|-----------|-----------|
| **Default** | 36 | 180 | ~$3-8 | ~60-90 min |
| Quick sanity | 15 (5/domain) | 75 | ~$1-3 | ~25-40 min |
| Full | 90 | 450 | ~$8-15 | ~2-3 hr |

Seeding always uses all 90 tasks (6 traces each) so Markov tables are rich even on reduced benchmark runs.

## Quick start

```bash
cd openhive-experiment-v2

cp .env.example .env.local
# Add OPENAI_API_KEY and ANTHROPIC_API_KEY

brew services start postgresql@16   # if not running
npm install
npm run db:setup
npm run bench
```

### Quick sanity check

```bash
STANDARD_TASKS_PER_DOMAIN=3 LONG_CHAIN_TASKS_PER_DOMAIN=2 npm run bench
# 15 tasks × 5 agents = 75 runs
```

### Full run

```bash
TASKS_PER_DOMAIN=30 npm run bench
```

## Configuration

| Variable | Default | Description |
|----------|---------|-------------|
| `TASKS_PER_DOMAIN` | 12 | Use 30 for full 90-task run |
| `STANDARD_TASKS_PER_DOMAIN` | 8 | Standard tasks per domain |
| `LONG_CHAIN_TASKS_PER_DOMAIN` | 4 | Long-chain tasks per domain |
| `SEED_TRACES_PER_TASK` | 6 | Traces seeded per task |
| `MARKOV_CONFIDENCE_THRESHOLD` | 0.6 | Min probability to inject hint |
| `K_NEAREST` | 5 | KNN retrieval count |
| `MAX_INJECTED_TOKENS` | 400 | KNN context cap |

## Output

Each run writes locally (gitignored):

- `experiment-v2-results-{runId}.json` — full per-run metrics
- `experiment-v2-results-{runId}.md` — auto-generated summary

Committed report: **[RESULTS.md](./RESULTS.md)** — full 450-run analysis and product verdict.

## Results (May 2026 full run)

**Run:** `b9ceb712-3c4a-4cbf-863b-11f515ea644c` · 90 tasks × 5 agents · ~$10.54 API cost

| Agent | Success | vs baseline |
|-------|---------|-------------|
| baseline | 65.6% | — |
| markov_v1 | 68.9% | +3.3pp |
| markov_v2 | 73.3% | +7.7pp |
| **knn** | **86.7%** | **+21.1pp** |
| combined_v2 | **88.9%** | +23.3pp |

**Verdict:** Ship **KNN** as the core memory layer. Markov V2 fixes V1’s flatline (+6.5pp vs V1, +22.6pp prediction accuracy) but stays ~13pp behind KNN alone. **Combined V2** is best overall (+2.2pp vs KNN); worth it mainly for **scheduling** (+6.7pp: 80% vs 73.3%). Do not ship Markov V2 standalone.

| Domain | Best agent | Success |
|--------|------------|---------|
| smart_home | knn / combined_v2 | 100% |
| scheduling | combined_v2 | 80% |
| info_retrieval | knn / combined_v2 | 86.7% |

Details, long-chain breakdown, V1 comparison, and decision tree → **[RESULTS.md](./RESULTS.md)**

## Decision criteria (pre-registered)

**Markov V2 works if:**
- Prediction accuracy >> V1 (~23%) — **met** (+22.6pp)
- Long-chain success ≥10pp above baseline — **met** (+10pp)
- First-tool accuracy ≥60% — **not met** (51.1%)
- Distractor usage doesn't increase — **met** (0 calls)

**Outcome:** Mechanism validated; **KNN still wins**. Optional Combined V2 for scheduling-heavy workloads.
