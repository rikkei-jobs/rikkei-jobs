import type { EvaluationContext, MentorEvaluationTask } from '../types';

export function formatEvaluationTaskContext(
  task: MentorEvaluationTask,
  context: EvaluationContext,
): string {
  if (context === 'INTERNSHIP') {
    return task.batchName || task.batchId || '—';
  }
  const trimmedName = task.roundName?.trim() ?? '';
  if (task.roundNo !== null && task.roundNo !== undefined && trimmedName) {
    const ownPrefixPattern = new RegExp(`^vòng\\s*${task.roundNo}(?:\\s*[:\\-–—]|\\s|$)`, 'i');
    if (ownPrefixPattern.test(trimmedName) || /^vòng\s+\d+\s*:/i.test(trimmedName)) {
      return trimmedName;
    }
    return `Vòng ${task.roundNo}: ${trimmedName}`;
  }
  if (trimmedName) {
    return trimmedName;
  }
  if (task.roundNo !== null && task.roundNo !== undefined) {
    return `Vòng ${task.roundNo}`;
  }
  if (task.interviewRoundId !== null && task.interviewRoundId !== undefined) {
    return `Vòng #${task.interviewRoundId}`;
  }
  return '—';
}

export function formatEvaluationDeadline(deadline?: string | null): string {
  if (!deadline || deadline.trim().length === 0) {
    return 'Chưa có hạn';
  }
  const trimmed = deadline.trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    return `${dateOnlyMatch[3]}/${dateOnlyMatch[2]}/${dateOnlyMatch[1]}`;
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return trimmed;
  }
  const parts = new Intl.DateTimeFormat('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Ho_Chi_Minh',
  }).formatToParts(parsed);
  const byType = new Map(parts.map((part) => [part.type, part.value] as const));
  const day = byType.get('day');
  const month = byType.get('month');
  const year = byType.get('year');
  const hour = byType.get('hour');
  const minute = byType.get('minute');
  if (day && month && year && hour && minute) {
    return `${day}/${month}/${year} ${hour}:${minute}`;
  }
  return trimmed;
}

export function formatMissingCriteriaMessage(descriptions: readonly string[]): string {
  const cleaned = descriptions
    .map((desc) =>
      desc
        .trim()
        .replace(/[.。…!?,;:]+$/u, '')
        .trim(),
    )
    .filter((desc) => desc.length > 0);
  if (cleaned.length === 0) {
    return '';
  }
  return `Vui lòng chấm điểm các tiêu chí còn thiếu trước khi gửi: ${cleaned.join('; ')}.`;
}
