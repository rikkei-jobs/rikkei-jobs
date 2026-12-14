/**
 * Learning Module (MOD-05). Responsible for supplementary training: course suggestions derived from
 * the candidate skill gap, LMS enrollment tracking, completion evidence that feeds verified skills,
 * and the ordered DT-03 learning path from the DT-01 gap plus DT-02 suggestions. Table ownership:
 * skill_course_mappings, enrollments, learning_paths, learning_path_steps. Cross-module FKs and
 * JOINs are strictly prohibited; references to users, skills, and LMS courses are plain scalar ids.
 */
package com.rikkei.jobs.learning;
