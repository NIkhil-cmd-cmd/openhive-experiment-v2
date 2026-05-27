import { v4 as uuidv4 } from 'uuid';
import { pool } from '../db/client.js';
import { OpenAIEmbedder } from '../embeddings/openai.js';
import { seedHive } from '../db/seed.js';
import { getTasksForBenchmark } from '../tasks/index.js';
import { runBaselineAgent } from '../agent/baseline.js';
import { runKnnAgent } from '../agent/knn_agent.js';
import { runMarkovV1Agent } from '../agent/markov_v1_agent.js';
import { runMarkovV2Agent } from '../agent/markov_v2_agent.js';
import { runCombinedV2Agent } from '../agent/combined_v2_agent.js';
import {
  evaluateSuccess,
  sequenceMatchScore,
  orderPreservationScore,
  aggregateMetrics,
  type RunMetrics,
} from './metrics.js';
import { generateReport } from './report.js';
import type { Task } from '../tasks/index.js';

const runId = process.env.EXPERIMENT_RUN_ID || uuidv4();

const AGENT_TYPES = ['baseline', 'knn', 'markov_v1', 'markov_v2', 'combined_v2'] as const;
type AgentType = (typeof AGENT_TYPES)[number];

function getEmbedder(): OpenAIEmbedder {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) throw new Error('OPENAI_API_KEY is required');
  return new OpenAIEmbedder(apiKey);
}

async function preFlightCheck(embedder: OpenAIEmbedder) {
  const result = await pool.query('SELECT COUNT(*) as count FROM hive_traces');
  const count = parseInt(result.rows[0].count, 10);
  if (count < 100) {
    console.log(`Hive has only ${count} traces. Seeding...`);
    await seedHive(embedder);
  } else {
    console.log(`Pre-flight OK: hive has ${count} traces.`);
  }
}

async function runTask(task: Task, agentType: AgentType, embedder: OpenAIEmbedder): Promise<RunMetrics> {
  let result: any;
  let knnHit: boolean | undefined;
  let markovAccuracy: number | undefined;
  let markovHintsInjected: number | undefined;
  let markovHintsGated: number | undefined;
  let firstToolCorrect: boolean | undefined;

  try {
    switch (agentType) {
      case 'baseline':
        result = await runBaselineAgent(task.description);
        break;
      case 'knn': {
        const knnResult = await runKnnAgent(
          task.description,
          embedder,
          parseInt(process.env.K_NEAREST ?? '5', 10),
        );
        result = knnResult;
        knnHit = knnResult.knnHit;
        break;
      }
      case 'markov_v1': {
        const mv1 = await runMarkovV1Agent(task.description);
        result = mv1;
        markovAccuracy =
          mv1.markovPredictions > 0 ? mv1.markovCorrect / mv1.markovPredictions : 0;
        markovHintsInjected = mv1.markovPredictions;
        markovHintsGated = 0;
        break;
      }
      case 'markov_v2': {
        const mv2 = await runMarkovV2Agent(task.description, task.domain, embedder);
        result = mv2;
        markovAccuracy =
          mv2.markovPredictions > 0 ? mv2.markovCorrect / mv2.markovPredictions : 0;
        markovHintsInjected = mv2.markovPredictions;
        markovHintsGated = mv2.markovHintsGated;
        firstToolCorrect = mv2.firstToolCorrect;
        break;
      }
      case 'combined_v2': {
        const cv2 = await runCombinedV2Agent(task.description, task.domain, embedder);
        result = cv2;
        knnHit = cv2.knnHit;
        markovAccuracy =
          cv2.markovPredictions > 0 ? cv2.markovCorrect / cv2.markovPredictions : 0;
        markovHintsInjected = cv2.markovPredictions;
        markovHintsGated = cv2.markovHintsGated;
        firstToolCorrect = cv2.firstToolCorrect;
        break;
      }
    }
  } catch (err) {
    console.error(`Task ${task.id} / ${agentType} failed:`, err);
    return {
      agentType,
      taskId: task.id,
      taskDomain: task.domain,
      taskComplexity: task.complexity,
      success: false,
      toolSequence: [],
      expectedSequence: task.expectedSequence,
      sequenceMatchScore: 0,
      orderPreservationScore: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      llmCalls: 0,
      latencyMs: 0,
      distractorToolsCalled: 0,
    };
  }

  const seqMatch = sequenceMatchScore(result.toolSequence, task.expectedSequence);
  const orderScore = orderPreservationScore(result.toolSequence, task.expectedSequence);
  const success = evaluateSuccess(result.toolSequence, task);

  await pool.query(
    `
    INSERT INTO experiment_runs (
      run_id, agent_type, task_id, task_domain, task_description, task_complexity,
      tool_sequence, expected_sequence, outcome, total_tokens, llm_calls,
      latency_ms, knn_hit, markov_accuracy, markov_hints_injected, markov_hints_gated,
      first_tool_correct, distractor_tools_called
    ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
    `,
    [
      runId,
      agentType,
      task.id,
      task.domain,
      task.description,
      task.complexity,
      result.toolSequence,
      task.expectedSequence,
      success ? 'success' : 'failure',
      result.totalInputTokens + result.totalOutputTokens,
      result.llmCalls,
      result.latencyMs,
      knnHit ?? false,
      markovAccuracy ?? 0,
      markovHintsInjected ?? 0,
      markovHintsGated ?? 0,
      firstToolCorrect ?? false,
      result.distractorToolsCalled ?? 0,
    ],
  );

  return {
    agentType,
    taskId: task.id,
    taskDomain: task.domain,
    taskComplexity: task.complexity,
    success,
    toolSequence: result.toolSequence,
    expectedSequence: task.expectedSequence,
    sequenceMatchScore: seqMatch,
    orderPreservationScore: orderScore,
    totalInputTokens: result.totalInputTokens,
    totalOutputTokens: result.totalOutputTokens,
    llmCalls: result.llmCalls,
    latencyMs: result.latencyMs,
    knnHit,
    markovAccuracy,
    markovHintsInjected,
    markovHintsGated,
    firstToolCorrect,
    distractorToolsCalled: result.distractorToolsCalled ?? 0,
  };
}

