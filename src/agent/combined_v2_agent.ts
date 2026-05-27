import { runAgentLoop, type AgentRunResult, type PerTurnCallback } from './loop.js';
import { knnRetrieve, formatHiveContext } from '../hive/knn.js';
import { markovV2Predict, formatMarkovV2Hint } from '../hive/markov_v2.js';
import { predictFirstTool, formatFirstToolHint } from '../hive/first_tool.js';
import type { EmbeddingAdapter } from '../embeddings/adapter.js';

export interface CombinedV2Result extends AgentRunResult {
  knnHit: boolean;
  retrievedTraces: number;
  markovPredictions: number;
  markovCorrect: number;
  markovHintsGated: number;
  firstToolCorrect: boolean;
}

export async function runCombinedV2Agent(
  taskDescription: string,
  domain: string,
  embedder: EmbeddingAdapter,
  k: number = 5,
): Promise<CombinedV2Result> {
  let markovPredictions = 0;
  let markovCorrect = 0;
  let markovHintsGated = 0;
  let firstToolCorrect = false;

  const confidenceThreshold = parseFloat(process.env.MARKOV_CONFIDENCE_THRESHOLD ?? '0.6');

  const traces = await knnRetrieve({ query: taskDescription, embedder, k });
  const hiveContext = formatHiveContext(
    traces,
    parseInt(process.env.MAX_INJECTED_TOKENS ?? '400', 10),
  );
  const knnHit = traces.length > 0 && traces[0].similarity > 0.75;

  const firstToolPreds = await predictFirstTool({ taskDescription, domain, embedder });
  const { hint: firstToolHint, gated: firstToolGated } = formatFirstToolHint(
    firstToolPreds,
    confidenceThreshold,
  );
  if (firstToolGated) markovHintsGated++;

  const perTurn: PerTurnCallback = async (toolsSoFar) => {
    if (toolsSoFar.length === 1 && firstToolPreds.length > 0) {
      firstToolCorrect = firstToolPreds[0].first_tool === toolsSoFar[0];
    }

    if (toolsSoFar.length === 0) return '';

    const predictions = await markovV2Predict({ prev_tools: toolsSoFar, domain });
    if (predictions.length === 0) return '';

    markovPredictions++;
    const { hint, gated } = formatMarkovV2Hint(predictions, confidenceThreshold);
    if (gated) {
      markovHintsGated++;
      return '';
    }
    return hint;
  };

  const initialPrompt = [hiveContext, firstToolHint, 'When you see routing hints, use them as guidance.']
    .filter(Boolean)
    .join('\n\n');

  const result = await runAgentLoop(taskDescription, initialPrompt, 10, perTurn);

  for (let i = 0; i < result.toolSequence.length - 1; i++) {
    const preds = await markovV2Predict({
      prev_tools: result.toolSequence.slice(0, i + 1),
      domain,
    });
    if (preds.length > 0 && preds[0].next_tool === result.toolSequence[i + 1]) {
      markovCorrect++;
    }
  }

  return {
    ...result,
    knnHit,
    retrievedTraces: traces.length,
    markovPredictions,
    markovCorrect,
    markovHintsGated,
    firstToolCorrect,
  };
}
