// Tier 1: Feature Coverage — UT-04 Recruitment Kanban Board for HR & Staff (Opaque-Box)
// Verifies V22/V24/V64/V66/V68 seeded baseline read-only (app 1..7 untouched, hr1 mustChangePassword untouched),
// GET /api/v1/jobs/{id}/board 6 fixed columns [SUBMITTED, SCREENING, INTERVIEW, OFFER, HIRED, REJECTED],
// WITHDRAWN exclusion, UT-06 nextInterviewAt hydration, GET /api/v1/staff/companies & /jobs 1-based pagination,
// complete 401/403 RBAC matrix (incl. STAFF 403 on write actions & hr1 MUST_CHANGE_PASSWORD),
// 404 cross-company HR IDOR & nonexistent entity parity, 400 validation bounds,
// drag-drop SUBMITTED -> OFFER 409 INVALID_TRANSITION rollback + SUBMITTED -> SCREENING 200 persistence,
// and :3000 Nginx proxy parity + SPA routes /hr/board & /staff/board.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MOCK_BASE_URL,
  SERVICE_KEY,
  isReachable
} from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const EXPECTED_COLUMN_STATUSES = [
  'SUBMITTED',
  'SCREENING',
  'INTERVIEW',
  'OFFER',
  'HIRED',
  'REJECTED'
];

const CANDIDATE3_USER_ID = 3;
const CANDIDATE3_EMAIL = 'candidate3@rikkeijobs.test';
const COMPANY1_OPEN_JOB_ID = 1;
const COMPANY2_OPEN_JOB_ID = 2;
const COMPANY2_SECOND_JOB_ID = 8;
const COMPANY1_WITHDRAWN_JOB_ID = 6;
const EMPTY_APPROVED_JOB_ID = 9;

async function loginViaMockSso(lmsUserId) {
  const ticketRes = await http.post(
    `${MOCK_BASE_URL}/lms/sso/tickets`,
    { lmsUserId },
    { headers: { 'X-Service-Key': SERVICE_KEY } }
  );
  assert.strictEqual(ticketRes.status, 201, `Mock SSO ticket failed for ${lmsUserId}: ${ticketRes.status}`);
  assert.ok(ticketRes.body?.ticket, `Mock SSO response must include ticket for ${lmsUserId}`);

  const ssoRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/sso`, { ticket: ticketRes.body.ticket });
  assert.strictEqual(ssoRes.status, 200, `Backend SSO login failed for ${lmsUserId}: ${ssoRes.status}`);
  assert.ok(ssoRes.body?.accessToken, `Missing SSO accessToken for ${lmsUserId}`);

  const meRes = await http.get(`${BACKEND_BASE_URL}/api/v1/auth/me`, {
    headers: authHeaders(ssoRes.body.accessToken)
  });
  assert.strictEqual(meRes.status, 200, `GET /api/v1/auth/me failed for ${lmsUserId}: ${meRes.status}`);

  return {
    token: ssoRes.body.accessToken,
    user: meRes.body
  };
}

function assertErrorResponse(res, expectedStatus, expectedCode, label, requireVietnamese = true) {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status} (${res.rawText})`
  );
  assertUnifiedErrorResponse(res);
  if (expectedCode) {
    assert.strictEqual(res.body.code, expectedCode, `${label}: expected code "${expectedCode}", got "${res.body.code}"`);
  }
  if (requireVietnamese) {
    assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(res.body.message), `${label}: error message must have Vietnamese diacritics`);
  }
  assert.strictEqual(EMOJI_REGEX.test(res.body.message), false, `${label}: error message must contain zero emoji`);
}

