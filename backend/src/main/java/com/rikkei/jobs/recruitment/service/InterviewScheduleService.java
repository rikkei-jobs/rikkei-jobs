package com.rikkei.jobs.recruitment.service;

import com.rikkei.jobs.identity.UserPrincipal;
import com.rikkei.jobs.recruitment.dto.CandidateInterviewInvitationResponse;
import com.rikkei.jobs.recruitment.dto.HrInterviewCalendarItemResponse;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.dto.InterviewSlotResponse;
import com.rikkei.jobs.recruitment.dto.PickInterviewSlotRequest;
import com.rikkei.jobs.recruitment.dto.ProposeInterviewSlotsRequest;
import java.time.OffsetDateTime;
import java.util.List;

/** Service contract for UT-06 interview slot proposal, picking, rescheduling, and reminders. */
public interface InterviewScheduleService {

    List<InterviewSlotResponse> proposeSlots(
            Long roundId, UserPrincipal principal, ProposeInterviewSlotsRequest request);

    List<InterviewSlotResponse> rescheduleRound(
            Long roundId, UserPrincipal principal, ProposeInterviewSlotsRequest request);

    List<CandidateInterviewInvitationResponse> getCandidateInvitations(Long candidateUserId);

    InterviewScheduleResponse pickSlot(
            Long roundId, Long candidateUserId, PickInterviewSlotRequest request);

    List<HrInterviewCalendarItemResponse> getHrCompanyInterviews(
            UserPrincipal principal, OffsetDateTime from, OffsetDateTime to);

    int sendScheduledReminders();

    /** Expires ended open slots and marks confirmed interviews past their grace period. */
    int expireOverdueInterviews();
}
