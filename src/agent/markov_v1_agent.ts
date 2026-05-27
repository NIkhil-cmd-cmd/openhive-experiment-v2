import { runAgentLoop, type AgentRunResult, type PerTurnCallback } from './loop.js';
import { markovV1Predict, formatMarkovV1Hint } from '../hive/markov_v1.js';

export interface MarkovV1Result extends AgentRunResult {
  markovPredictions: number;
  markovCorrect: number;
}

export async function runMarkovV1Agent(taskDescription: string): Promise<MarkovV1Result> {
  let markovPredictions = 0;

  const perTurn: PerTurnCallback = async (toolsSoFar) => {
    if (toolsSoFar.length === 0) return '';
    const lastTool = toolsSoFar[toolsSoFar.length - 1];
    const predictions = await markovV1Predict({ prev_tool: lastTool });
    if (predictions.length === 0) return '';
    markovPredictions++;
    return formatMarkovV1Hint(predictions);
  };

  const result = await runAgentLoop(
    taskDescription,
    'When you see routing hints about likely next tools, use them as guidance — they are based on historical patterns.',
    10,
    perTurn,
  );

  let markovCorrect = 0;
  for (let i = 0; i < result.toolSequence.length - 1; i++) {
    const predictions = await markovV1Predict({ prev_tool: result.toolSequence[i] });
    if (predictions.length > 0 && predictions[0].next_tool === result.toolSequence[i + 1]) {
      markovCorrect++;
    }
  }

  return { ...result, markovPredictions, markovCorrect };
}
