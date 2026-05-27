import { pool } from '../db/client.js';

export interface MarkovPrediction {
  next_tool: string;
  probability: number;
  count: number;
}

export async function markovV1Predict({
  prev_tool,
  tenant_id = 'experiment',
  namespace = 'global',
  topN = 3,
}: {
  prev_tool: string;
  tenant_id?: string;
  namespace?: string;
  topN?: number;
}): Promise<MarkovPrediction[]> {
  const result = await pool.query<{ next_tool: string; count: string; total: string }>(
    `
    WITH tc AS (
      SELECT next_tool, count,
             SUM(count) OVER () AS total
      FROM markov_v1_transitions
      WHERE tenant_id = $1 AND namespace = $2 AND prev_tool = $3
    )
    SELECT next_tool, count, total FROM tc ORDER BY count DESC LIMIT $4
    `,
    [tenant_id, namespace, prev_tool, topN],
  );

  return result.rows.map((r) => ({
    next_tool: r.next_tool,
    count: parseInt(r.count, 10),
    probability: parseInt(r.count, 10) / parseInt(r.total, 10),
  }));
}

export function formatMarkovV1Hint(predictions: MarkovPrediction[]): string {
  if (predictions.length === 0) return '';
  const hints = predictions
    .map((p) => `${p.next_tool} (${(p.probability * 100).toFixed(0)}%)`)
    .join(', ');
  return `Based on past executions, the likely next tool is: ${hints}`;
}
