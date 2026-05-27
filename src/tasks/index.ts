export interface Task {
  id: string;
  domain: 'smart_home' | 'scheduling' | 'info_retrieval';
  complexity: 'standard' | 'long_chain';
  description: string;
  expectedSequence: string[];
  successThreshold: number;
}

export { smartHomeTasks } from './smart_home.js';
export { schedulingTasks } from './scheduling.js';
export { infoRetrievalTasks } from './info_retrieval.js';

import { smartHomeTasks } from './smart_home.js';
import { schedulingTasks } from './scheduling.js';
import { infoRetrievalTasks } from './info_retrieval.js';

export const allTasks: Task[] = [
  ...smartHomeTasks,
  ...schedulingTasks,
  ...infoRetrievalTasks,
];

export function getTasksForBenchmark(tasksPerDomain?: number): Task[] {
  const limit = tasksPerDomain ?? parseInt(process.env.TASKS_PER_DOMAIN ?? '12', 10);
  if (limit >= 30) return allTasks;

  const standardN = parseInt(process.env.STANDARD_TASKS_PER_DOMAIN ?? '8', 10);
  const longChainM = parseInt(process.env.LONG_CHAIN_TASKS_PER_DOMAIN ?? '4', 10);

  function selectFromDomain(tasks: Task[]): Task[] {
    const standard = tasks.filter((t) => t.complexity === 'standard').slice(0, standardN);
    const longChain = tasks.filter((t) => t.complexity === 'long_chain').slice(0, longChainM);
    return [...standard, ...longChain];
  }

  return [
    ...selectFromDomain(smartHomeTasks),
    ...selectFromDomain(schedulingTasks),
    ...selectFromDomain(infoRetrievalTasks),
  ];
}
