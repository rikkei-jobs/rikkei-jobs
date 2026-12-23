// Tier 1: Feature Coverage — TT-02 Enterprise Internship Demand, IOC Placement & HR Intern Tracking (Opaque-Box)
// Verifies baseline V70 demands, :8080/:3000 parity, SPA routes, full 5-role RBAC + MUST_CHANGE_PASSWORD + 400/404/409 guards,
// mock PM batch member enrollment, outage rollback safety (no DB persistence on mock failure), cancel & re-place lifecycle,
// tenant isolation via newly provisioned Company 1 HR (Mailpit OTP) vs hr2 (Company 2), and TT-01 synced progress metrics.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MAILPIT_BASE_URL,
  MOCK_BASE_URL,
  SERVICE_KEY,
  isReachable
} from '../config.mjs';
import { http, fetchMailpitMessagesWithRetry } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  HR_NEW_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  nextEmail,
  extractTempPasswordFromEmail,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const JOB_13_ID = 13;
const JOB_14_ID = 14;
const RECRUITMENT_JOB_1_ID = 1;
const CANDIDATE1_USER_ID = 1;
const CANDIDATE2_USER_ID = 2;
const CANDIDATE3_USER_ID = 3;
const BATCH_09 = 'IOC-JB-2026-09';
const BATCH_12 = 'IOC-JB-2026-12';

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

async function isMockContainerRunning() {
  try {
    const { stdout } = await execFileAsync('docker', ['inspect', '-f', '{{.State.Running}}', 'rikkei-mock']);
    return stdout.trim() === 'true';
  } catch {
    return false;
  }
}

async function ensureMockContainerUnpaused() {
  try {
    const { stdout } = await execFileAsync('docker', ['inspect', '-f', '{{.State.Paused}}', 'rikkei-mock']);
    if (stdout.trim() === 'true') {
      await execFileAsync('docker', ['unpause', 'rikkei-mock']);
    }
  } catch {
    // Ignore when Docker socket is unavailable
  }
}

async function waitForMockReachable(maxAttempts = 30) {
  for (let i = 0; i < maxAttempts; i++) {
    if (await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500)) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  return false;
}

