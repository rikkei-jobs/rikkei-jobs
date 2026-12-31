import { describe, expect, it } from 'vitest';
import { getInterviewLapse, isJoinWindowClosed } from '../api/interviewLapse';
import type { InterviewScheduleResponse, InterviewSlotResponse } from '../types';

const slot = (status: InterviewSlotResponse['status']) => ({ status }) as InterviewSlotResponse;
const schedule = (status: InterviewScheduleResponse['status']) =>
  ({ status }) as InterviewScheduleResponse;

describe('interview lapse', () => {
  it('reports an expired invitation only when nothing is open or scheduled', () => {
    expect(getInterviewLapse([slot('EXPIRED'), slot('CANCELLED')], [], null)).toBe('EXPIRED');
    expect(getInterviewLapse([slot('EXPIRED'), slot('OPEN')], [], null)).toBeNull();
    expect(getInterviewLapse([slot('CANCELLED')], [], null)).toBeNull();
  });

  it('reports a no-show from the newest schedule until new slots are proposed', () => {
    const history = [schedule('NO_SHOW'), schedule('CANCELLED')];
    expect(getInterviewLapse([slot('EXPIRED')], history, null)).toBe('NO_SHOW');
    expect(getInterviewLapse([slot('OPEN')], history, null)).toBeNull();
    expect(getInterviewLapse([], history, schedule('DONE'))).toBeNull();
  });

  it('withdraws the meeting link 15 minutes after the end', () => {
    const end = '2026-12-01T10:00:00Z';
    const endMs = new Date(end).getTime();
    expect(isJoinWindowClosed(end, endMs + 15 * 60 * 1000)).toBe(false);
    expect(isJoinWindowClosed(end, endMs + 15 * 60 * 1000 + 1)).toBe(true);
    expect(isJoinWindowClosed(null, endMs)).toBe(false);
  });
});
