package com.rikkei.jobs.recruitment.service.impl;

import com.rikkei.jobs.recruitment.dto.InterviewRoundResponse;
import com.rikkei.jobs.recruitment.dto.InterviewScheduleResponse;
import com.rikkei.jobs.recruitment.dto.InterviewSlotResponse;
import com.rikkei.jobs.recruitment.model.InterviewRound;
import com.rikkei.jobs.recruitment.model.InterviewSchedule;
import com.rikkei.jobs.recruitment.model.InterviewScheduleStatus;
import com.rikkei.jobs.recruitment.model.InterviewSlot;
import java.util.List;
import java.util.Map;

/**
 * Shared UT-06 mapper converting interview slot, schedule, and round entities into immutable DTO
 * records for {@link RecruitmentProcessServiceImpl} and {@link InterviewScheduleServiceImpl}.
 */
public final class InterviewScheduleMapper {

    private InterviewScheduleMapper() {}

    public static InterviewSlotResponse toSlotResponse(InterviewSlot slot) {
        return new InterviewSlotResponse(
                slot.getId(),
                slot.getRoundId(),
                slot.getStartAt(),
                slot.getEndAt(),
                slot.getStatus());
    }

    public static InterviewScheduleResponse toScheduleResponse(
            InterviewSchedule schedule, Map<Long, InterviewSlot> slotsById) {
        InterviewSlot slot = slotsById != null ? slotsById.get(schedule.getSlotId()) : null;
        return new InterviewScheduleResponse(
                schedule.getId(),
                schedule.getRoundId(),
                schedule.getSlotId(),
                schedule.getMeetUrl(),
                slot != null ? slot.getStartAt() : null,
                slot != null ? slot.getEndAt() : null,
                schedule.getReminded24hAt(),
                schedule.getReminded1hAt(),
                schedule.getStatus(),
                schedule.getCreatedAt());
    }

    public static InterviewScheduleResponse pickActiveSchedule(
            List<InterviewScheduleResponse> scheduleDtos) {
        if (scheduleDtos == null || scheduleDtos.isEmpty()) {
            return null;
        }
        return scheduleDtos.stream()
                .filter(s -> s.status() == InterviewScheduleStatus.SCHEDULED)
                .findFirst()
                .orElseGet(
                        () ->
                                scheduleDtos.stream()
                                        .filter(s -> s.status() == InterviewScheduleStatus.DONE)
                                        .findFirst()
                                        .orElse(null));
    }

    public static InterviewRoundResponse toRoundResponse(
            InterviewRound round,
            List<InterviewSlot> roundSlots,
            List<InterviewSchedule> roundSchedules,
            Map<Long, InterviewSlot> slotsById) {
        List<InterviewSlotResponse> slotDtos =
                roundSlots == null
                        ? List.of()
                        : roundSlots.stream().map(InterviewScheduleMapper::toSlotResponse).toList();
        List<InterviewScheduleResponse> scheduleDtos =
                roundSchedules == null
                        ? List.of()
                        : roundSchedules.stream()
                                .map(sch -> toScheduleResponse(sch, slotsById))
                                .toList();
        InterviewScheduleResponse activeSchedule = pickActiveSchedule(scheduleDtos);
        return new InterviewRoundResponse(
                round.getId(),
                round.getApplicationId(),
                round.getRoundNo(),
                round.getName(),
                round.getInterviewerEmail(),
                round.getScheduledAt(),
                round.getResult(),
                round.getScore(),
                round.getNote(),
                round.getVersion(),
                round.getCreatedAt(),
                round.getUpdatedAt(),
                slotDtos,
                activeSchedule,
                scheduleDtos);
    }
}
