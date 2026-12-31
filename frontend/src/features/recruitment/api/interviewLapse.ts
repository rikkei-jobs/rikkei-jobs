import type { InterviewScheduleResponse, InterviewSlotResponse } from '../types';

const JOIN_GRACE_MS = 15 * 60 * 1000;

/** The meeting link is withdrawn 15 minutes after the slot ends. */
export function isJoinWindowClosed(endAt: string | null | undefined, nowMs: number): boolean {
  return endAt ? new Date(endAt).getTime() + JOIN_GRACE_MS < nowMs : false;
}

/**
 * Why a round is waiting on HR: the confirmed meeting passed with no outcome, or every proposed
 * slot ended unanswered. Null while there is a live schedule or an open slot.
 */
export function getInterviewLapse(
  slots: readonly InterviewSlotResponse[],
  schedules: readonly InterviewScheduleResponse[],
  activeSchedule: InterviewScheduleResponse | null | undefined,
): 'NO_SHOW' | 'EXPIRED' | null {
  if (activeSchedule || slots.some((slot) => slot.status === 'OPEN')) {
    return null;
  }
  // Schedules arrive newest first.
  if (schedules[0]?.status === 'NO_SHOW') {
    return 'NO_SHOW';
  }
  return slots.some((slot) => slot.status === 'EXPIRED') ? 'EXPIRED' : null;
}
