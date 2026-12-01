# HS-05: Consent-based profile publication and staff review

Candidate profiles become visible to recruiters only after explicit candidate consent and STAFF approval. Publishing moves PRIVATE/REJECTED to PENDING; approval makes the profile PUBLIC; withdrawal returns PENDING/PUBLIC to PRIVATE immediately. Missing consent or rejection reasons return 400, and invalid transitions return 409. Every accepted transition records its actor and timestamp.

The candidate UI provides publication status, consent, publish/withdraw controls, rejection reasons and paginated history. STAFF APIs support a bounded pending queue and approve/reject actions; the STAFF screen remains in HS-06. The shared public-profile predicate is used by existing recruiter skill, evaluation and internship access paths and is available for DN-03, DN-06 and UT-03. All seven new operations are documented in OpenAPI.

## Review follow-up

- Legacy `is_public=true` rows start PRIVATE instead of receiving automatic approval.
- Profile versioning prevents stale approvals or ordinary edits from overwriting withdrawal; failed transactions roll back audit rows.
- HS-02 profile edits cannot grant or revoke publication consent. The old checkbox is removed and the legacy request field is deprecated and ignored.
- Queue/history use 1-based pagination (default 20, maximum 100), validated sorting and deterministic ID tie-breakers. The queue uses consent time rather than the last profile edit.
- Latest rejection retrieval is bounded; seed approval/rejection actors are STAFF user 7.
- OpenAPI operation counts are derived from the expected contract instead of a mismatched hardcoded number.

## Run and data

See [run instructions, sample data and acceptance coverage](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/t022e95-profile-visibility/docs/hs05/README.md) and [verification evidence](https://github.com/rikkei-jobs/rikkei-jobs/blob/feature/t022e95-profile-visibility/docs/hs05/VERIFICATION.md).

Use the existing local development setup. V35 adds visibility, consent timestamps, versioning and review history; V36 supplies development examples: candidate1 PRIVATE, candidate2 PUBLIC, candidate3 REJECTED. STAFF user 7 performs review actions. OpenAPI is available at `/api/docs` in dev.

## Screenshots

These screenshots were supplied with the initial implementation; the revised HS-02 form removes its separate publication checkbox.

![PRIVATE: consent required before submission](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/t022e95-profile-visibility/docs/images/hs-05-visibility-private.png)

![PENDING: waiting for review with withdrawal available](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/t022e95-profile-visibility/docs/images/hs-05-visibility-pending.png)

![REJECTED: reason and resubmission](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/t022e95-profile-visibility/docs/images/hs-05-visibility-rejected.png)

![PUBLIC: recruiter visibility and withdrawal](https://raw.githubusercontent.com/rikkei-jobs/rikkei-jobs/feature/t022e95-profile-visibility/docs/images/hs-05-visibility-public.png)

## Verification

- Targeted backend: 46 tests, zero failures/errors; candidate page and visibility UI: 19 tests passed.
- Full local gates and GitHub Actions results are tracked in the verification document. Local Docker-based checks cannot run because the daemon is unavailable; no live API result is claimed from this workstation.
- Added real PostgreSQL/JWT integration coverage for consent, reason validation, recruiter access before/after withdrawal, audit history, RBAC, pagination, legacy migration and stale approval rollback.

## Notes for merge

- Depends on HS-02 #30, which is still open. This branch includes its commits; merge #30 first, then review the remaining HS-05 diff into `develop`.
- V35/V36 are new, unmerged migrations; confirm version availability before merge.
- Ordinary profile edits preserve current consent; changes to that consent use the publish/withdraw operations.

## Review status

- [x] Spec review and targeted regression checks completed.
- [ ] Full GitHub Actions checks verified for the submitted revision.
- [ ] A team member reviews this change.
- [ ] Mentor approves before merge to develop.
