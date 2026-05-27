import { pool } from './client.js';
import type { EmbeddingAdapter } from '../embeddings/adapter.js';
import { allTasks } from '../tasks/index.js';
import { ingestTrace } from '../hive/ingest.js';
import { getParaphrases } from './paraphrases.js';
import type { Task } from '../tasks/index.js';

export async function seedHive(
  embedder: EmbeddingAdapter,
  tracesPerTask: number = parseInt(process.env.SEED_TRACES_PER_TASK ?? '6', 10),
) {
  console.log(`Seeding hive with up to ${allTasks.length * tracesPerTask} traces...`);

  let seeded = 0;
  for (const task of allTasks) {
    const variants = getParaphrases(task.id, task.description);
    const descriptions = [task.description, ...variants].slice(0, tracesPerTask);

    for (const desc of descriptions) {
      const latencyVariation = Math.floor(Math.random() * 400);
      const tokenVariation = Math.floor(Math.random() * 200);

      await ingestTrace({
        tenant_id: 'experiment',
        namespace: 'global',
        domain: task.domain,
        task_description: desc,
        tool_sequence: task.expectedSequence,
        outcome: 'success',
        total_tokens: 300 + tokenVariation,
        latency_ms: 800 + latencyVariation,
        embedder,
      });
      seeded++;
    }

    await seedMarkovV1(task.expectedSequence);
    await seedMarkovV2(task.domain, task.expectedSequence);
    await seedFirstTool(task, embedder);
  }

  console.log(`Seeded ${seeded} traces.`);
  return seeded;
}

async function seedMarkovV1(sequence: string[]) {
  for (let i = 0; i < sequence.length - 1; i++) {
    await pool.query(
      `
      INSERT INTO markov_v1_transitions (tenant_id, namespace, prev_tool, next_tool, count)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (tenant_id, namespace, prev_tool, next_tool)
      DO UPDATE SET count = markov_v1_transitions.count + EXCLUDED.count
      `,
      ['experiment', 'global', sequence[i], sequence[i + 1], 3],
    );
  }
}

async function seedMarkovV2(domain: string, sequence: string[]) {
  for (let i = 0; i < sequence.length - 1; i++) {
    await pool.query(
      `
      INSERT INTO markov_v2_transitions (tenant_id, domain, prev_tool, next_tool, count)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (tenant_id, domain, prev_tool, next_tool)
      DO UPDATE SET count = markov_v2_transitions.count + EXCLUDED.count
      `,
      ['experiment', domain, sequence[i], sequence[i + 1], 3],
    );
  }

  for (let i = 0; i < sequence.length - 2; i++) {
    await pool.query(
      `
      INSERT INTO markov_v2_bigram (tenant_id, domain, prev_tool_1, prev_tool_2, next_tool, count)
      VALUES ($1, $2, $3, $4, $5, $6)
      ON CONFLICT (tenant_id, domain, prev_tool_1, prev_tool_2, next_tool)
      DO UPDATE SET count = markov_v2_bigram.count + EXCLUDED.count
      `,
      ['experiment', domain, sequence[i], sequence[i + 1], sequence[i + 2], 3],
    );
  }
}

async function seedFirstTool(task: Task, embedder: EmbeddingAdapter) {
  const embedding = await embedder.embed(task.description);
  const embeddingStr = `[${embedding.join(',')}]`;
  const firstTool = task.expectedSequence[0];

  await pool.query(
    `
    INSERT INTO first_tool_predictions (tenant_id, domain, first_tool, count, cluster_embedding)
    VALUES ($1, $2, $3, $4, $5::vector)
    `,
    ['experiment', task.domain, firstTool, 3, embeddingStr],
  );
}

export async function clearHive() {
  await pool.query(`
    TRUNCATE hive_traces, markov_v1_transitions, markov_v2_transitions,
             markov_v2_bigram, first_tool_predictions RESTART IDENTITY
  `);
}
