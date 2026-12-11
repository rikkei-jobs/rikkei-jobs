const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function isValidIsoCalendarDate(iso: string): boolean {
  const match = ISO_DATE_PATTERN.exec(iso);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  // Validate against UTC calendar arithmetic so host DST shifts cannot alter calendar validity.
  const check = new Date(Date.UTC(year, month - 1, day));
  check.setUTCFullYear(year);
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

export function formatLocalIsoDate(date: Date = new Date()): string {
  return `${String(date.getFullYear()).padStart(4, '0')}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function formatUtcIsoDate(date: Date = new Date()): string {
  return `${String(date.getUTCFullYear()).padStart(4, '0')}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
}

/**
 * Returns the earlier of local today and UTC today (YYYY-MM-DD).
 * Because the backend validates @Past against its UTC clock, dates >= this cutoff
 * can be rejected by the server between 00:00 and 07:00 UTC+7.
 */
export function getEffectiveMaxPastDateIso(now: Date = new Date()): string {
  const localTodayIso = formatLocalIsoDate(now);
  const utcTodayIso = formatUtcIsoDate(now);
  return localTodayIso < utcTodayIso ? localTodayIso : utcTodayIso;
}

export function formatDisplayDate(
  iso: string | null | undefined,
  emptyFallback = 'Chưa cập nhật',
): string {
  if (!iso) {
    return emptyFallback;
  }
  const trimmed = iso.trim();
  if (trimmed.length === 0) {
    return emptyFallback;
  }

  const dateOnlyMatch = ISO_DATE_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    // Reject invalid calendar dates like 2025-02-29 immediately instead of letting Date roll over.
    if (!isValidIsoCalendarDate(trimmed)) {
      return trimmed;
    }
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
    timeZone: 'Asia/Ho_Chi_Minh',
  }).formatToParts(parsed);
  const byType = new Map(parts.map((part) => [part.type, part.value] as const));
  const day = byType.get('day');
  const month = byType.get('month');
  const year = byType.get('year');
  if (day && month && year) {
    return `${day}/${month}/${year}`;
  }
  return trimmed;
}

export function formatDisplayDateRange(
  start: string | null | undefined,
  end: string | null | undefined,
  ongoingLabel = 'Hiện tại',
): string | null {
  const startTrimmed = start?.trim() ?? '';
  const endTrimmed = end?.trim() ?? '';
  if (!startTrimmed && !endTrimmed) {
    return null;
  }
  const startLabel = startTrimmed ? formatDisplayDate(startTrimmed, '—') : '—';
  const endLabel = endTrimmed ? formatDisplayDate(endTrimmed, ongoingLabel) : ongoingLabel;
  return `${startLabel} – ${endLabel}`;
}