function assertErrorContract(res, expectedStatus, expectedCode, label) {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status} (${res.rawText})`
  );
  assertUnifiedErrorResponse(res);
  if (expectedCode) {
    assert.strictEqual(
      res.body.code,
      expectedCode,
      `${label}: expected code ${expectedCode}, got ${res.body.code}`
    );
  }
  assert.ok(
    VIETNAMESE_DIACRITIC_REGEX.test(res.body.message),
    `${label}: expected Vietnamese diacritics in message, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must contain zero emoji`
  );
}

describe('Tier 1: TT-02 Internship Placement & HR Company Interns (Opaque-Box)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;
  let mockContainerAvailable = false;

  let cand1 = null;
  let hr1 = null;
  let hr2 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  const tempPlacementIds = [];
  const tempApplicationIds = [];
  const tempUserIds = [];
  let createdPlacementIdForApp8 = null;

  async function createTempHiredApplication(jobId, userId) {
    const raw = await execPostgres(`
      INSERT INTO applications (job_id, user_id, cv_id, cv_snapshot_url, cover_letter, status, version, created_at, updated_at)
      VALUES (${Number(jobId)}, ${Number(userId)}, 1, '/api/v1/me/applications/tmp/cv-snapshot', 'TT-02 temp test', 'HIRED', 4, NOW(), NOW())
      RETURNING id;
    `);
    const idLine = raw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => /^\d+$/.test(line));
    const appId = Number(idLine);
    assert.ok(Number.isInteger(appId) && appId > 9, `Expected inserted temp application id > 9, got "${raw}"`);
    tempApplicationIds.push(appId);
    return appId;
  }

  async function cleanupTrackedRecords() {
    if (postgresAvailable) {
      if (tempPlacementIds.length > 0) {
        const ids = [...new Set(tempPlacementIds.filter((id) => Number.isInteger(id) && id > 1))];
        if (ids.length > 0) {
          await execPostgres(`DELETE FROM internship_placements WHERE id IN (${ids.join(',')});`);
        }
        tempPlacementIds.length = 0;
      }
      if (tempApplicationIds.length > 0) {
        const ids = [...new Set(tempApplicationIds.filter((id) => Number.isInteger(id) && id > 9))];
        if (ids.length > 0) {
          await execPostgres(`DELETE FROM applications WHERE id IN (${ids.join(',')});`);
        }
        tempApplicationIds.length = 0;
      }
      if (tempUserIds.length > 0) {
        const ids = [...new Set(tempUserIds.filter((id) => Number.isInteger(id) && id > 9))];
        if (ids.length > 0) {
          await execPostgres(`DELETE FROM users WHERE id IN (${ids.join(',')});`);
        }
        tempUserIds.length = 0;
      }
      await execPostgres("UPDATE internship_placements SET status = 'PLACED' WHERE id = 1;");
    }
  }

  before(async () => {
    backendOnline = await isReachable(`${BACKEND_BASE_URL}/api/v1/health`);
    frontendOnline = await isReachable(FRONTEND_BASE_URL);
    mockOnline = await isReachable(`${MOCK_BASE_URL}/mock/requests`);
    mailpitOnline = await isReachable(MAILPIT_BASE_URL);

    try {
      const check = await execPostgres('SELECT 1;');
      postgresAvailable = check === '1';
    } catch {
      postgresAvailable = false;
    }

    mockContainerAvailable = await isMockContainerRunning();

    if (!backendOnline || !mockOnline) {
      return;
    }

    await http.post(`${MOCK_BASE_URL}/mock/reset`, {});

    cand1 = await loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD);
    // Preserve hr1 must_change_password = true state across all suites
    hr1 = await loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD);
    hr2 = await loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD);
    mentor1 = await loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD);
    staff1 = await loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD);
    admin1 = await loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD);
  });

  after(async () => {
    try {
      if (mockContainerAvailable) {
        await ensureMockContainerUnpaused();
        if (!(await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500))) {
          await execFileAsync('docker', ['start', 'rikkei-mock']);
          await waitForMockReachable();
        }
      }
      if (await isReachable(`${MOCK_BASE_URL}/mock/requests`, 500)) {
        await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
      }
    } finally {
      await cleanupTrackedRecords();
    }
  });

  it('TC-T1-TT02-01: Should return V70 internship demands baseline with :3000 parity and serve SPA routes', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const [directRes, proxyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, {
        headers: authHeaders(staff1.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/internship-demands`, {
        headers: authHeaders(staff1.token)
      })
    ]);

    assert.strictEqual(directRes.status, 200, `Direct GET /staff/internship-demands failed: ${directRes.rawText}`);
    assert.strictEqual(proxyRes.status, 200, `Proxy GET /staff/internship-demands failed: ${proxyRes.rawText}`);
    assert.deepStrictEqual(directRes.body, proxyRes.body, ':8080 and :3000 internship demands must match');
    assert.ok(Array.isArray(directRes.body), 'Demands response must be an array');

    const job13 = directRes.body.find((d) => d.jobId === JOB_13_ID);
    const job14 = directRes.body.find((d) => d.jobId === JOB_14_ID);
    assert.ok(job13, 'V70 seeded job 13 must appear in internship demands');
    assert.ok(job14, 'V70 seeded job 14 must appear in internship demands');

    assert.strictEqual(job13.companyId, 1);
    assert.strictEqual(job13.preferredBatch, BATCH_12);
    assert.strictEqual(job13.durationWeeks, 12);
    assert.strictEqual(job13.hiredWaitingPlacement, 1, 'job 13 must have 1 HIRED candidate waiting placement');
    assert.deepStrictEqual(job13.activePlacements, [], 'job 13 must start with 0 active placements');

    assert.strictEqual(job14.companyId, 1);
    assert.strictEqual(job14.preferredBatch, BATCH_09);
    assert.strictEqual(job14.durationWeeks, 12);
    assert.strictEqual(job14.hiredWaitingPlacement, 0, 'job 14 must have 0 waiting placement');
    assert.strictEqual(job14.activePlacements.length, 1, 'job 14 must have 1 active placement from V70');
    assert.strictEqual(job14.activePlacements[0].userId, CANDIDATE3_USER_ID);
    assert.strictEqual(job14.activePlacements[0].email, 'candidate3@rikkeijobs.test');
    assert.strictEqual(job14.activePlacements[0].applicationId, 9);
    assert.strictEqual(job14.activePlacements[0].batchId, BATCH_09);

    for (const spaPath of ['/staff/internship-placements', '/hr/interns']) {
      const spaRes = await http.get(`${FRONTEND_BASE_URL}${spaPath}`);
      assert.strictEqual(spaRes.status, 200, `SPA route ${spaPath} must return HTTP 200`);
      assert.ok(
        (spaRes.headers.get('content-type') || '').toLowerCase().includes('text/html'),
        `SPA route ${spaPath} must serve text/html`
      );
    }
  });

  it('TC-T1-TT02-02: Should enforce full 401/403 RBAC matrix including hr1 MUST_CHANGE_PASSWORD and 400 validation guards', async () => {
    assert.ok(backendOnline && mockOnline, 'Backend and mock must be reachable');

    // Anonymous -> 401 UNAUTHORIZED on all 4 endpoints
    const anonChecks = [
      ['GET /staff/internship-demands', http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`)],
      ['POST /staff/internship-placements', http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements`, { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 })],
      ['POST /staff/internship-placements/1/cancel', http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements/1/cancel`, {})],
      ['GET /companies/me/interns', http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns`)]
    ];
    for (const [label, promise] of anonChecks) {
      const res = await promise;
      assertErrorContract(res, 401, 'UNAUTHORIZED', `Anon ${label}`);
    }

    // Wrong roles -> 403 FORBIDDEN
    for (const [roleName, session] of [
      ['CANDIDATE', cand1],
      ['HR(hr2)', hr2],
      ['MENTOR', mentor1],
      ['ADMIN', admin1]
    ]) {
      const headers = authHeaders(session.token);
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, { headers }),
        403,
        'FORBIDDEN',
        `${roleName} GET /staff/internship-demands`
      );
      assertErrorContract(
        await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements`, { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 }, { headers }),
        403,
        'FORBIDDEN',
        `${roleName} POST /staff/internship-placements`
      );
      assertErrorContract(
        await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements/1/cancel`, {}, { headers }),
        403,
        'FORBIDDEN',
        `${roleName} POST /staff/internship-placements/1/cancel`
      );
    }

    for (const [roleName, session] of [
      ['CANDIDATE', cand1],
      ['STAFF', staff1],
      ['MENTOR', mentor1],
      ['ADMIN', admin1]
    ]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns`, { headers: authHeaders(session.token) }),
        403,
        'FORBIDDEN',
        `${roleName} GET /companies/me/interns`
      );
    }

    // hr1 (must_change_password = true) -> 403 MUST_CHANGE_PASSWORD on all 4 endpoints
    assert.strictEqual(hr1.mustChangePassword, true, 'hr1 must remain mustChangePassword=true');
    const hr1Headers = authHeaders(hr1.token);
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, { headers: hr1Headers }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 GET /staff/internship-demands'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements`, { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 }, { headers: hr1Headers }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 POST /staff/internship-placements'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements/1/cancel`, {}, { headers: hr1Headers }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 POST /staff/internship-placements/1/cancel'
    );
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns`, { headers: hr1Headers }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 GET /companies/me/interns'
    );

    // 400 validation guards on batchId, ids <= 0, and non-numeric path id
    await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
    const staffHeaders = authHeaders(staff1.token);

    for (const [label, payload] of [
      ['batchId with slash', { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: 'IOC/BAD' }],
      ['batchId with ..', { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: '../bad' }],
      ['batchId with backslash', { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: 'IOC\\BAD' }],
      ['blank batchId', { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: '   ' }],
      ['jobId <= 0', { jobId: 0, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 }],
      ['userId <= 0', { jobId: JOB_13_ID, userId: -1, batchId: BATCH_12 }]
    ]) {
      const badRes = await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements`, payload, { headers: staffHeaders });
      assertErrorContract(badRes, 400, 'VALIDATION_ERROR', `Invalid placement payload [${label}]`);
    }

    const badCancelRes = await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements/abc/cancel`, {}, { headers: staffHeaders });
    assertErrorContract(badCancelRes, 400, 'VALIDATION_ERROR', 'Non-numeric placement id on cancel');

    for (const missingId of ['0', '-1', '999999']) {
      const notFoundCancel = await http.post(`${BACKEND_BASE_URL}/api/v1/staff/internship-placements/${missingId}/cancel`, {}, { headers: staffHeaders });
      assertErrorContract(notFoundCancel, 404, 'NOT_FOUND', `Cancel non-existent placement ${missingId}`);
    }

    const mockReqAfterValidation = await http.get(`${MOCK_BASE_URL}/mock/requests`);
    assert.strictEqual(mockReqAfterValidation.status, 200);
    assert.strictEqual(
      mockReqAfterValidation.body.some((r) => String(r.path || '').startsWith('/pm/batches/')),
      false,
      'Validation failures must never call mock /pm/batches/*'
    );
  });

  it('TC-T1-TT02-03: Should reject non-HIRED candidate or non-INTERNSHIP JD with 409 PLACEMENT_NOT_ELIGIBLE and missing jobId with 404', async () => {
    assert.ok(backendOnline && mockOnline, 'Backend and mock must be reachable');
    const staffHeaders = authHeaders(staff1.token);

    // Candidate 1 has no HIRED application on job 13 -> 409 PLACEMENT_NOT_ELIGIBLE
    const notHiredRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
      { jobId: JOB_13_ID, userId: CANDIDATE1_USER_ID, batchId: BATCH_12 },
      { headers: staffHeaders }
    );
    assertErrorContract(notHiredRes, 409, 'PLACEMENT_NOT_ELIGIBLE', 'Non-HIRED candidate on internship JD');

    // Job 1 is RECRUITMENT -> 409 PLACEMENT_NOT_ELIGIBLE
    const nonInternshipRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
      { jobId: RECRUITMENT_JOB_1_ID, userId: CANDIDATE1_USER_ID, batchId: BATCH_12 },
      { headers: staffHeaders }
    );
    assertErrorContract(nonInternshipRes, 409, 'PLACEMENT_NOT_ELIGIBLE', 'Placement on non-INTERNSHIP JD');

    // Non-existent jobId -> 404 NOT_FOUND
    const missingJobRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
      { jobId: 999999, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 },
      { headers: staffHeaders }
    );
    assertErrorContract(missingJobRes, 404, 'NOT_FOUND', 'Placement on missing jobId');

    // Non-existent batchId in mock -> 404 NOT_FOUND, zero DB mutation
    const missingBatchRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
      { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: 'IOC-NONEXISTENT-999' },
      { headers: staffHeaders }
    );
    assertErrorContract(missingBatchRes, 404, 'NOT_FOUND', 'Placement on unknown PM batchId');

    const demandsAfter = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, { headers: staffHeaders });
    assert.strictEqual(demandsAfter.status, 200);
    const job13 = demandsAfter.body.find((d) => d.jobId === JOB_13_ID);
    assert.strictEqual(job13.hiredWaitingPlacement, 1, 'Eligibility/404 failures must keep job 13 waiting count at 1');
    assert.strictEqual(job13.activePlacements.length, 0, 'Eligibility/404 failures must persist zero placements');
  });

  it('TC-T1-TT02-04: Should place application 8 into IOC-JB-2026-12 (201), call mock /pm/batches, decrement waiting 1->0, and reject duplicate (409)', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline, 'Backend, frontend proxy, and mock must be reachable');
    const staffHeaders = authHeaders(staff1.token);

    await http.post(`${MOCK_BASE_URL}/mock/reset`, {});

    const createRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/internship-placements`,
      { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 },
      { headers: staffHeaders }
    );
    assert.strictEqual(createRes.status, 201, `Create placement failed: ${createRes.status} (${createRes.rawText})`);
    assert.strictEqual(typeof createRes.body?.id, 'number');
    assert.ok(createRes.body.id > 1, 'New placement id must be > 1');
    createdPlacementIdForApp8 = createRes.body.id;
    tempPlacementIds.push(createdPlacementIdForApp8);

    assert.strictEqual(createRes.body.jobId, JOB_13_ID);
    assert.strictEqual(createRes.body.userId, CANDIDATE3_USER_ID);
    assert.strictEqual(createRes.body.applicationId, 8);
    assert.strictEqual(createRes.body.batchId, BATCH_12);
    assert.strictEqual(createRes.body.status, 'PLACED');
    assert.strictEqual(createRes.body.placedBy, staff1.user.id);
    assert.ok(!Number.isNaN(Date.parse(createRes.body.placedAt)), 'placedAt must be valid ISO-8601 timestamp');

    // Verify mock /mock/requests recorded POST /pm/batches/IOC-JB-2026-12/members with { lmsUserId: "lms-sv-003" }
    const mockReqRes = await http.get(`${MOCK_BASE_URL}/mock/requests`);
    assert.strictEqual(mockReqRes.status, 200);
    const batchCall = mockReqRes.body.find(
      (r) => r.method === 'POST' && r.path === `/pm/batches/${BATCH_12}/members`
    );
    assert.ok(batchCall, `Mock /mock/requests must record POST /pm/batches/${BATCH_12}/members`);
    assert.strictEqual(batchCall.hasKey, true, 'PM call must include valid X-Service-Key');
    assert.deepStrictEqual(batchCall.body, { lmsUserId: 'lms-sv-003' });

    // Verify hiredWaitingPlacement decremented 1 -> 0
    const demandsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, { headers: staffHeaders });
    assert.strictEqual(demandsRes.status, 200);
    const job13 = demandsRes.body.find((d) => d.jobId === JOB_13_ID);
    assert.strictEqual(job13.hiredWaitingPlacement, 0, 'job 13 waiting count must decrement from 1 to 0');
    assert.strictEqual(job13.activePlacements.length, 1);
    assert.strictEqual(job13.activePlacements[0].placementId, createdPlacementIdForApp8);
    assert.strictEqual(job13.activePlacements[0].batchId, BATCH_12);

    // Duplicate placement -> 409 ALREADY_PLACED
    const dupRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
      { jobId: JOB_13_ID, userId: CANDIDATE3_USER_ID, batchId: BATCH_12 },
      { headers: staffHeaders }
    );
    assertErrorContract(dupRes, 409, 'ALREADY_PLACED', 'Duplicate placement');
  });

  it('TC-T1-TT02-05: Should return 503 EXTERNAL_UNAVAILABLE and persist zero DB rows when mock PM is unavailable', async () => {
    assert.ok(backendOnline && mockOnline, 'Backend and mock must be reachable');
    assert.ok(mockContainerAvailable && postgresAvailable, 'Docker rikkei-mock and Postgres must be available');

    const staffHeaders = authHeaders(staff1.token);
    const tempAppId = await createTempHiredApplication(JOB_13_ID, CANDIDATE2_USER_ID);
    const countBefore = Number(await execPostgres('SELECT count(*) FROM internship_placements;'));

    let recovered = false;
    try {
      await execFileAsync('docker', ['pause', 'rikkei-mock']);

      const failRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
        { jobId: JOB_13_ID, userId: CANDIDATE2_USER_ID, batchId: BATCH_12 },
        { headers: staffHeaders, timeoutMs: 15000 }
      );
      assertErrorContract(failRes, 503, 'EXTERNAL_UNAVAILABLE', 'Placement while mock PM is paused');

      const countAfter = Number(await execPostgres('SELECT count(*) FROM internship_placements;'));
      assert.strictEqual(countAfter, countBefore, 'Mock PM outage must persist zero rows in internship_placements');
    } finally {
      try {
        await ensureMockContainerUnpaused();
        recovered = await waitForMockReachable();
        if (recovered) {
          await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
        }
      } finally {
        // Remove temporary HIRED application before checking recovery or demands baseline
        await execPostgres(`DELETE FROM applications WHERE id = ${tempAppId};`);
        const idx = tempApplicationIds.indexOf(tempAppId);
        if (idx >= 0) tempApplicationIds.splice(idx, 1);
      }
      assert.ok(recovered, 'rikkei-mock must become reachable again after outage test');
    }

    const demandsAfter = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, { headers: staffHeaders });
    assert.strictEqual(demandsAfter.status, 200);
    const job13 = demandsAfter.body.find((d) => d.jobId === JOB_13_ID);
    assert.strictEqual(job13.hiredWaitingPlacement, 0, 'job 13 waiting count must remain unchanged after outage');
    assert.strictEqual(
      job13.activePlacements.some((p) => p.userId === CANDIDATE2_USER_ID),
      false,
      'Outage must never create an active placement for candidate2'
    );
  });

  it('TC-T1-TT02-06: Should cancel placement (200), reject second cancel (409), and allow re-placement into a new batchId (201)', async () => {
    assert.ok(backendOnline && frontendOnline && mockOnline && postgresAvailable, 'All services must be reachable');
    const staffHeaders = authHeaders(staff1.token);

    // 1. Cancel the placement created in TC-T1-TT02-04 for application 8 and verify 409 on double-cancel
    assert.ok(createdPlacementIdForApp8, 'Placement id from TC-T1-TT02-04 must exist');
    const cancelApp8 = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/internship-placements/${createdPlacementIdForApp8}/cancel`,
      {},
      { headers: staffHeaders }
    );
    assert.strictEqual(cancelApp8.status, 200, `Cancel placement failed: ${cancelApp8.status} (${cancelApp8.rawText})`);
    assert.strictEqual(cancelApp8.body?.id, createdPlacementIdForApp8);
    assert.strictEqual(cancelApp8.body?.status, 'CANCELLED');

    const reCancelApp8 = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/internship-placements/${createdPlacementIdForApp8}/cancel`,
      {},
      { headers: staffHeaders }
    );
    assertErrorContract(reCancelApp8, 409, 'PLACEMENT_ALREADY_CANCELLED', 'Double cancel placement');

    // 2. Place candidate2 into IOC-JB-2026-09 -> cancel -> double-cancel 409 -> re-place into new batch IOC-JB-2026-12 -> 201
    await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
    const tempAppId = await createTempHiredApplication(JOB_13_ID, CANDIDATE2_USER_ID);
    try {
      const firstPlace = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
        { jobId: JOB_13_ID, userId: CANDIDATE2_USER_ID, batchId: BATCH_09 },
        { headers: staffHeaders }
      );
      assert.strictEqual(firstPlace.status, 201, `Initial candidate2 placement failed: ${firstPlace.rawText}`);
      const firstPlacementId = firstPlace.body.id;
      tempPlacementIds.push(firstPlacementId);
      assert.strictEqual(firstPlace.body.status, 'PLACED');
      assert.strictEqual(firstPlace.body.batchId, BATCH_09);

      const cancelFirst = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/internship-placements/${firstPlacementId}/cancel`,
        {},
        { headers: staffHeaders }
      );
      assert.strictEqual(cancelFirst.status, 200);
      assert.strictEqual(cancelFirst.body.status, 'CANCELLED');

      const cancelTwice = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/internship-placements/${firstPlacementId}/cancel`,
        {},
        { headers: staffHeaders }
      );
      assertErrorContract(cancelTwice, 409, 'PLACEMENT_ALREADY_CANCELLED', 'Re-cancel candidate2 placement');

      const rePlace = await http.post(
        `${FRONTEND_BASE_URL}/api/v1/staff/internship-placements`,
        { jobId: JOB_13_ID, userId: CANDIDATE2_USER_ID, batchId: BATCH_12 },
        { headers: staffHeaders }
      );
      assert.strictEqual(rePlace.status, 201, `Re-placement into new batchId failed: ${rePlace.rawText}`);
      tempPlacementIds.push(rePlace.body.id);
      assert.notStrictEqual(rePlace.body.id, firstPlacementId, 'Re-placement must create a fresh placement record');
      assert.strictEqual(rePlace.body.applicationId, tempAppId);
      assert.strictEqual(rePlace.body.batchId, BATCH_12);
      assert.strictEqual(rePlace.body.status, 'PLACED');
    } finally {
      // Restore clean V70 baseline for job 13 and mock state
      await cleanupTrackedRecords();
      await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
    }

    const demandsRestored = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/internship-demands`, { headers: staffHeaders });
    assert.strictEqual(demandsRestored.status, 200);
    const job13 = demandsRestored.body.find((d) => d.jobId === JOB_13_ID);
    assert.strictEqual(job13.hiredWaitingPlacement, 1, 'Cleaned V70 baseline must restore job 13 waiting=1');
    assert.deepStrictEqual(job13.activePlacements, [], 'Cleaned V70 baseline must restore job 13 activePlacements=[]');
  });

  it('TC-T1-TT02-07: Should enforce tenant isolation on GET /companies/me/interns (Company 1 HR vs hr2) and expose TT-01 metrics', async () => {
    assert.ok(
      backendOnline && frontendOnline && mockOnline && mailpitOnline && postgresAvailable,
      'Backend, frontend proxy, mock, Mailpit, and Postgres must be reachable'
    );

    const staffHeaders = authHeaders(staff1.token);
    const hrEmail = nextEmail('hr-tt02-co1');

    try {
      // 1. Create temporary active HR for Company 1 via Mailpit OTP + forced password change
      const createHrRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/companies/1/hr-accounts`,
        { email: hrEmail, fullName: 'Trần Thị Thu Trang' },
        { headers: staffHeaders, timeoutMs: 8000 }
      );
      assert.strictEqual(createHrRes.status, 201, `Create Company 1 HR failed: ${createHrRes.rawText}`);
      if (typeof createHrRes.body?.id === 'number') {
        tempUserIds.push(createHrRes.body.id);
      }

      const listBody = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, hrEmail, {
        maxRetries: 25,
        intervalMs: 150
      });
      assert.ok(listBody?.messages?.length >= 1, `Mailpit did not receive onboarding email for ${hrEmail}`);

      const detailRes = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${listBody.messages[0].ID}`);
      assert.strictEqual(detailRes.status, 200);
      const tempPassword = extractTempPasswordFromEmail(detailRes.body);

      const firstLogin = await loginUser(BACKEND_BASE_URL, hrEmail, tempPassword);
      assert.strictEqual(firstLogin.mustChangePassword, true);
      if (typeof firstLogin.user?.id === 'number' && !tempUserIds.includes(firstLogin.user.id)) {
        tempUserIds.push(firstLogin.user.id);
      }

      const changePwRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/auth/change-password`,
        { oldPassword: tempPassword, newPassword: HR_NEW_PASSWORD },
        { headers: authHeaders(firstLogin.token) }
      );
      assert.strictEqual(changePwRes.status, 200, `HR change-password failed: ${changePwRes.rawText}`);

      const activeHrCo1 = await loginUser(BACKEND_BASE_URL, hrEmail, HR_NEW_PASSWORD);
      assert.strictEqual(activeHrCo1.mustChangePassword, false);

      // 2. Sync TT-01 data for candidate1 (lms-sv-001) and place candidate1 temporarily on Company 1 job 14 (IOC-JB-2026-09)
      const syncCand1 = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/internships`, {
        headers: authHeaders(cand1.token)
      });
      assert.strictEqual(syncCand1.status, 200, `Sync candidate1 TT-01 failed: ${syncCand1.rawText}`);
      assert.strictEqual(syncCand1.body.length, 1);

      await createTempHiredApplication(JOB_14_ID, CANDIDATE1_USER_ID);
      const placeCand1Res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/internship-placements`,
        { jobId: JOB_14_ID, userId: CANDIDATE1_USER_ID, batchId: BATCH_09 },
        { headers: staffHeaders }
      );
      assert.strictEqual(placeCand1Res.status, 201, `Place candidate1 failed: ${placeCand1Res.rawText}`);
      tempPlacementIds.push(placeCand1Res.body.id);

      // 3. Company 1 HR sees Company 1 interns with TT-01 progress metrics; hr2 (Company 2) sees []
      const [co1Direct, co1Proxy, co2Direct, co2Proxy] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns`, { headers: authHeaders(activeHrCo1.token) }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/companies/me/interns`, { headers: authHeaders(activeHrCo1.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns`, { headers: authHeaders(hr2.token) }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/companies/me/interns`, { headers: authHeaders(hr2.token) })
      ]);

      assert.strictEqual(co1Direct.status, 200, `Company 1 HR /me/interns failed: ${co1Direct.rawText}`);
      assert.strictEqual(co1Proxy.status, 200);
      assert.deepStrictEqual(co1Direct.body, co1Proxy.body, ':8080 and :3000 /companies/me/interns must match');

      const cand3Row = co1Direct.body.find((i) => i.userId === CANDIDATE3_USER_ID);
      assert.ok(cand3Row, 'Company 1 HR must see V70 seeded candidate3 intern');
      assert.strictEqual(cand3Row.jobId, JOB_14_ID);
      assert.strictEqual(cand3Row.batchId, BATCH_09);

      const cand1Row = co1Direct.body.find((i) => i.userId === CANDIDATE1_USER_ID);
      assert.ok(cand1Row, 'Company 1 HR must see candidate1 intern with TT-01 metrics');
      assert.strictEqual(cand1Row.batchId, BATCH_09);
      assert.strictEqual(cand1Row.batchName, 'IOC Java Backend 09/2026');
      assert.strictEqual(cand1Row.mentorEmail, 'mentor1@rikkeijobs.test');
      assert.strictEqual(cand1Row.acceptedTaskCount, 3);
      assert.strictEqual(Number(cand1Row.progressScore), 8.5);
      assert.strictEqual(Number(cand1Row.finalScore), 8.5);

      assert.strictEqual(co2Direct.status, 200);
      assert.strictEqual(co2Proxy.status, 200);
      assert.deepStrictEqual(co2Direct.body, [], 'hr2 (Company 2) must see zero Company 1 interns');
      assert.deepStrictEqual(co2Proxy.body, [], 'hr2 (Company 2) proxy must see zero Company 1 interns');
    } finally {
      await cleanupTrackedRecords();
      await http.post(`${MOCK_BASE_URL}/mock/reset`, {});
    }
  });
});