export async function runBenchmark() {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY is required');
  }

  const embedder = getEmbedder();
  await preFlightCheck(embedder);

  const tasks = getTasksForBenchmark();
  console.log(`\nStarting V2 benchmark run ${runId}`);
  console.log(
    `Tasks: ${tasks.length} | Agent types: ${AGENT_TYPES.length} | Total runs: ${tasks.length * AGENT_TYPES.length}\n`,
  );

  const allRuns: RunMetrics[] = [];

  for (const task of tasks) {
    for (const agentType of AGENT_TYPES) {
      process.stdout.write(`  ${task.id} [${task.complexity}] / ${agentType}... `);
      const metrics = await runTask(task, agentType, embedder);
      allRuns.push(metrics);
      const distractorNote =
        metrics.distractorToolsCalled > 0 ? ` ⚠${metrics.distractorToolsCalled} distractors` : '';
      process.stdout.write(
        `${metrics.success ? '✓' : '✗'} (${metrics.llmCalls} calls, ${metrics.totalInputTokens} tokens${distractorNote})\n`,
      );
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }

  const byAgent = Object.fromEntries(
    AGENT_TYPES.map((type) => [
      type,
      aggregateMetrics(allRuns.filter((r) => r.agentType === type)),
    ]),
  );

  const domains = ['smart_home', 'scheduling', 'info_retrieval'] as const;
  const byDomain = Object.fromEntries(
    domains.map((domain) => [
      domain,
      Object.fromEntries(
        AGENT_TYPES.map((type) => [
          type,
          aggregateMetrics(
            allRuns.filter((r) => r.taskDomain === domain && r.agentType === type),
          ),
        ]),
      ),
    ]),
  );

  const complexities = ['standard', 'long_chain'] as const;
  const byComplexity = Object.fromEntries(
    complexities.map((c) => [
      c,
      Object.fromEntries(
        AGENT_TYPES.map((type) => [
          type,
          aggregateMetrics(allRuns.filter((r) => r.taskComplexity === c && r.agentType === type)),
        ]),
      ),
    ]),
  );

  await generateReport({ runId, allRuns, byAgent, byDomain, byComplexity });
}
