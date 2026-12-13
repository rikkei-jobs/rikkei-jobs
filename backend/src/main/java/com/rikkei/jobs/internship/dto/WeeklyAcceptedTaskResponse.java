package com.rikkei.jobs.internship.dto;

import java.time.LocalDate;

public record WeeklyAcceptedTaskResponse(LocalDate weekStart, long taskCount) {}
