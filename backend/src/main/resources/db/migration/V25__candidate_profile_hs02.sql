-- Migration V25: Candidate profile, education and certificates (HS-02)
-- Module Candidate: candidate_profiles (extended), educations, certificates
-- Cross-module references: user_id is a plain BIGINT scalar (no physical FK to identity.users).
-- candidate_profiles already exists from V3 (user_id, is_public, created_at, updated_at).
-- HS-02 "visibility" maps onto the existing is_public boolean (PRIVATE = FALSE, PUBLIC = TRUE)
-- so the profile keeps a single source of truth for visibility.

-- 1. Extend candidate_profiles with the HS-02 profile fields.
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS full_name VARCHAR(100);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS dob DATE;
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS gender VARCHAR(10);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS phone VARCHAR(20);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS email VARCHAR(100);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS address VARCHAR(255);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS headline VARCHAR(200);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS summary TEXT;
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS program VARCHAR(100);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS class_code VARCHAR(50);
ALTER TABLE candidate_profiles ADD COLUMN IF NOT EXISTS course_name VARCHAR(100);

ALTER TABLE candidate_profiles DROP CONSTRAINT IF EXISTS chk_candidate_profiles_gender;
ALTER TABLE candidate_profiles
    ADD CONSTRAINT chk_candidate_profiles_gender
    CHECK (gender IS NULL OR gender IN ('MALE', 'FEMALE', 'OTHER'));

-- 2. Education history. Several rows per candidate.
CREATE TABLE IF NOT EXISTS educations (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    school VARCHAR(200) NOT NULL,
    major VARCHAR(200),
    from_date DATE,
    to_date DATE,
    gpa NUMERIC(4, 2),
    note VARCHAR(500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_educations_gpa CHECK (gpa IS NULL OR gpa BETWEEN 0 AND 10),
    CONSTRAINT chk_educations_dates
        CHECK (to_date IS NULL OR from_date IS NULL OR to_date >= from_date)
);

CREATE INDEX IF NOT EXISTS idx_educations_user_id ON educations (user_id);

-- 3. Certificates. file_url holds the internal URL returned by POST /files (/api/v1/files/{id}).
CREATE TABLE IF NOT EXISTS certificates (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    name VARCHAR(200) NOT NULL,
    issuer VARCHAR(200),
    issued_at DATE,
    expires_at DATE,
    file_url VARCHAR(500),
    file_type VARCHAR(20),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_certificates_file_type
        CHECK (file_type IS NULL OR file_type IN ('PDF', 'JPG', 'PNG')),
    CONSTRAINT chk_certificates_dates
        CHECK (expires_at IS NULL OR issued_at IS NULL OR expires_at >= issued_at)
);

CREATE INDEX IF NOT EXISTS idx_certificates_user_id ON certificates (user_id);

-- 4. Uploaded candidate files (certificates, avatar). Stored inline because the mock Cloudinary
-- only accepts images; POST /files validates content and returns /api/v1/files/{id}.
CREATE TABLE IF NOT EXISTS candidate_files (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    file_type VARCHAR(20) NOT NULL,
    file_data BYTEA NOT NULL,
    file_size BIGINT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_candidate_files_file_type
        CHECK (file_type IN ('PDF', 'JPG', 'PNG')),
    CONSTRAINT chk_candidate_files_content_type
        CHECK (content_type IN ('application/pdf', 'image/jpeg', 'image/png')),
    CONSTRAINT chk_candidate_files_file_size
        CHECK (file_size > 0 AND file_size <= 5242880),
    CONSTRAINT chk_candidate_files_file_data_length
        CHECK (octet_length(file_data) = file_size)
);

CREATE INDEX IF NOT EXISTS idx_candidate_files_user_id ON candidate_files (user_id);
