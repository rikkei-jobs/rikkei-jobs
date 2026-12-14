CREATE TABLE evaluation_links (
                                  id BIGSERIAL PRIMARY KEY,
                                  token_hash VARCHAR(64) NOT NULL UNIQUE,
                                  mentor_email VARCHAR(100) NOT NULL,
                                  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                                  batch_id VARCHAR(255) NOT NULL,
                                  evaluation_id BIGINT REFERENCES evaluations(id) ON DELETE SET NULL,
                                  expires_at TIMESTAMPTZ NOT NULL,
                                  used_at TIMESTAMPTZ
);

CREATE INDEX idx_evaluation_links_user_batch
    ON evaluation_links (user_id, batch_id);

CREATE INDEX idx_evaluation_links_expires_at
    ON evaluation_links (expires_at);
