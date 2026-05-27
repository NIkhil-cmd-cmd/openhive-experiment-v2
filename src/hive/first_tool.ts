import { pool } from '../db/client.js';
import type { EmbeddingAdapter } from '../embeddings/adapter.js';

export interface FirstToolPrediction {
  first_tool: string;
  probability: number;
  total_count: number;
}

export async function predictFirstTool({
  taskDescription,
  domain,
  embedder,
  tenant_id = 'experiment',
  topK = 10,
}: {
  taskDescription: string;
  domain: string;
  embedder: EmbeddingAdapter;
  tenant_id?: string;
  topK?: number;
}): Promise<FirstToolPrediction[]> {
  const embedding = await embedder.embed(taskDescription);
  const embeddingStr = `[${embedding.join(',')}]`;

  const result = await pool.query<{ first_tool: string; count: string }>(
    `
    SELECT first_tool, SUM(count) as count
    FROM (
      SELECT first_tool, count
      FROM first_tool_predictions
      WHERE tenant_id = $1 AND domain = $2
      ORDER BY cluster_embedding <=> $3::vector
      LIMIT $4
    ) nearest
    GROUP BY first_tool
    ORDER BY count DESC
    `,
    [tenant_id, domain, embeddingStr, topK],
  );

  const totalCount = result.rows.reduce((s, r) => s + parseInt(r.count, 10), 0);
  if (totalCount === 0) return [];

  return result.rows.map((r) => ({
    first_tool: r.first_tool,
    probability: parseInt(r.count, 10) / totalCount,
    total_count: parseInt(r.count, 10),
  }));
}

export function formatFirstToolHint(
  predictions: FirstToolPrediction[],
  confidenceThreshold: number = 0.6,
): { hint: string; gated: boolean } {
  if (predictions.length === 0) return { hint: '', gated: false };

  if (predictions[0].probability < confidenceThreshold) {
    return { hint: '', gated: true };
  }

  const hints = predictions
    .map((p) => `${p.first_tool} (${(p.probability * 100).toFixed(0)}%)`)
    .join(', ');
  return {
    hint: `Based on similar past tasks, you should start with: ${hints}`,
    gated: false,
  };
}
