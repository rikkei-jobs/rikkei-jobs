export type SkillProficiencyLevel = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED' | 'EXPERT';

export const SKILL_LEVEL_LABELS: Readonly<Record<SkillProficiencyLevel, string>> = {
  BASIC: 'Cơ bản',
  INTERMEDIATE: 'Khá',
  ADVANCED: 'Tốt',
  EXPERT: 'Xuất sắc',
};

export function getSkillLevelLabel(level?: string | null): string {
  if (typeof level !== 'string') {
    return 'Không xác định';
  }
  const normalized = level.trim().toUpperCase();
  if (normalized in SKILL_LEVEL_LABELS) {
    return SKILL_LEVEL_LABELS[normalized as SkillProficiencyLevel];
  }
  return 'Không xác định';
}

export const formatSkillScore = (score: number): string =>
  Number.isInteger(score) ? String(score) : score.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
