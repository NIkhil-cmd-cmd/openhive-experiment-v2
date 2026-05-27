import { pool } from '../db/client.js';

export interface MarkovPrediction {
  next_tool: string;
  probability: number;
  count: number;
  order: 1 | 2;
}

export async function markovV2Predict({
  prev_tools,
  domain,
  tenant_id = 'experiment',
  topN = 3,
}: {
  prev_tools: string[];
  domain: string;
  tenant_id?: string;
  topN?: number;
}): Promise<MarkovPrediction[]> {
  if (prev_tools.length >= 2) {
    const prev1 = prev_tools[prev_tools.length - 2];
    const prev2 = prev_tools[prev_tools.length - 1];

    const bigram = await pool.query<{ next_tool: string; count: string; total: string }>(
      `
      WITH tc AS (
        SELECT next_tool, count,
               SUM(count) OVER () AS total
        FROM markov_v2_bigram
        WHERE tenant_id = $1 AND domain = $2 AND prev_tool_1 = $3 AND prev_tool_2 = $4
      )
      SELECT next_tool, count, total FROM tc ORDER BY count DESC LIMIT $5
      `,
      [tenant_id, domain, prev1, prev2, topN],
    );

    if (bigram.rows.length > 0) {
      return bigram.rows.map((r) => ({
        next_tool: r.next_tool,
        count: parseInt(r.count, 10),
        probability: parseInt(r.count, 10) / parseInt(r.total, 10),
        order: 2 as const,
      }));
    }
  }

  const prevTool = prev_tools[prev_tools.length - 1];
  const unigram = await pool.query<{ next_tool: string; count: string; total: string }>(
    `
    WITH tc AS (
      SELECT next_tool, count,
             SUM(count) OVER () AS total
      FROM markov_v2_transitions
      WHERE tenant_id = $1 AND domain = $2 AND prev_tool = $3
    )
    SELECT next_tool, count, total FROM tc ORDER BY count DESC LIMIT $4
    `,
    [tenant_id, domain, prevTool, topN],
  );

  return unigram.rows.map((r) => ({
    next_tool: r.next_tool,
    count: parseInt(r.count, 10),
    probability: parseInt(r.count, 10) / parseInt(r.total, 10),
    order: 1 as const,
  }));
}

export function formatMarkovV2Hint(
  predictions: MarkovPrediction[],
  confidenceThreshold: number = 0.6,
): { hint: string; gated: boolean } {
  if (predictions.length === 0) return { hint: '', gated: false };

  const topProb = predictions[0].probability;
  if (topProb < confidenceThreshold) {
    return { hint: '', gated: true };
  }

  const hints = predictions
    .map((p) => `${p.next_tool} (${(p.probability * 100).toFixed(0)}%)`)
    .join(', ');
  return {
    hint: `Based on past executions in this domain, the likely next tool is: ${hints}`,
    gated: false,
  };
}
