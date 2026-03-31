import type { BusinessStageName } from './types';

export const STAGE_BOUNDS: { stage: BusinessStageName; min: number; max: number }[] = [
  { stage: 'idea', min: 0, max: 20 },
  { stage: 'validation', min: 21, max: 40 },
  { stage: 'early_revenue', min: 41, max: 60 },
  { stage: 'growth', min: 61, max: 80 },
];

export function getStageFromScore(score: number): BusinessStageName {
  if (score <= 20) return 'idea';
  if (score <= 40) return 'validation';
  if (score <= 60) return 'early_revenue';
  return 'growth';
}

export function calculateTotalScore(answers: { value: unknown; max_score: number }[]): number {
  return answers.reduce((sum, a) => {
    const v = Number(a.value);
    return sum + (Number.isFinite(v) ? Math.min(Math.max(0, v), a.max_score) : 0);
  }, 0);
}
