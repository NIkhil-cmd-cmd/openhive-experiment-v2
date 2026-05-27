import fs from 'fs/promises';
import type { RunMetrics } from './metrics.js';

type AggregatedMetrics = ReturnType<
  typeof import('./metrics.js').aggregateMetrics
>;

export async function generateReport({
  runId,
  allRuns,
  byAgent,
  byDomain,
  byComplexity,
}: {
  runId: string;
  allRuns: RunMetrics[];
  byAgent: Record<string, AggregatedMetrics>;
  byDomain: Record<string, Record<string, AggregatedMetrics>>;
  byComplexity: Record<string, Record<string, AggregatedMetrics>>;
}) {
  const timestamp = new Date().toISOString();
  const agentCount = Object.keys(byAgent).length;

  const jsonReport = { runId, timestamp, byAgent, byDomain, byComplexity, rawRuns: allRuns };
  await fs.writeFile(
    `experiment-v2-results-${runId}.json`,
    JSON.stringify(jsonReport, null, 2),
  );

  const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
  const delta = (a: number, b: number, higherIsBetter = true) => {
    if (b === 0) return 'N/A';
    const diff = ((a - b) / Math.abs(b)) * 100;
    const sign = diff > 0 ? '+' : '';
    const emoji = (diff > 0) === higherIsBetter ? '✅' : '❌';
    return `${emoji} ${sign}${diff.toFixed(1)}%`;
  };

  const bl = byAgent.baseline!;
  const knn = byAgent.knn!;
  const mv1 = byAgent.markov_v1!;
  const mv2 = byAgent.markov_v2!;
  const cv2 = byAgent.combined_v2!;

  const md = `# OpenHive V2 Experiment Results
Run ID: ${runId}
Timestamp: ${timestamp}
Total runs: ${allRuns.length} (${allRuns.length / agentCount} tasks × ${agentCount} agent types)
Tools: 20 (15 real + 5 distractors)

---

## The core question: Does Markov V2 fix V1's flatline?

| Metric | Baseline | KNN | Markov V1 | Markov V2 | Combined V2 |
|--------|----------|-----|-----------|-----------|-------------|
| Success rate | ${pct(bl.successRate)} | ${pct(knn.successRate)} | ${pct(mv1.successRate)} | ${pct(mv2.successRate)} | ${pct(cv2.successRate)} |
| Seq match | ${pct(bl.avgSequenceMatchScore)} | ${pct(knn.avgSequenceMatchScore)} | ${pct(mv1.avgSequenceMatchScore)} | ${pct(mv2.avgSequenceMatchScore)} | ${pct(cv2.avgSequenceMatchScore)} |
| Avg LLM calls | ${bl.avgLlmCalls.toFixed(2)} | ${knn.avgLlmCalls.toFixed(2)} | ${mv1.avgLlmCalls.toFixed(2)} | ${mv2.avgLlmCalls.toFixed(2)} | ${cv2.avgLlmCalls.toFixed(2)} |
| Avg input tokens | ${bl.avgInputTokens.toFixed(0)} | ${knn.avgInputTokens.toFixed(0)} | ${mv1.avgInputTokens.toFixed(0)} | ${mv2.avgInputTokens.toFixed(0)} | ${cv2.avgInputTokens.toFixed(0)} |
| Avg distractors called | ${bl.avgDistractorsCalled.toFixed(2)} | ${knn.avgDistractorsCalled.toFixed(2)} | ${mv1.avgDistractorsCalled.toFixed(2)} | ${mv2.avgDistractorsCalled.toFixed(2)} | ${cv2.avgDistractorsCalled.toFixed(2)} |

---

## V1 vs V2 Markov head-to-head

| Metric | Markov V1 | Markov V2 | Delta |
|--------|-----------|-----------|-------|
| Success rate | ${pct(mv1.successRate)} | ${pct(mv2.successRate)} | ${delta(mv2.successRate, mv1.successRate)} |
| Prediction accuracy | ${pct(mv1.avgMarkovAccuracy)} | ${pct(mv2.avgMarkovAccuracy)} | ${delta(mv2.avgMarkovAccuracy, mv1.avgMarkovAccuracy)} |
| Hints gated (suppressed) | 0 | ${mv2.avgHintsGated.toFixed(1)} avg/run | — |
| First-tool accuracy | N/A | ${pct(mv2.firstToolAccuracy)} | — |

**Verdict:** ${mv2.successRate > mv1.successRate * 1.05 ? 'V2 SHOWS LIFT — the redesign works.' : mv2.successRate > mv1.successRate ? 'MARGINAL IMPROVEMENT — V2 is slightly better but not convincingly.' : 'V2 STILL FLAT — Markov routing may not be viable for this problem.'}

---

## Results by domain

${Object.entries(byDomain)
  .map(
    ([domain, agentResults]) => `
### ${domain.replace('_', ' ')}

| Agent | Success | Seq match | Avg calls | Markov acc | Distractors |
|-------|---------|-----------|-----------|------------|-------------|
${['baseline', 'knn', 'markov_v1', 'markov_v2', 'combined_v2']
  .map(
    (type) =>
      `| ${type} | ${pct(agentResults[type]?.successRate ?? 0)} | ${pct(agentResults[type]?.avgSequenceMatchScore ?? 0)} | ${(agentResults[type]?.avgLlmCalls ?? 0).toFixed(2)} | ${pct(agentResults[type]?.avgMarkovAccuracy ?? 0)} | ${(agentResults[type]?.avgDistractorsCalled ?? 0).toFixed(2)} |`,
  )
  .join('\n')}`,
  )
  .join('\n')}

---

## Results by task complexity — THE KEY COMPARISON

${Object.entries(byComplexity)
  .map(
    ([complexity, agentResults]) => `
### ${complexity === 'long_chain' ? 'Long-chain tasks (5-8 tools)' : 'Standard tasks (1-4 tools)'}

| Agent | Success | Seq match | Avg calls | Markov acc |
|-------|---------|-----------|-----------|------------|
${['baseline', 'knn', 'markov_v1', 'markov_v2', 'combined_v2']
  .map(
    (type) =>
      `| ${type} | ${pct(agentResults[type]?.successRate ?? 0)} | ${pct(agentResults[type]?.avgSequenceMatchScore ?? 0)} | ${(agentResults[type]?.avgLlmCalls ?? 0).toFixed(2)} | ${pct(agentResults[type]?.avgMarkovAccuracy ?? 0)} |`,
  )
  .join('\n')}`,
  )
  .join('\n')}

**If Markov V2 lifts on long-chain smart home but not on standard or info retrieval — that's the niche.**

**If Markov V2 lifts nowhere even with all fixes — drop it from the product.**

---

## Distractor tool analysis

| Agent type | Avg distractors called | % of runs with ≥1 distractor |
|------------|----------------------|------------------------------|
${['baseline', 'knn', 'markov_v1', 'markov_v2', 'combined_v2']
  .map((type) => {
    const runs = allRuns.filter((r) => r.agentType === type);
    const withDistractors = runs.filter((r) => r.distractorToolsCalled > 0);
    return `| ${type} | ${(runs.reduce((s, r) => s + r.distractorToolsCalled, 0) / Math.max(1, runs.length)).toFixed(2)} | ${pct(withDistractors.length / Math.max(1, runs.length))} |`;
  })
  .join('\n')}

---

## Cost estimate

- Total input tokens: ${allRuns.reduce((s, r) => s + r.totalInputTokens, 0).toLocaleString()}
- Total output tokens: ${allRuns.reduce((s, r) => s + r.totalOutputTokens, 0).toLocaleString()}
- Claude Sonnet cost: ~$${((allRuns.reduce((s, r) => s + r.totalInputTokens, 0) / 1e6) * 3 + (allRuns.reduce((s, r) => s + r.totalOutputTokens, 0) / 1e6) * 15).toFixed(2)}
- Embedding cost: ~$${((allRuns.length * 150) / 1e6 * 0.02).toFixed(4)}

---

## Statistical notes

${allRuns.length / agentCount} tasks per agent type. ${allRuns.length / agentCount >= 50 ? 'Approaching' : 'Below'} minimum sample for significance testing. Run Fisher exact test on success/failure counts before citing externally.

## Decision tree

1. **If Markov V2 success > baseline by ≥5pp on long-chain tasks:** Ship it for structured domains.
2. **If Markov V2 ≈ baseline everywhere:** Drop Markov. Ship KNN only.
3. **If Markov V2 > V1 but < KNN everywhere:** Markov is a weak signal amplifier. Only include if Combined V2 > KNN alone.
`;

  await fs.writeFile(`experiment-v2-results-${runId}.md`, md);
  console.log(`\nReports written:`);
  console.log(`  experiment-v2-results-${runId}.json`);
  console.log(`  experiment-v2-results-${runId}.md`);
  console.log('\nSummary:');
  console.log('  Baseline:     ', pct(bl.successRate));
  console.log('  KNN:          ', pct(knn.successRate));
  console.log('  Markov V1:    ', pct(mv1.successRate), `(prediction acc: ${pct(mv1.avgMarkovAccuracy)})`);
  console.log('  Markov V2:    ', pct(mv2.successRate), `(prediction acc: ${pct(mv2.avgMarkovAccuracy)}, first-tool: ${pct(mv2.firstToolAccuracy)})`);
  console.log('  Combined V2:  ', pct(cv2.successRate));
}
