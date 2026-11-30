export type SkillComparisonFlag = 'OVER' | 'UNDER' | 'MATCH' | null;

export interface SkillComparisonItem {
  readonly skillId: number;
  readonly skill: string | null;
  readonly measured: number | null;
  readonly self: number | null;
  readonly gap: number | null;
  readonly flag: SkillComparisonFlag;
}