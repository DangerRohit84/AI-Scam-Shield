export type BuildStats = {
  jsGzipBytes?: number;
  cssGzipBytes?: number;
  responseBytes?: number;
};

export type BudgetResult = {
  ok: boolean;
  failures: string[];
};

export const BUDGETS: Readonly<{
  jsGzipBytes: number;
  cssGzipBytes: number;
  responseBytes: number;
}>;

export function checkBudgets(buildStats: BuildStats): BudgetResult;
