export type RunBudgets = {
  steps: number;
  planSteps: number;
  toolCalls: number;
  verifyRetries: number;
};

export const DEFAULT_BUDGETS: RunBudgets = {
  steps: 30,
  planSteps: 12,
  toolCalls: 150,
  verifyRetries: 2,
};

export function resolveBudgets(input?: Partial<RunBudgets>): RunBudgets {
  const next = { ...DEFAULT_BUDGETS, ...input };
  next.steps = clamp(next.steps, 1, 200);
  next.planSteps = clamp(next.planSteps, 1, 40);
  next.toolCalls = clamp(next.toolCalls, 1, 1000);
  next.verifyRetries = clamp(next.verifyRetries, 0, 5);
  return next;
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.floor(value)));
}
