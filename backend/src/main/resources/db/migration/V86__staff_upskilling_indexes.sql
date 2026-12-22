-- Migration V86: Indexes for staff upskilling monitoring (DT-04)
-- Module Learning: staff queries aggregate candidates by class/course and filter enrollments by
-- status, so serve those predicates with composite indexes. The single-column indexes
-- idx_candidate_profiles_class_code / idx_candidate_profiles_course_name (V53) and
-- idx_enrollments_status (V57) remain for their existing callers.

CREATE INDEX IF NOT EXISTS idx_candidate_profiles_class_course
    ON candidate_profiles (class_code, course_name);

CREATE INDEX IF NOT EXISTS idx_enrollments_status_user
    ON enrollments (status, user_id);
