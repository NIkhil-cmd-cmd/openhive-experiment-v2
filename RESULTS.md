# OpenHive V2 — Experiment Results

**Run ID:** `b9ceb712-3c4a-4cbf-863b-11f515ea644c`  
**Date:** 2026-05-27  
**Scale:** 450 runs (90 tasks × 5 agent types)  
**Tools:** 20 (15 real + 5 distractors)  
**Model:** Claude Sonnet (agent), OpenAI embeddings (KNN / first-tool)

Full per-run JSON is generated locally as `experiment-v2-results-{runId}.json` (gitignored).

---

## Executive verdict

| Question | Answer |
|----------|--------|
| Did Markov V2 fix V1’s flatline? | **Yes** — +6.5pp success, +22.6pp prediction accuracy vs Markov V1 |
| Should we ship Markov V2 alone? | **No** — 73.3% vs KNN’s 86.7% (−13.4pp) |
| What should OpenHive ship? | **KNN retrieval** as the core memory layer |
| Optional add-on? | **Combined V2** (KNN + Markov V2) if scheduling lift justifies complexity (+2.2pp overall, +6.7pp on scheduling) |

**One line:** V2 validates the redesign technically; **KNN remains the only mechanism with strong evidence**. Markov V2 is at best a secondary nudge on hard scheduling / long-chain workflows when bundled with KNN—not a standalone product feature.

---

## Overall results

| Metric | Baseline | KNN | Markov V1 | Markov V2 | Combined V2 |
|--------|----------|-----|-----------|-----------|-------------|
| **Success rate** | 65.6% | **86.7%** | 68.9% | 73.3% | **88.9%** |
| Sequence match | 68.2% | 88.2% | 71.2% | 77.4% | 90.7% |
| Avg LLM calls | 2.38 | 2.74 | 2.53 | 2.67 | 2.87 |
| Avg input tokens | 4,871 | 6,548 | 5,335 | 5,691 | 7,000 |
| Distractors called | 0.00 | 0.00 | 0.00 | 0.00 | 0.00 |

### Markov V1 vs V2 (mechanism)

| Metric | Markov V1 | Markov V2 | Delta |
|--------|-----------|-----------|-------|
| Success rate | 68.9% | 73.3% | **+6.5pp** |
| Prediction accuracy | 68.6% | 84.1% | **+22.6pp** |
| Hints gated (avg/run) | 0 | 1.2 | confidence gating active |
| First-tool accuracy | — | 51.1% | below 60% target |

V2’s per-domain tables, 2nd-order bigrams, first-tool predictor, and 60% confidence gating **improve the signal**. First-tool accuracy (51%) did not hit the 60% bar.

---

## Results by domain

### Smart home

Ceiling effect — all agents ≥96.7%. No memory mechanism differentiates here.

| Agent | Success |
|-------|---------|
| baseline | 96.7% |
| knn | **100.0%** |
| markov_v1 | 96.7% |
| markov_v2 | 96.7% |
| combined_v2 | **100.0%** |

### Scheduling (hardest domain)

| Agent | Success | vs baseline |
|-------|---------|-------------|
| baseline | 20.0% | — |
| markov_v1 | 33.3% | +13.3pp |
| markov_v2 | 43.3% | +23.3pp |
| knn | 73.3% | +53.3pp |
| combined_v2 | **80.0%** | **+60.0pp** |

V1 **hurt** scheduling in the V1 experiment (25% with Markov vs 30% baseline). V2 **recovers** (+10pp over V1) but KNN still leads by 30pp. Combined V2 is the best scheduling agent (+6.7pp over KNN alone).

### Info retrieval

| Agent | Success |
|-------|---------|
| baseline | 80.0% |
| markov_v2 | 80.0% |
| knn | 86.7% |
| combined_v2 | 86.7% |

No Markov niche — KNN and Combined tie at 86.7%.

---

## Results by task complexity

### Standard tasks (1–4 tools)

| Agent | Success |
|-------|---------|
| baseline | 63.3% |
| markov_v1 | 66.7% |
| markov_v2 | 70.0% |
| knn | 85.0% |
| combined_v2 | 86.7% |

### Long-chain tasks (5–8 tools)

| Agent | Success | vs baseline |
|-------|---------|-------------|
| baseline | 70.0% | — |
| markov_v1 | 73.3% | +3.3pp |
| markov_v2 | 80.0% | **+10.0pp** |
| knn | 90.0% | +20.0pp |
| combined_v2 | **93.3%** | +23.3pp |

Long-chain bar (≥5pp above baseline): **Markov V2 passes** (+10pp). KNN still leads (+10pp over Markov V2).

---

## Distractor analysis

20-tool catalog included 5 distractor tools. **Zero distractor calls** across all agent types — hints did not misroute into fake tools.

---

## Cost (this run)

| Item | Value |
|------|-------|
| Total input tokens | 2,650,067 |
| Total output tokens | 172,706 |
| Claude Sonnet (est.) | ~$10.54 |
| Embeddings (est.) | ~$0.0014 |

---

## Comparison to V1 experiment

| | V1 (240 runs) | V2 (450 runs) |
|---|---------------|---------------|
| KNN lift vs baseline | +20.0pp | +21.1pp |
| Markov lift vs baseline | +2.5pp (flat) | +7.7pp (V2) |
| Scheduling + KNN | 60% | **73.3%** |
| Scheduling + Markov | 25% (hurt) | V2 **43.3%** |
| Combined vs KNN | Combined **below** KNN | Combined **+2.2pp** |

V2’s domain-scoped Markov fixed scheduling from “Markov hurts” to “Markov helps a little.” Task-level KNN remains the dominant signal.

---

## Product decision

```
Ship now
  ✓ KNN retrieval (task-level memory)
  ✓ Postgres + pgvector
  ✓ Async trace ingest

Optional (scheduling / long multi-step workflows)
  ⚠ Combined V2 (KNN + Markov V2) — +6.7pp scheduling, +3.3pp long-chain
     vs KNN alone; ~43% more input tokens than baseline agent

Do not ship
  ✗ Markov V1
  ✗ Markov V2 alone (still ~13pp behind KNN)
  ✗ Markov for info retrieval or smart home
```

### Decision tree (from experiment spec)

1. **Markov V2 > baseline by ≥5pp on long-chain?** → Yes (+10pp). Structured-domain add-on is *technically* justified, but still loses to KNN.
2. **Markov V2 ≈ baseline everywhere?** → No — clear lift vs baseline and V1.
3. **Markov V2 > V1 but < KNN?** → Yes. Include Markov only if **Combined V2 > KNN** — marginal overall (+2.2pp), meaningful on scheduling (+6.7pp).

---

## Statistical notes

90 tasks per agent type (n=90 each). Suitable for internal decisions; run Fisher’s exact test on success/failure counts before external citations.

---

## Reproduce

```bash
TASKS_PER_DOMAIN=30 npm run bench
```

See [README.md](./README.md) for setup and configuration.
