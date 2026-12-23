package com.rikkei.jobs.recruitment.service.impl;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/**
 * Generates RFC 5545 iCalendar (.ics) payloads for interview invitation attachments (UT-06) with
 * CWE-93 CRLF and parameter-delimiter sanitization.
 */
public final class IcsCalendarBuilder {

    private static final DateTimeFormatter ICS_UTC_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'");

    private IcsCalendarBuilder() {}

    public static String buildInterviewInvite(
            Long scheduleId,
            String summary,
            String description,
            String meetUrl,
            OffsetDateTime startAt,
            OffsetDateTime endAt,
            String organizerEmail,
            String candidateName,
            String candidateEmail,
            String interviewerName,
            String interviewerEmail,
            OffsetDateTime createdAt) {
        String dtStart = ICS_UTC_FMT.format(startAt.withOffsetSameInstant(ZoneOffset.UTC));
        String dtEnd = ICS_UTC_FMT.format(endAt.withOffsetSameInstant(ZoneOffset.UTC));
        String dtStamp =
                ICS_UTC_FMT.format(
                        (createdAt != null ? createdAt : OffsetDateTime.now(ZoneOffset.UTC))
                                .withOffsetSameInstant(ZoneOffset.UTC));

        String uid = "rikkei-interview-" + scheduleId + "@rikkeijobs.vn";
        StringBuilder ics = new StringBuilder();
        ics.append("BEGIN:VCALENDAR\r\n")
                .append("VERSION:2.0\r\n")
                .append("PRODID:-//Rikkei Jobs//Interview Scheduler//VI\r\n")
                .append("CALSCALE:GREGORIAN\r\n")
                .append("METHOD:REQUEST\r\n")
                .append("BEGIN:VEVENT\r\n")
                .append("UID:")
                .append(uid)
                .append("\r\n")
                .append("DTSTAMP:")
                .append(dtStamp)
                .append("\r\n")
                .append("DTSTART:")
                .append(dtStart)
                .append("\r\n")
                .append("DTEND:")
                .append(dtEnd)
                .append("\r\n")
                .append("SUMMARY:")
                .append(escapeIcsText(summary))
                .append("\r\n")
                .append("DESCRIPTION:")
                .append(escapeIcsText(description))
                .append("\r\n")
                .append("LOCATION:")
                .append(escapeIcsText(meetUrl))
                .append("\r\n")
                .append("URL:")
                .append(sanitizeUriValue(meetUrl))
                .append("\r\n");

        String safeOrganizer = sanitizeMailtoAddress(organizerEmail);
        if (!safeOrganizer.isEmpty()) {
            ics.append("ORGANIZER:MAILTO:").append(safeOrganizer).append("\r\n");
        }

        appendAttendee(ics, candidateName, candidateEmail);
        appendAttendee(ics, interviewerName, interviewerEmail);

        ics.append("STATUS:CONFIRMED\r\n").append("END:VEVENT\r\n").append("END:VCALENDAR\r\n");
        return ics.toString();
    }

    private static void appendAttendee(StringBuilder ics, String displayName, String email) {
        String safeEmail = sanitizeMailtoAddress(email);
        if (safeEmail.isEmpty()) {
            return;
        }
        String safeCn = sanitizeParamValue(displayName);
        ics.append("ATTENDEE;RSVP=TRUE");
        if (!safeCn.isEmpty()) {
            ics.append(";CN=").append(safeCn);
        }
        ics.append(":MAILTO:").append(safeEmail).append("\r\n");
    }

    /** Strips CRLF, tabs, control chars, and RFC 5545 parameter/URI delimiters (: ; "). */
    static String sanitizeMailtoAddress(String email) {
        if (email == null) {
            return "";
        }
        return email.replaceAll("[\\r\\n\\t\\p{Cntrl}:;\"]", "").trim();
    }

    /** Strips CRLF, tabs, control chars, and RFC 5545 parameter delimiters (: ; , "). */
    static String sanitizeParamValue(String value) {
        if (value == null) {
            return "";
        }
        return value.replaceAll("[\\r\\n\\t\\p{Cntrl}:;,\"\\\\]", " ")
                .replaceAll("\\s{2,}", " ")
                .trim();
    }

    private static String sanitizeUriValue(String value) {
        if (value == null) {
            return "";
        }
        return value.replaceAll("[\\r\\n\\t\\p{Cntrl}]", "").trim();
    }

    static String escapeIcsText(String input) {
        if (input == null) {
            return "";
        }
        String normalized =
                input.replace("\r\n", "\n")
                        .replace('\r', '\n')
                        .replaceAll("[\\t\\p{Cntrl}&&[^\\n]]", "");
        return normalized
                .replace("\\", "\\\\")
                .replace(";", "\\;")
                .replace(",", "\\,")
                .replace("\n", "\\n");
    }
}
