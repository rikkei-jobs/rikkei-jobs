-- Migration V59: Supplementary learning path from the DT-01 gap and DT-02 course suggestions (DT-03)
-- Module Learning: learning_paths, learning_path_steps
-- No cross-module foreign keys: user_id / skill_id / lms_course_id are plain scalar references.
-- learning_paths snapshots one generated roadmap per candidate target: the readiness computed when
-- the path was created (readiness_at_start) is compared against the current readiness on read.
-- learning_path_steps is the ordered roadmap; its status mirrors the DT-02 enrollment of the course:
-- no enrollment -> PENDING, enrolled/in progress -> DOING, completed enrollment -> DONE (done_at set).

CREATE TABLE IF NOT EXISTS learning_paths (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    target_type VARCHAR(20) NOT NULL CHECK (target_type IN ('POSITION', 'JOB')),
    target_id BIGINT NOT NULL,
    readiness_at_start INT NOT NULL CHECK (readiness_at_start BETWEEN 0 AND 100),
    status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'ARCHIVED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0
);

-- At most one ACTIVE path per candidate: generating a new path or switching targets archives the previous one.
CREATE UNIQUE INDEX IF NOT EXISTS uq_learning_paths_one_active_per_user
    ON learning_paths (user_id) WHERE status = 'ACTIVE';

CREATE INDEX IF NOT EXISTS idx_learning_paths_user_id ON learning_paths (user_id);
CREATE INDEX IF NOT EXISTS idx_learning_paths_user_status ON learning_paths (user_id, status);

CREATE TABLE IF NOT EXISTS learning_path_steps (
    id BIGSERIAL PRIMARY KEY,
    path_id BIGINT NOT NULL REFERENCES learning_paths (id),
    step_order INT NOT NULL CHECK (step_order >= 1),
    skill_id INT NOT NULL,
    lms_course_id VARCHAR(100) NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
        CHECK (status IN ('PENDING', 'DOING', 'DONE')),
    done_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    version BIGINT NOT NULL DEFAULT 0,
    CONSTRAINT uq_learning_path_steps_path_order UNIQUE (path_id, step_order),
    CONSTRAINT uq_learning_path_steps_path_course UNIQUE (path_id, lms_course_id)
);

CREATE INDEX IF NOT EXISTS idx_learning_path_steps_path_id ON learning_path_steps (path_id);
CREATE INDEX IF NOT EXISTS idx_learning_path_steps_skill_id ON learning_path_steps (skill_id);
