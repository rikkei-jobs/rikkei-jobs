package com.rikkei.jobs.recruitment.exception;

import com.rikkei.jobs.common.exception.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Thrown when HR attempts to reveal candidate contact information without an application to their
 * company or a STAFF-approved contact request (UT-03). Returns HTTP 403 CONTACT_LOCKED.
 */
public class ContactLockedException extends ApiException {

    private static final long serialVersionUID = 1L;

    public ContactLockedException(String message) {
        super("CONTACT_LOCKED", message, HttpStatus.FORBIDDEN);
    }
}
