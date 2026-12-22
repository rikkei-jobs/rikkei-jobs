-- Migration V89: Dev seed for admin governance (NT-12).
-- Loaded only in the 'dev' profile.
-- One sample OPEN data report from candidate1 against candidate1's first evidence, so the
-- ADMIN "Báo sai" queue and the candidate report history have visible sample data. Idempotent:
-- skipped when a report already exists for that (user_id, evidence_id) pair.

INSERT INTO data_reports (user_id, evidence_id, content, status)
SELECT
    evidence.user_id,
    evidence.id,
    'Điểm bằng chứng này chưa đúng, nhờ quản trị viên kiểm tra lại.',
    'OPEN'
FROM skill_evidences AS evidence
WHERE evidence.user_id = 1
  AND NOT EXISTS (
      SELECT 1
      FROM data_reports AS report
      WHERE report.user_id = evidence.user_id
        AND report.evidence_id = evidence.id
  )
ORDER BY evidence.id ASC
LIMIT 1;

SELECT setval(
    'data_reports_id_seq',
    COALESCE((SELECT MAX(id) FROM data_reports), 1));
