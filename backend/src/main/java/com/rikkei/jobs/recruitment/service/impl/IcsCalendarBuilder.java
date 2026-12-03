package com.rikkei.jobs.recruitment.service.impl;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;

/** Generates RFC 5545 iCalendar (.ics) payloads for interview invitation attachments (UT-06). */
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
            String attendeeEmail,
            OffsetDateTime createdAt) {
        String dtStart = ICS_UTC_FMT.format(startAt.withOffsetSameInstant(ZoneOffset.UTC));
        String dtEnd = ICS_UTC_FMT.format(endAt.withOffsetSameInstant(ZoneOffset.UTC));
        String dtStamp =
                ICS_UTC_FMT.format(
                        (createdAt != null ? createdAt : OffsetDateTime.now(ZoneOffset.UTC))
                                .withOffsetSameInstant(ZoneOffset.UTC));

        String uid = "rikkei-interview-" + scheduleId + "@rikkeijobs.vn";
        return "BEGIN:VCALENDAR\r\n"
                + "VERSION:2.0\r\n"
                + "PRODID:-//Rikkei Jobs//Interview Scheduler//VI\r\n"
                + "CALSCALE:GREGORIAN\r\n"
                + "METHOD:REQUEST\r\n"
                + "BEGIN:VEVENT\r\n"
                + "UID:"
                + uid
                + "\r\n"
                + "DTSTAMP:"
                + dtStamp
                + "\r\n"
                + "DTSTART:"
                + dtStart
                + "\r\n"
                + "DTEND:"
                + dtEnd
                + "\r\n"
                + "SUMMARY:"
                + escapeIcsText(summary)
                + "\r\n"
                + "DESCRIPTION:"
                + escapeIcsText(description)
                + "\r\n"
                + "LOCATION:"
                + escapeIcsText(meetUrl)
                + "\r\n"
                + "URL:"
                + escapeIcsText(meetUrl)
                + "\r\n"
                + (organizerEmail != null && !organizerEmail.isBlank()
                        ? "ORGANIZER:MAILTO:" + organizerEmail.trim() + "\r\n"
                        : "")
                + (attendeeEmail != null && !attendeeEmail.isBlank()
                        ? "ATTENDEE;RSVP=TRUE:MAILTO:" + attendeeEmail.trim() + "\r\n"
                        : "")
                + "STATUS:CONFIRMED\r\n"
                + "END:VEVENT\r\n"
                + "END:VCALENDAR\r\n";
    }

    private static String escapeIcsText(String input) {
        if (input == null) {
            return "";
        }
        return input.replace("\\", "\\\\")
                .replace(";", "\\;")
                .replace(",", "\\,")
                .replace("\r\n", "\\n")
                .replace("\n", "\\n");
    }
}
