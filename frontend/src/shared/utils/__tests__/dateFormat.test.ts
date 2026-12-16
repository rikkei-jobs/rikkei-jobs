import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  formatDisplayDate,
  formatDisplayDateRange,
  formatLocalIsoDate,
  formatUtcIsoDate,
  getEffectiveMaxPastDateIso,
  isValidIsoCalendarDate,
} from '../dateFormat';

describe('dateFormat utilities', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('isValidIsoCalendarDate', () => {
    it('accepts valid YYYY-MM-DD calendar dates including leap-day 2024-02-29', () => {
      expect(isValidIsoCalendarDate('2026-12-08')).toBe(true);
      expect(isValidIsoCalendarDate('2024-02-29')).toBe(true);
      expect(isValidIsoCalendarDate('2003-04-12')).toBe(true);
    });

    it('rejects non-existent calendar dates and non-ISO strings', () => {
      expect(isValidIsoCalendarDate('2025-02-29')).toBe(false);
      expect(isValidIsoCalendarDate('2026-13-01')).toBe(false);
      expect(isValidIsoCalendarDate('2026-04-31')).toBe(false);
      expect(isValidIsoCalendarDate('2026-00-10')).toBe(false);
      expect(isValidIsoCalendarDate('2026-12-8')).toBe(false);
      expect(isValidIsoCalendarDate('2026-12-08T10:00:00Z')).toBe(false);
      expect(isValidIsoCalendarDate('')).toBe(false);
      expect(isValidIsoCalendarDate('not-a-date')).toBe(false);
    });
  });

  describe('formatLocalIsoDate and formatUtcIsoDate', () => {
    it('formats UTC and local components with zero-padded month and day', () => {
      const sample = new Date('2026-01-05T18:30:00.000Z');
      expect(formatUtcIsoDate(sample)).toBe('2026-01-05');

      const localStub = {
        getFullYear: () => 2026,
        getMonth: () => 0,
        getDate: () => 6,
      } as unknown as Date;
      expect(formatLocalIsoDate(localStub)).toBe('2026-01-06');
    });
  });

  describe('getEffectiveMaxPastDateIso', () => {
    it('uses UTC date 2026-12-07 at 2026-12-08T01:00:00+07:00 regardless of host timezone', () => {
      const at0100Vn = new Date('2026-12-08T01:00:00+07:00');
      expect(at0100Vn.toISOString()).toBe('2026-12-07T18:00:00.000Z');
      // Whether host OS is UTC+7 (local=2026-12-08) or UTC (local=2026-12-07),
      // min(localTodayIso, utcTodayIso) must be '2026-12-07'.
      expect(getEffectiveMaxPastDateIso(at0100Vn)).toBe('2026-12-07');
    });

    it('returns 2026-12-08 at 2026-12-08T12:00:00+07:00 when local is UTC+7 or UTC', () => {
      const at1200Vn = new Date('2026-12-08T12:00:00+07:00');
      expect(at1200Vn.toISOString()).toBe('2026-12-08T05:00:00.000Z');
      expect(getEffectiveMaxPastDateIso(at1200Vn)).toBe('2026-12-08');
    });

    it('always returns the earlier of localTodayIso and utcTodayIso across all TZ offsets', () => {
      // Case 1: local > utc (e.g. UTC+7 at 01:00 -> local 2026-12-08, UTC 2026-12-07)
      const localAheadDate = new Date('2026-12-07T18:00:00.000Z');
      vi.spyOn(localAheadDate, 'getFullYear').mockReturnValue(2026);
      vi.spyOn(localAheadDate, 'getMonth').mockReturnValue(11);
      vi.spyOn(localAheadDate, 'getDate').mockReturnValue(8);
      expect(getEffectiveMaxPastDateIso(localAheadDate)).toBe('2026-12-07');

      // Case 2: local < utc (e.g. UTC-5 at 20:00 -> local 2026-12-07, UTC 2026-12-08)
      const localBehindDate = new Date('2026-12-08T01:00:00.000Z');
      vi.spyOn(localBehindDate, 'getFullYear').mockReturnValue(2026);
      vi.spyOn(localBehindDate, 'getMonth').mockReturnValue(11);
      vi.spyOn(localBehindDate, 'getDate').mockReturnValue(7);
      expect(getEffectiveMaxPastDateIso(localBehindDate)).toBe('2026-12-07');

      // Case 3: local === utc
      const sameDayDate = new Date('2026-12-08T05:00:00.000Z');
      vi.spyOn(sameDayDate, 'getFullYear').mockReturnValue(2026);
      vi.spyOn(sameDayDate, 'getMonth').mockReturnValue(11);
      vi.spyOn(sameDayDate, 'getDate').mockReturnValue(8);
      expect(getEffectiveMaxPastDateIso(sameDayDate)).toBe('2026-12-08');
    });
  });

  describe('formatDisplayDate', () => {
    it('returns fallback for null, undefined, or whitespace-only values', () => {
      expect(formatDisplayDate(null)).toBe('Chưa cập nhật');
      expect(formatDisplayDate(undefined)).toBe('Chưa cập nhật');
      expect(formatDisplayDate('')).toBe('Chưa cập nhật');
      expect(formatDisplayDate('   ')).toBe('Chưa cập nhật');
      expect(formatDisplayDate(null, '—')).toBe('—');
    });

    it('formats valid YYYY-MM-DD dates as dd/MM/yyyy without timezone day shifts', () => {
      expect(formatDisplayDate('2003-04-12')).toBe('12/04/2003');
      expect(formatDisplayDate('2026-12-08')).toBe('08/12/2026');
      expect(formatDisplayDate('2024-02-29')).toBe('29/02/2024');
    });

    it('returns invalid calendar YYYY-MM-DD strings verbatim without Date rollover', () => {
      expect(formatDisplayDate('2025-02-29')).toBe('2025-02-29');
      expect(formatDisplayDate('2026-13-01')).toBe('2026-13-01');
      expect(formatDisplayDate('2026-04-31')).toBe('2026-04-31');
    });

    it('formats full ISO timestamps in Asia/Ho_Chi_Minh as dd/MM/yyyy', () => {
      expect(formatDisplayDate('2026-12-07T18:00:00Z')).toBe('08/12/2026');
      expect(formatDisplayDate('2026-12-08T05:00:00+07:00')).toBe('08/12/2026');
    });

    it('returns invalid non-empty strings verbatim', () => {
      expect(formatDisplayDate('không hợp lệ')).toBe('không hợp lệ');
    });
  });

  describe('formatDisplayDateRange', () => {
    it('returns null when both start and end are missing or blank', () => {
      expect(formatDisplayDateRange(null, null)).toBeNull();
      expect(formatDisplayDateRange(undefined, '')).toBeNull();
      expect(formatDisplayDateRange('  ', null)).toBeNull();
    });

    it('formats start and end dates in dd/MM/yyyy with ongoing fallback', () => {
      expect(formatDisplayDateRange('2021-09-01', '2025-06-30')).toBe('01/09/2021 – 30/06/2025');
      expect(formatDisplayDateRange('2021-09-01', null)).toBe('01/09/2021 – Hiện tại');
      expect(formatDisplayDateRange('2021-09-01', undefined, 'hiện tại')).toBe(
        '01/09/2021 – hiện tại',
      );
      expect(formatDisplayDateRange(null, '2025-06-30')).toBe('— – 30/06/2025');
    });
  });
});
