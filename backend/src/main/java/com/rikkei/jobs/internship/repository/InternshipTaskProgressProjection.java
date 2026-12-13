package com.rikkei.jobs.internship.repository;

import java.math.BigDecimal;

public interface InternshipTaskProgressProjection {
    Long getAcceptedTaskCount();

    BigDecimal getAverageAcceptedScore();
}
