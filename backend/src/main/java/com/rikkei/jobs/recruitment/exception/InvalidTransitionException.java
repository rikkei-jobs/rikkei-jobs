package com.rikkei.jobs.recruitment.exception;

import com.rikkei.jobs.common.exception.ApiException;
import com.rikkei.jobs.recruitment.model.ApplicationStatus;
import org.springframework.http.HttpStatus;

/** Thrown when a requested application status transition violates UT-02 rules (HTTP 409). */
public class InvalidTransitionException extends ApiException {

    private static final long serialVersionUID = 1L;

    public InvalidTransitionException(ApplicationStatus from, ApplicationStatus to) {
        super(
                "INVALID_TRANSITION",
                String.format("Không thể chuyển trạng thái đơn từ %s sang %s.", from, to),
                HttpStatus.CONFLICT);
    }
}
