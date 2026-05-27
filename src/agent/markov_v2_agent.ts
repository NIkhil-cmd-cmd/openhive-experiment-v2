import { runAgentLoop, type AgentRunResult, type PerTurnCallback } from './loop.js';
import { markovV2Predict, formatMarkovV2Hint } from '../hive/markov_v2.js';
import { predictFirstTool, formatFirstToolHint } from '../hive/first_tool.js';
import type { EmbeddingAdapter } from '../embeddings/adapter.js';

export interface MarkovV2Result extends AgentRunResult {
  markovPredictions: number;
  markovCorrect: number;
  markovHintsGated: number;
  firstToolCorrect: boolean;
  markovOrder2Used: number;
}

export async function runMarkovV2Agent(
  taskDescription: string,
  domain: string,
  embedder: EmbeddingAdapter,
): Promise<MarkovV2Result> {
  let markovPredictions = 0;
  let markovCorrect = 0;
  let markovHintsGated = 0;
  let firstToolCorrect = false;
  let markovOrder2Used = 0;

  const confidenceThreshold = parseFloat(process.env.MARKOV_CONFIDENCE_THRESHOLD ?? '0.6');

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
    if (predictions[0].order === 2) markovOrder2Used++;

    const { hint, gated } = formatMarkovV2Hint(predictions, confidenceThreshold);
    if (gated) {
      markovHintsGated++;
      return '';
    }
    return hint;
  };

  const initialPrompt = [
    'When you see routing hints about likely next tools, use them as guidance — they are based on historical patterns in this domain.',
    firstToolHint,
  ]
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
    markovPredictions,
    markovCorrect,
    markovHintsGated,
    firstToolCorrect,
    markovOrder2Used,
  };
}
