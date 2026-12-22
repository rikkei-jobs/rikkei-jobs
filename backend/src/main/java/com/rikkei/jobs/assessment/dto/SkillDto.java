package com.rikkei.jobs.assessment.dto;

/** Public, immutable view of a catalogue skill shared with other modules. */
public record SkillDto(Integer id, String code, String name, String group, boolean active) {

    /** Backwards-compatible constructor for pre-NT-12 callers and tests (skills default active). */
    public SkillDto(Integer id, String code, String name, String group) {
        this(id, code, name, group, true);
    }
}