function assertValidBoardStructure(board, expectedJobId, expectedReadOnly, label) {
  assert.ok(board && typeof board === 'object', `${label}: board must be an object`);
  assert.strictEqual(board.jobId, expectedJobId, `${label}: jobId mismatch`);
  assert.strictEqual(typeof board.jobTitle, 'string', `${label}: jobTitle must be string`);
  assert.ok(board.jobTitle.trim().length > 0, `${label}: jobTitle must be non-empty`);
  assert.strictEqual(typeof board.companyId, 'number', `${label}: companyId must be number`);
  assert.strictEqual(typeof board.companyName, 'string', `${label}: companyName must be string`);
  assert.strictEqual(board.readOnly, expectedReadOnly, `${label}: readOnly must be ${expectedReadOnly}`);
  assert.ok(Array.isArray(board.columns), `${label}: columns must be an array`);
  assert.deepStrictEqual(
    board.columns.map((col) => col.status),
    EXPECTED_COLUMN_STATUSES,
    `${label}: columns must have exact 6 fixed statuses`
  );

  for (const col of board.columns) {
    assert.ok(Array.isArray(col.items), `${label} column ${col.status}: items must be an array`);
    assert.strictEqual(col.count, col.items.length, `${label} column ${col.status}: count must equal items.length`);
    for (const item of col.items) {
      assert.strictEqual(typeof item.applicationId, 'number', `${label}: applicationId must be number`);
      assert.strictEqual(typeof item.candidateUserId, 'number', `${label}: candidateUserId must be number`);
      assert.strictEqual(typeof item.candidateName, 'string', `${label}: candidateName must be string`);
      assert.ok(item.candidateName.trim().length > 0, `${label}: candidateName must be non-empty`);
      assert.strictEqual(typeof item.candidateEmail, 'string', `${label}: candidateEmail must be string`);
      assert.strictEqual(typeof item.matchScore, 'number', `${label}: matchScore must be number`);
      assert.ok(
        Number.isInteger(item.matchScore) && item.matchScore >= 0 && item.matchScore <= 100,
        `${label}: matchScore out of 0..100 range: ${item.matchScore}`
      );
      assert.ok(item.appliedAt && !Number.isNaN(Date.parse(item.appliedAt)), `${label}: appliedAt must be valid ISO date`);
      if (item.nextInterviewAt !== null) {
        assert.ok(
          !Number.isNaN(Date.parse(item.nextInterviewAt)),
          `${label}: nextInterviewAt must be valid ISO date when present`
        );
      }
    }
  }
}

function findCardColumn(board, applicationId) {
  for (const col of board.columns) {
    const found = col.items.find((item) => item.applicationId === applicationId);
    if (found) {
      return { status: col.status, card: found, column: col };
    }
  }
  return null;
}

function futureIsoOffset(hoursFromNow) {
  return new Date(Date.now() + hoursFromNow * 60 * 60 * 1000).toISOString();
}

function futureSlot(startHoursFromNow, durationMinutes = 60) {
  const startMs = Date.now() + startHoursFromNow * 60 * 60 * 1000;
  const endMs = startMs + durationMinutes * 60 * 1000;
  return {
    startAt: new Date(startMs).toISOString(),
    endAt: new Date(endMs).toISOString()
  };
}

async function execPostgres(sql) {
  const { stdout } = await execFileAsync('docker', [
    'exec',
    'rikkei-postgres',
    'psql',
    '-U',
    'rikkei_app',
    '-d',
    'rikkeijobs',
    '-t',
    '-A',
    '-c',
    sql
  ]);
  return stdout.trim();
}

