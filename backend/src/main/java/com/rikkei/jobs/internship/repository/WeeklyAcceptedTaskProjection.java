package com.rikkei.jobs.internship.repository;

import java.time.LocalDate;

public interface WeeklyAcceptedTaskProjection {
    LocalDate getWeekStart();

    Long getTaskCount();
}