describe('Tier 1: UT-04 Recruitment Kanban Board & Staff Selector', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;
  let postgresAvailable = false;

  let cand1;
  let cand3;
  let hr1;
  let hr2;
  let mentor1;
  let staff1;
  let admin1;

  const createdAppIds = [];

  async function createTempApplication({
    jobId = COMPANY2_OPEN_JOB_ID,
    userId = CANDIDATE3_USER_ID,
    status = 'SUBMITTED',
    coverLetter = 'Hồ sơ kiểm thử E2E UT-04 Kanban'
  } = {}) {
    assert.ok(postgresAvailable, 'rikkei-postgres must be reachable for UT-04 fixture setup');
    const escapedCover = coverLetter.replace(/'/g, "''");
    const sql = `
      WITH next_id AS (
        SELECT nextval('applications_id_seq') AS id
      ),
      inserted AS (
        INSERT INTO applications (id, job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
        SELECT next_id.id, ${jobId}, ${userId}, 1, '/api/v1/me/applications/' || next_id.id || '/cv-snapshot', '${escapedCover}', '${status}', 0, NOW(), NOW()
        FROM next_id
        RETURNING id, status, user_id, created_at
      ),
      hist AS (
        INSERT INTO application_status_history (application_id, from_status, to_status, actor_id, note, created_at)
        SELECT id, NULL, status, user_id, 'Ứng viên nộp hồ sơ ứng tuyển.', created_at
        FROM inserted
      ),
      snap AS (
        INSERT INTO application_cv_snapshots (application_id, original_filename, content_type, file_data, file_size, sha256)
        SELECT inserted.id, s.original_filename, s.content_type, s.file_data, s.file_size, s.sha256
        FROM inserted
        CROSS JOIN application_cv_snapshots s
        WHERE s.application_id = 1
      )
      SELECT id FROM inserted;
    `;
    const rawId = await execPostgres(sql);
    const idLine = rawId.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).pop();
    const appId = Number(idLine);
    assert.ok(Number.isInteger(appId) && appId > 7, `Expected created appId > 7, got "${rawId}"`);
    createdAppIds.push(appId);
    return appId;
  }

  async function deleteTempApplications(appIds) {
    if (!postgresAvailable || appIds.length === 0) return;
    const idList = appIds.join(',');
    await execPostgres(
      `DELETE FROM interview_schedules WHERE round_id IN (SELECT id FROM interview_rounds WHERE application_id IN (${idList})); ` +
        `DELETE FROM interview_slots WHERE round_id IN (SELECT id FROM interview_rounds WHERE application_id IN (${idList})); ` +
        `DELETE FROM interview_rounds WHERE application_id IN (${idList}); ` +
        `DELETE FROM application_status_history WHERE application_id IN (${idList}); ` +
        `DELETE FROM application_cv_snapshots WHERE application_id IN (${idList}); ` +
        `DELETE FROM applications WHERE id IN (${idList});`
    );
  }

  async function withTempApplication(opts, fn) {
    const appId = await createTempApplication(opts);
    try {
      return await fn(appId);
    } finally {
      await deleteTempApplications([appId]);
      const idx = createdAppIds.indexOf(appId);
      if (idx !== -1) createdAppIds.splice(idx, 1);
    }
  }

  before(async () => {
    [backendOnline, frontendOnline, mockOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MOCK_BASE_URL}/mock/requests`)
    ]);

    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');
    assert.ok(mockOnline, 'Mock LMS service must be reachable');

    const probe = await execPostgres('SELECT 1;');
    postgresAvailable = probe === '1';
    assert.ok(postgresAvailable, 'rikkei-postgres must be reachable');

    [cand1, mentor1, staff1, admin1, hr1, hr2, cand3] = await Promise.all([
      loginViaMockSso('lms-sv-001'),
      loginViaMockSso('lms-mt-001'),
      loginViaMockSso('lms-st-001'),
      loginViaMockSso('lms-ad-001'),
      // Never mutate hr1's password so subsequent suites keep must_change_password=true
      loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
      loginUser(BACKEND_BASE_URL, CANDIDATE3_EMAIL, DEV_SEED_PASSWORD)
    ]);

    assert.strictEqual(hr1.mustChangePassword, true, 'hr1 must retain mustChangePassword=true');
    assert.strictEqual(hr2.mustChangePassword, false, 'hr2 must have mustChangePassword=false');
    assert.strictEqual(cand3.user.id, CANDIDATE3_USER_ID, 'candidate3 must resolve to user_id=3');
  });

  after(async () => {
    if (!postgresAvailable) return;
    try {
      await deleteTempApplications(createdAppIds);
    } catch {
      // Best-effort cleanup when postgres container is reachable
    }
  });

  it('TC-T1-UT04-01: Should preserve V22/V24/V64/V66/V68 Kanban board baseline for hr2 and staff1 with 6 fixed columns, nextInterviewAt, WITHDRAWN exclusion, and :3000 proxy parity', async () => {
    const [
      hr2Job2Backend,
      hr2Job2Proxy,
      hr2Job8Backend,
      staffCompaniesBackend,
      staffCompaniesProxy,
      staffCo1JobsBackend,
      staffCo1JobsProxy,
      staffJob1Backend,
      staffJob1Proxy,
      staffJob6Backend,
      staffJob9Backend
    ] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, { headers: authHeaders(hr2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_SECOND_JOB_ID}/board`, { headers: authHeaders(hr2.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies?page=1&size=20`, { headers: authHeaders(staff1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/companies?page=1&size=20`, { headers: authHeaders(staff1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/1/jobs?page=1&size=20`, { headers: authHeaders(staff1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/companies/1/jobs?page=1&size=20`, { headers: authHeaders(staff1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY1_OPEN_JOB_ID}/board`, { headers: authHeaders(staff1.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/jobs/${COMPANY1_OPEN_JOB_ID}/board`, { headers: authHeaders(staff1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY1_WITHDRAWN_JOB_ID}/board`, { headers: authHeaders(staff1.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${EMPTY_APPROVED_JOB_ID}/board`, { headers: authHeaders(staff1.token) })
    ]);

    assert.strictEqual(hr2Job2Backend.status, 200, `hr2 GET /jobs/2/board failed: ${hr2Job2Backend.rawText}`);
    assert.strictEqual(hr2Job2Proxy.status, 200);
    assert.deepStrictEqual(hr2Job2Backend.body, hr2Job2Proxy.body, ':8080 and :3000 HR board must match');
    assertValidBoardStructure(hr2Job2Backend.body, COMPANY2_OPEN_JOB_ID, false, 'hr2 job 2 board');
    assert.strictEqual(hr2Job2Backend.body.companyId, 2);

    const app1Found = findCardColumn(hr2Job2Backend.body, 1);
    assert.ok(app1Found, 'V22 seeded app 1 must appear on job 2 board');
    assert.strictEqual(app1Found.status, 'SUBMITTED');
    assert.strictEqual(app1Found.card.candidateUserId, 1);
    assert.strictEqual(app1Found.card.candidateName, 'Nguyễn Văn An');
    assert.strictEqual(app1Found.card.nextInterviewAt, null);

    assert.strictEqual(hr2Job8Backend.status, 200, `hr2 GET /jobs/8/board failed: ${hr2Job8Backend.rawText}`);
    assertValidBoardStructure(hr2Job8Backend.body, COMPANY2_SECOND_JOB_ID, false, 'hr2 job 8 board');
    const app2Found = findCardColumn(hr2Job8Backend.body, 2);
    assert.ok(app2Found, 'V22 seeded app 2 must appear on job 8 board');
    assert.strictEqual(app2Found.status, 'SCREENING');

    // STAFF paginated company & job selector parity
    assert.strictEqual(staffCompaniesBackend.status, 200, `STAFF /staff/companies failed: ${staffCompaniesBackend.rawText}`);
    assert.strictEqual(staffCompaniesProxy.status, 200);
    assert.deepStrictEqual(staffCompaniesBackend.body, staffCompaniesProxy.body, ':8080 and :3000 /staff/companies must match');
    assert.strictEqual(staffCompaniesBackend.body.page, 1);
    assert.strictEqual(staffCompaniesBackend.body.size, 20);
    assert.ok(staffCompaniesBackend.body.totalItems >= 2, 'Seeded companies must include >= 2 rows');
    assert.ok(staffCompaniesBackend.body.items.some((c) => c.id === 1), 'Company 1 must be present');
    assert.ok(staffCompaniesBackend.body.items.some((c) => c.id === 2), 'Company 2 must be present');

    assert.strictEqual(staffCo1JobsBackend.status, 200, `STAFF /staff/companies/1/jobs failed: ${staffCo1JobsBackend.rawText}`);
    assert.strictEqual(staffCo1JobsProxy.status, 200);
    assert.deepStrictEqual(staffCo1JobsBackend.body, staffCo1JobsProxy.body, ':8080 and :3000 /staff/companies/1/jobs must match');
    assert.strictEqual(staffCo1JobsBackend.body.page, 1);
    assert.strictEqual(staffCo1JobsBackend.body.size, 20);
    assert.ok(staffCo1JobsBackend.body.items.some((j) => j.id === COMPANY1_OPEN_JOB_ID), 'Company 1 jobs must include job 1');

    // STAFF read-only board on job 1 sees app 3 in INTERVIEW with nextInterviewAt from V24 round 2
    assert.strictEqual(staffJob1Backend.status, 200, `STAFF GET /jobs/1/board failed: ${staffJob1Backend.rawText}`);
    assert.strictEqual(staffJob1Proxy.status, 200);
    assert.deepStrictEqual(staffJob1Backend.body, staffJob1Proxy.body, ':8080 and :3000 STAFF board must match');
    assertValidBoardStructure(staffJob1Backend.body, COMPANY1_OPEN_JOB_ID, true, 'staff1 job 1 board');

    const app3Found = findCardColumn(staffJob1Backend.body, 3);
    assert.ok(app3Found, 'V22 seeded app 3 must appear on job 1 board');
    assert.strictEqual(app3Found.status, 'INTERVIEW');
    assert.ok(
      app3Found.card.nextInterviewAt && Date.parse(app3Found.card.nextInterviewAt) > Date.now(),
      `App 3 must expose future nextInterviewAt from V24 round 2, got ${app3Found.card.nextInterviewAt}`
    );

    // WITHDRAWN app 7 on job 6 must never appear on Kanban board
    assert.strictEqual(staffJob6Backend.status, 200);
    assertValidBoardStructure(staffJob6Backend.body, COMPANY1_WITHDRAWN_JOB_ID, true, 'staff1 job 6 board');
    assert.strictEqual(findCardColumn(staffJob6Backend.body, 7), null, 'WITHDRAWN app 7 must be excluded from Kanban board');

    // Empty approved job 9 must return 6 empty columns cleanly
    assert.strictEqual(staffJob9Backend.status, 200);
    assertValidBoardStructure(staffJob9Backend.body, EMPTY_APPROVED_JOB_ID, true, 'staff1 empty job 9 board');
    assert.ok(staffJob9Backend.body.columns.every((col) => col.count === 0 && col.items.length === 0));

    // Verify SPA routes /hr/board & /staff/board serve HTML cleanly on :3000
    for (const spaPath of ['/hr/board', '/staff/board']) {
      const spaRes = await http.get(`${FRONTEND_BASE_URL}${spaPath}`);
      assert.strictEqual(spaRes.status, 200, `SPA route ${spaPath} must return 200`);
      assert.ok((spaRes.headers.get('content-type') || '').toLowerCase().includes('text/html'), `${spaPath} must serve text/html`);
    }
  });

  it('TC-T1-UT04-02: Should enforce 401/403 RBAC matrix across board and staff company/job selector endpoints including hr1 MUST_CHANGE_PASSWORD', async () => {
    const endpoints = [
      {
        label: 'GET /api/v1/jobs/2/board',
        path: '/api/v1/jobs/2/board',
        forbiddenRoles: [
          { name: 'CANDIDATE', token: cand1.token },
          { name: 'MENTOR', token: mentor1.token },
          { name: 'ADMIN', token: admin1.token }
        ]
      },
      {
        label: 'GET /api/v1/staff/companies',
        path: '/api/v1/staff/companies?page=1&size=20',
        forbiddenRoles: [
          { name: 'CANDIDATE', token: cand1.token },
          { name: 'MENTOR', token: mentor1.token },
          { name: 'HR', token: hr2.token },
          { name: 'ADMIN', token: admin1.token }
        ]
      },
      {
        label: 'GET /api/v1/staff/companies/1/jobs',
        path: '/api/v1/staff/companies/1/jobs?page=1&size=20',
        forbiddenRoles: [
          { name: 'CANDIDATE', token: cand1.token },
          { name: 'MENTOR', token: mentor1.token },
          { name: 'HR', token: hr2.token },
          { name: 'ADMIN', token: admin1.token }
        ]
      }
    ];

    for (const ep of endpoints) {
      const unauthRes = await http.get(`${BACKEND_BASE_URL}${ep.path}`);
      assertErrorResponse(unauthRes, 401, 'UNAUTHORIZED', `${ep.label} unauthenticated`, false);

      const hr1Res = await http.get(`${BACKEND_BASE_URL}${ep.path}`, { headers: authHeaders(hr1.token) });
      assertErrorResponse(hr1Res, 403, 'MUST_CHANGE_PASSWORD', `${ep.label} hr1 MUST_CHANGE_PASSWORD`);

      for (const actor of ep.forbiddenRoles) {
        const res = await http.get(`${BACKEND_BASE_URL}${ep.path}`, { headers: authHeaders(actor.token) });
        assertErrorResponse(res, 403, 'FORBIDDEN', `${ep.label} forbidden for ${actor.name}`);
      }
    }
  });

  it('TC-T1-UT04-03: Should enforce 404 cross-company HR IDOR parity and 400 validation bounds on board and staff selector endpoints', async () => {
    const [crossCompanyBoardRes, missingJobBoardHrRes, missingJobBoardStaffRes, missingCompanyJobsRes] =
      await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY1_OPEN_JOB_ID}/board`, { headers: authHeaders(hr2.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/jobs/999999/board`, { headers: authHeaders(hr2.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/jobs/999999/board`, { headers: authHeaders(staff1.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/999999/jobs?page=1&size=20`, {
          headers: authHeaders(staff1.token)
        })
      ]);

    assertErrorResponse(crossCompanyBoardRes, 404, 'NOT_FOUND', 'hr2 cross-company job 1 board IDOR');
    assertErrorResponse(missingJobBoardHrRes, 404, 'NOT_FOUND', 'hr2 nonexistent job 999999 board');
    assertErrorResponse(missingJobBoardStaffRes, 404, 'NOT_FOUND', 'staff1 nonexistent job 999999 board');
    assertErrorResponse(missingCompanyJobsRes, 404, 'NOT_FOUND', 'staff1 nonexistent company 999999 jobs');

    assert.strictEqual(
      crossCompanyBoardRes.body.message,
      missingJobBoardHrRes.body.message,
      'Cross-company HR IDOR and missing job 404 message must match identically'
    );

    const invalidRequests = [
      { label: 'staff companies page=0', path: '/api/v1/staff/companies?page=0&size=20', requireVi: false },
      { label: 'staff companies size=101', path: '/api/v1/staff/companies?page=1&size=101', requireVi: false },
      { label: 'staff company jobs page=0', path: '/api/v1/staff/companies/1/jobs?page=0&size=20', requireVi: false },
      { label: 'staff company jobs size=101', path: '/api/v1/staff/companies/1/jobs?page=1&size=101', requireVi: false },
      { label: 'staff company jobs non-numeric id', path: '/api/v1/staff/companies/abc/jobs?page=1&size=20', requireVi: true },
      { label: 'board non-numeric job id', path: '/api/v1/jobs/abc/board', requireVi: true }
    ];

    for (const req of invalidRequests) {
      const res = await http.get(`${BACKEND_BASE_URL}${req.path}`, { headers: authHeaders(staff1.token) });
      assertErrorResponse(res, 400, 'VALIDATION_ERROR', req.label, req.requireVi);
    }
  });

  it('TC-T1-UT04-04: Should reject invalid SUBMITTED -> OFFER drag-and-drop transition with 409 INVALID_TRANSITION and keep card in SUBMITTED on reload', async () => {
    await withTempApplication({ jobId: COMPANY2_OPEN_JOB_ID, status: 'SUBMITTED' }, async (tempAppId) => {
      const beforeBoard = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(beforeBoard.status, 200);
      assert.strictEqual(findCardColumn(beforeBoard.body, tempAppId)?.status, 'SUBMITTED');
      const submittedCountBefore = beforeBoard.body.columns[0].count;

      // Blank note must fail Bean Validation (400) before transition
      const blankNoteRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/transition`,
        { toStatus: 'SCREENING', note: '   ' },
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(blankNoteRes, 400, 'VALIDATION_ERROR', 'Kanban transition with blank note');

      // Invalid SUBMITTED -> OFFER transition must return 409 INVALID_TRANSITION
      const invalidRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/transition`,
        { toStatus: 'OFFER', note: 'Chuyển trạng thái từ bảng Kanban' },
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(invalidRes, 409, 'INVALID_TRANSITION', 'Kanban SUBMITTED -> OFFER invalid rule');

      // Reload board: card must remain in SUBMITTED, OFFER column unchanged
      const afterBoard = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(afterBoard.status, 200);
      assert.strictEqual(findCardColumn(afterBoard.body, tempAppId)?.status, 'SUBMITTED');
      assert.strictEqual(afterBoard.body.columns[0].count, submittedCountBefore);
      assert.strictEqual(afterBoard.body.columns[3].count, 0, 'OFFER column must remain empty');
    });
  });

  it('TC-T1-UT04-05: Should persist valid SUBMITTED -> SCREENING drag-and-drop transition on GET /board (:8080 and :3000) and hydrate UT-06 nextInterviewAt', async () => {
    await withTempApplication({ jobId: COMPANY2_OPEN_JOB_ID, status: 'SUBMITTED' }, async (tempAppId) => {
      // 1. Valid drag SUBMITTED -> SCREENING
      const moveScreeningRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/transition`,
        { toStatus: 'SCREENING', note: 'Chuyển trạng thái từ bảng Kanban' },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(moveScreeningRes.status, 200, `SUBMITTED -> SCREENING failed: ${moveScreeningRes.rawText}`);
      assert.strictEqual(moveScreeningRes.body.status, 'SCREENING');

      // Verify persistence on both :8080 and :3000
      const [board8080, board3000] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, { headers: authHeaders(hr2.token) }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, { headers: authHeaders(hr2.token) })
      ]);
      assert.strictEqual(board8080.status, 200);
      assert.strictEqual(board3000.status, 200);
      assert.deepStrictEqual(board8080.body, board3000.body, ':8080 and :3000 board after transition must match');
      assert.strictEqual(findCardColumn(board8080.body, tempAppId)?.status, 'SCREENING');
      assert.strictEqual(findCardColumn(board8080.body, 1)?.status, 'SUBMITTED', 'Seeded app 1 must stay in SUBMITTED');

      // 2. Move SCREENING -> INTERVIEW, create round, propose UT-06 slots, candidate3 picks slot -> verify nextInterviewAt on board
      const moveInterviewRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/transition`,
        { toStatus: 'INTERVIEW', note: 'Mời ứng viên vào vòng phỏng vấn kỹ thuật' },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(moveInterviewRes.status, 200);

      const roundRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/rounds`,
        {
          name: 'Vòng 1: Phỏng vấn chuyên môn UT-04',
          interviewerEmail: 'tech-lead@fpt.example.test',
          scheduledAt: futureIsoOffset(96)
        },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(roundRes.status, 201, `Create round failed: ${roundRes.rawText}`);

      const slotA = futureSlot(48, 60);
      const slotB = futureSlot(72, 60);
      const slotsRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/rounds/${roundRes.body.id}/slots`,
        { slots: [slotA, slotB] },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(slotsRes.status, 201, `Propose slots failed: ${slotsRes.rawText}`);
      const chosenSlot = slotsRes.body[0];

      const pickRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/interviews/${roundRes.body.id}/pick`,
        { slotId: chosenSlot.id },
        { headers: authHeaders(cand3.token) }
      );
      assert.strictEqual(pickRes.status, 200, `Candidate pick slot failed: ${pickRes.rawText}`);

      const scheduledBoardRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(scheduledBoardRes.status, 200);
      const scheduledCardEntry = findCardColumn(scheduledBoardRes.body, tempAppId);
      assert.ok(scheduledCardEntry, 'Temp card must be visible on board');
      assert.strictEqual(scheduledCardEntry.status, 'INTERVIEW');
      assert.ok(scheduledCardEntry.card.nextInterviewAt, 'nextInterviewAt must hydrate from UT-06 SCHEDULED slot');
      assert.strictEqual(
        new Date(scheduledCardEntry.card.nextInterviewAt).getTime(),
        new Date(chosenSlot.startAt).getTime(),
        'Board nextInterviewAt must match picked UT-06 slot startAt'
      );
    });
  });

  it('TC-T1-UT04-06: Should block STAFF from mutating Kanban cards (403 FORBIDDEN on transition, rounds, offer) while serving readOnly=true board and paginated selectors', async () => {
    await withTempApplication({ jobId: COMPANY2_OPEN_JOB_ID, status: 'SUBMITTED' }, async (tempAppId) => {
      const staffBoardRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, {
        headers: authHeaders(staff1.token)
      });
      assert.strictEqual(staffBoardRes.status, 200);
      assertValidBoardStructure(staffBoardRes.body, COMPANY2_OPEN_JOB_ID, true, 'staff1 read-only job 2 board');
      assert.strictEqual(findCardColumn(staffBoardRes.body, tempAppId)?.status, 'SUBMITTED');

      const [staffTransitionRes, staffAddRoundRes, staffOfferRes] = await Promise.all([
        http.post(
          `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/transition`,
          { toStatus: 'SCREENING', note: 'STAFF thử kéo thả Kanban' },
          { headers: authHeaders(staff1.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/rounds`,
          {
            name: 'Vòng phỏng vấn trái phép',
            interviewerEmail: 'staff-blocked@rikkeijobs.test',
            scheduledAt: futureIsoOffset(24)
          },
          { headers: authHeaders(staff1.token) }
        ),
        http.post(
          `${BACKEND_BASE_URL}/api/v1/applications/${tempAppId}/offer`,
          {
            position: 'Java Developer',
            salary: '20.000.000 VND',
            startDate: new Date(Date.now() + 14 * 86400 * 1000).toISOString().slice(0, 10),
            workLocation: 'Hà Nội',
            note: 'STAFF blocked offer',
            responseDeadline: futureIsoOffset(168)
          },
          { headers: authHeaders(staff1.token) }
        )
      ]);

      assertErrorResponse(staffTransitionRes, 403, 'FORBIDDEN', 'STAFF blocked on POST /transition');
      assertErrorResponse(staffAddRoundRes, 403, 'FORBIDDEN', 'STAFF blocked on POST /rounds');
      assertErrorResponse(staffOfferRes, 403, 'FORBIDDEN', 'STAFF blocked on POST /offer');

      // Board state unchanged
      const afterBoardRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/${COMPANY2_OPEN_JOB_ID}/board`, {
        headers: authHeaders(staff1.token)
      });
      assert.strictEqual(afterBoardRes.status, 200);
      assert.strictEqual(findCardColumn(afterBoardRes.body, tempAppId)?.status, 'SUBMITTED');
    });
  });
});
