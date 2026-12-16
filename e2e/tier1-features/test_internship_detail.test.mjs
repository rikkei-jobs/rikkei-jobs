// Tier 1: Feature Coverage — TT-03 IOC Internship Detail, Public /p/{token} & HR Intern Detail (Opaque-Box)
// Verifies V72 seeded tasks & in-progress batch, weekly ISO Monday bucketing (Asia/Ho_Chi_Minh),
// DG-01 SUBMITTED mentor comments vs DRAFT exclusion, zero-email PII public /p/{token} view,
// Company 1 HR vs Company 2 hr2 tenant isolation, and full 5-role RBAC + MUST_CHANGE_PASSWORD + 400/404 guards.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MAILPIT_BASE_URL,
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

const CAND1_PUBLIC_TOKEN = 'hs04-dev-cand1-backend-token-01';
const BATCH_09 = 'IOC-JB-2026-09';
const BATCH_09_NAME = 'IOC Java Backend 09/2026';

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
    `${label}: error message must have Vietnamese diacritics, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must contain zero emoji`
  );
}

describe('Tier 1: TT-03 Internship Detail & HR Intern Progress (Opaque-Box)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;

  let cand1 = null;
  let cand2 = null;
  let cand3 = null;
  let hr1 = null;
  let hr2 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  const tempUserIds = [];

  async function cleanupTempUsers() {
    if (!postgresAvailable || tempUserIds.length === 0) return;
    const ids = [...new Set(tempUserIds.filter((id) => Number.isInteger(id) && id > 9))];
    if (ids.length > 0) {
      await execPostgres(`DELETE FROM users WHERE id IN (${ids.join(',')});`);
    }
    tempUserIds.length = 0;
  }

  async function restoreCand1Private() {
    if (!backendOnline || !cand1) return;
    const visRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
      headers: authHeaders(cand1.token)
    });
    if (visRes.status !== 200) return;
    const vis = visRes.body?.visibility;
    if (vis === 'PENDING' || vis === 'PUBLIC' || vis === 'REJECTED') {
      const withdrawRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`,
        {},
        { headers: authHeaders(cand1.token) }
      );
      assert.strictEqual(withdrawRes.status, 200, `Restore cand1 PRIVATE failed: ${withdrawRes.rawText}`);
    }
  }

  before(async () => {
    [backendOnline, frontendOnline, mailpitOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(MAILPIT_BASE_URL)
    ]);

    try {
      const probe = await execPostgres('SELECT 1;');
      postgresAvailable = probe === '1';
    } catch {
      postgresAvailable = false;
    }

    if (backendOnline) {
      // Use password login to preserve shared /api/v1/auth/sso IP budget across suites;
      // never mutate hr1 (mustChangePassword=true).
      [cand1, cand2, cand3, hr1, hr2, mentor1, staff1, admin1] = await Promise.all([
        loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate3@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
      ]);
    }
  });

  after(async () => {
    await restoreCand1Private();
    await cleanupTempUsers();
  });

  it('TC-T1-TT03-01: Should return candidate1 internship 1 detail with 3 weekly tasks, avg 8.5, finalScore 8.5, inProgress=false, and DG-01 mentorComments across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const [directRes, proxyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`, {
        headers: authHeaders(cand1.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`, {
        headers: authHeaders(cand1.token)
      })
    ]);

    assert.strictEqual(directRes.status, 200, `Direct GET cand1 internship 1 failed: ${directRes.rawText}`);
    assert.strictEqual(proxyRes.status, 200, `Proxy GET cand1 internship 1 failed: ${proxyRes.rawText}`);
    assert.deepStrictEqual(directRes.body, proxyRes.body, ':8080 and :3000 internship detail must match');

    const body = directRes.body;
    assert.strictEqual(body.id, 1);
    assert.strictEqual(body.userId, cand1.user.id);
    assert.strictEqual(body.batchId, BATCH_09);
    assert.strictEqual(body.batchName, BATCH_09_NAME);
    assert.strictEqual(body.acceptedTaskCount, 3);
    assert.strictEqual(Number(body.averageAcceptedScore), 8.5);
    assert.strictEqual(Number(body.finalScore), 8.5);
    assert.strictEqual(body.inProgress, false);

    assert.deepStrictEqual(body.weeklyAcceptedTasks, [
      { weekStart: '2026-09-21', weekLabel: '21/09', acceptedCount: 1 },
      { weekStart: '2026-10-05', weekLabel: '05/10', acceptedCount: 1 },
      { weekStart: '2026-10-19', weekLabel: '19/10', acceptedCount: 1 }
    ]);

    assert.ok(Array.isArray(body.tasks), 'tasks must be an array');
    assert.strictEqual(body.tasks.length, 3);

    assert.ok(Array.isArray(body.mentorComments) && body.mentorComments.length >= 1, 'DG-01 SUBMITTED mentorComments must be non-empty');
    for (const comment of body.mentorComments) {
      assert.strictEqual(typeof comment.evaluationId, 'number');
      assert.strictEqual(comment.mentorName, 'Phạm Quốc Dũng');
      assert.ok(
        comment.batchId === BATCH_09 || comment.batchId === '1',
        `Expected mentorComment batchId to match ${BATCH_09} or legacy '1', got "${comment.batchId}"`
      );
      assert.ok(typeof comment.overallComment === 'string' && comment.overallComment.trim().length > 0);
      assert.ok(typeof comment.submittedAt === 'string' && !Number.isNaN(Date.parse(comment.submittedAt)));
    }
  });

  it('TC-T1-TT03-02: Should return candidate3 V72 in-progress internship 2 with finalScore=null, inProgress=true, 2-week chart (2,1), and DRAFT evaluation excluded', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const [directRes, proxyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand3.user.id}/internships/2`, {
        headers: authHeaders(cand3.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/${cand3.user.id}/internships/2`, {
        headers: authHeaders(cand3.token)
      })
    ]);

    assert.strictEqual(directRes.status, 200, `Direct GET cand3 internship 2 failed: ${directRes.rawText}`);
    assert.strictEqual(proxyRes.status, 200, `Proxy GET cand3 internship 2 failed: ${proxyRes.rawText}`);
    assert.deepStrictEqual(directRes.body, proxyRes.body, ':8080 and :3000 cand3 detail must match');

    const body = directRes.body;
    assert.strictEqual(body.id, 2);
    assert.strictEqual(body.userId, cand3.user.id);
    assert.strictEqual(body.batchId, BATCH_09);
    assert.strictEqual(body.finalScore, null);
    assert.strictEqual(body.inProgress, true);
    assert.strictEqual(body.acceptedTaskCount, 3);
    assert.strictEqual(Number(body.averageAcceptedScore), 8.5);

    assert.deepStrictEqual(body.weeklyAcceptedTasks, [
      { weekStart: '2026-10-12', weekLabel: '12/10', acceptedCount: 2 },
      { weekStart: '2026-10-19', weekLabel: '19/10', acceptedCount: 1 }
    ]);

    assert.strictEqual(body.tasks.length, 3);
    assert.deepStrictEqual(
      body.tasks.map((t) => t.title),
      [
        'Thiết kế schema thực tập IOC',
        'Xây dựng API chi tiết thực tập',
        'Viết kiểm thử tích hợp API'
      ]
    );
    assert.deepStrictEqual(body.mentorComments, [], 'DRAFT DG-01 evaluation for candidate3 must be excluded');
  });

  it('TC-T1-TT03-03: Should expose sanitized TT-03 internship detail on public /p/{token} when candidate1 is PUBLIC with zero email PII', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    try {
      const pubRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
        { consent: true },
        { headers: authHeaders(cand1.token) }
      );
      assert.strictEqual(pubRes.status, 200, `cand1 publish failed: ${pubRes.rawText}`);

      const appRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/profiles/${cand1.user.id}/approve`,
        {},
        { headers: authHeaders(staff1.token) }
      );
      assert.strictEqual(appRes.status, 200, `staff approve cand1 failed: ${appRes.rawText}`);

      const [directRes, proxyRes, spaRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/public/profiles/${CAND1_PUBLIC_TOKEN}`),
        http.get(`${FRONTEND_BASE_URL}/api/v1/public/profiles/${CAND1_PUBLIC_TOKEN}`),
        http.get(`${FRONTEND_BASE_URL}/p/${CAND1_PUBLIC_TOKEN}`)
      ]);

      assert.strictEqual(directRes.status, 200, `Direct GET /public/profiles/${CAND1_PUBLIC_TOKEN} failed: ${directRes.rawText}`);
      assert.strictEqual(proxyRes.status, 200);
      assert.deepStrictEqual(directRes.body, proxyRes.body, ':8080 and :3000 public profile must match');

      assert.strictEqual(spaRes.status, 200, 'Public /p/{token} SPA route must return 200');
      assert.ok((spaRes.headers.get('content-type') || '').toLowerCase().includes('text/html'));

      // Strict PII guard: zero "email", "mentorEmail", or "@" anywhere in raw payload
      assert.ok(!directRes.rawText.includes('"email"'), 'Public profile raw response must not contain "email"');
      assert.ok(!directRes.rawText.includes('mentorEmail'), 'Public profile raw response must not contain mentorEmail');
      assert.ok(!directRes.rawText.includes('@'), 'Public profile raw response must not leak @ addresses');

      assert.strictEqual(directRes.body.publicVisible, true);
      assert.strictEqual(directRes.body.internships.length, 1);

      const item = directRes.body.internships[0];
      assert.strictEqual(item.id, 1);
      assert.strictEqual(item.batchId, BATCH_09);
      assert.strictEqual(item.batchName, BATCH_09_NAME);
      assert.strictEqual(item.mentorDisplay, 'Phạm Quốc Dũng');
      assert.strictEqual(item.mentorDisplay.includes('@'), false);
      assert.strictEqual(item.inProgress, false);
      assert.strictEqual(Number(item.finalScore), 8.5);
      assert.strictEqual(Number(item.averageAcceptedScore), 8.5);
      assert.strictEqual(item.acceptedTaskCount, 3);
      assert.deepStrictEqual(item.weeklyAcceptedTasks, [
        { weekStart: '2026-09-21', weekLabel: '21/09', acceptedCount: 1 },
        { weekStart: '2026-10-05', weekLabel: '05/10', acceptedCount: 1 },
        { weekStart: '2026-10-19', weekLabel: '19/10', acceptedCount: 1 }
      ]);
      assert.strictEqual(item.tasks.length, 3);
      assert.ok(Array.isArray(item.mentorComments) && item.mentorComments.length >= 1);
    } finally {
      await restoreCand1Private();
    }
  });

  it('TC-T1-TT03-04: Should return 404 for hr2 on Company 1 intern and private candidate internships, and 400 VALIDATION_ERROR on invalid IDs', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const hr2Headers = authHeaders(hr2.token);
    const cand1Headers = authHeaders(cand1.token);

    // hr2 (Company 2) opening Company 1's intern (cand3) -> 404 NOT_FOUND (indistinguishable from missing user)
    const [hr2Co1Intern, hr2MissingIntern] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`, { headers: hr2Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns/999999`, { headers: hr2Headers })
    ]);
    assertErrorContract(hr2Co1Intern, 404, 'NOT_FOUND', 'hr2 GET Company 1 intern cand3');
    assertErrorContract(hr2MissingIntern, 404, 'NOT_FOUND', 'hr2 GET missing intern 999999');
    assert.strictEqual(hr2Co1Intern.rawText, hr2MissingIntern.rawText, 'Cross-company 404 must match missing intern 404');

    // hr2 opening private/rejected candidate internships -> 404 NOT_FOUND (indistinguishable from missing user)
    const [hr2PrivateCand1, hr2RejectedCand3, hr2MissingProfile] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`, { headers: hr2Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand3.user.id}/internships/2`, { headers: hr2Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/999999/internships/1`, { headers: hr2Headers })
    ]);
    assertErrorContract(hr2PrivateCand1, 404, 'NOT_FOUND', 'hr2 GET private cand1 internship');
    assertErrorContract(hr2RejectedCand3, 404, 'NOT_FOUND', 'hr2 GET rejected cand3 internship');
    assertErrorContract(hr2MissingProfile, 404, 'NOT_FOUND', 'hr2 GET missing profile internship');
    assert.strictEqual(hr2PrivateCand1.rawText, hr2MissingProfile.rawText);
    assert.strictEqual(hr2RejectedCand3.rawText, hr2MissingProfile.rawText);

    // Invalid IDs (0, -1, abc) -> 400 VALIDATION_ERROR across both endpoints
    for (const badId of ['0', '-1', 'abc']) {
      const [badCompanyIntern, badProfileUser, badProfileBatch] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns/${badId}`, { headers: hr2Headers }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${badId}/internships/1`, { headers: cand1Headers }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/${badId}`, { headers: cand1Headers })
      ]);
      assertErrorContract(badCompanyIntern, 400, 'VALIDATION_ERROR', `Invalid /companies/me/interns/${badId}`);
      assertErrorContract(badProfileUser, 400, 'VALIDATION_ERROR', `Invalid /profiles/${badId}/internships/1`);
      assertErrorContract(badProfileBatch, 400, 'VALIDATION_ERROR', `Invalid /profiles/${cand1.user.id}/internships/${badId}`);
    }
  });

  it('TC-T1-TT03-05: Should allow Company 1 HR (Mailpit-provisioned, keeping hr1 untouched) to read /companies/me/interns/{cand3Id} with weekly [2,1], 3 tasks, and mentorComments=[]', async () => {
    assert.ok(
      backendOnline && frontendOnline && mailpitOnline && postgresAvailable,
      'Backend, frontend proxy, Mailpit, and Postgres must be reachable'
    );

    const staffHeaders = authHeaders(staff1.token);
    const hrEmail = nextEmail('hr-tt03-co1');

    try {
      const createHrRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/companies/1/hr-accounts`,
        { email: hrEmail, fullName: 'Nguyễn Minh Hằng' },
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

      const [directRes, proxyRes, spaRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`, {
          headers: authHeaders(activeHrCo1.token)
        }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`, {
          headers: authHeaders(activeHrCo1.token)
        }),
        http.get(`${FRONTEND_BASE_URL}/hr/interns/${cand3.user.id}`)
      ]);

      assert.strictEqual(directRes.status, 200, `Company 1 HR GET /companies/me/interns/${cand3.user.id} failed: ${directRes.rawText}`);
      assert.strictEqual(proxyRes.status, 200);
      assert.deepStrictEqual(directRes.body, proxyRes.body, ':8080 and :3000 company intern detail must match');

      assert.strictEqual(spaRes.status, 200, 'SPA route /hr/interns/:userId must return 200');
      assert.ok((spaRes.headers.get('content-type') || '').toLowerCase().includes('text/html'));

      const intern = directRes.body;
      assert.strictEqual(intern.userId, cand3.user.id);
      assert.strictEqual(intern.fullName, 'Lê Minh Châu');
      assert.strictEqual(intern.email, 'candidate3@rikkeijobs.test');
      assert.strictEqual(intern.lmsUserId, 'lms-sv-003');
      assert.strictEqual(intern.companyId, 1);

      assert.strictEqual(Array.isArray(intern.batches), true);
      assert.strictEqual(intern.batches.length, 1);
      const batch = intern.batches[0];
      assert.strictEqual(batch.jobId, 14);
      assert.strictEqual(batch.batchId, BATCH_09);
      assert.strictEqual(batch.batchName, BATCH_09_NAME);
      assert.strictEqual(batch.placementStatus, 'PLACED');
      assert.strictEqual(batch.internshipId, 2);
      assert.strictEqual(batch.inProgress, true);
      assert.strictEqual(batch.finalScore, null);
      assert.strictEqual(batch.acceptedTaskCount, 3);
      assert.strictEqual(Number(batch.averageAcceptedScore), 8.5);
      assert.deepStrictEqual(
        batch.weeklyAcceptedTasks.map((w) => w.acceptedCount),
        [2, 1]
      );
      assert.strictEqual(batch.tasks.length, 3);
      assert.deepStrictEqual(batch.mentorComments, []);
    } finally {
      await cleanupTempUsers();
    }
  });

  it('TC-T1-TT03-06: Should enforce RBAC (401 anonymous, 403 CANDIDATE/MENTOR/STAFF/ADMIN/hr1, 404 candidate2 IDOR) across both endpoints', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // Anonymous -> 401 UNAUTHORIZED
    for (const url of [
      `${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`,
      `${FRONTEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`,
      `${BACKEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`,
      `${FRONTEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`
    ]) {
      const anonRes = await http.get(url);
      assertErrorContract(anonRes, 401, 'UNAUTHORIZED', `Anonymous ${url}`);
    }

    // CANDIDATE on /companies/me/interns/{id} -> 403 FORBIDDEN
    const candOnCompanyRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`,
      { headers: authHeaders(cand1.token) }
    );
    assertErrorContract(candOnCompanyRes, 403, 'FORBIDDEN', 'CANDIDATE GET /companies/me/interns/{id}');

    // MENTOR, STAFF, ADMIN -> 403 FORBIDDEN on both endpoints
    for (const [roleName, session] of [
      ['MENTOR', mentor1],
      ['STAFF', staff1],
      ['ADMIN', admin1]
    ]) {
      const h = authHeaders(session.token);
      const [profileRes, companyRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`, { headers: h }),
        http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`, { headers: h })
      ]);
      assertErrorContract(profileRes, 403, 'FORBIDDEN', `${roleName} GET /profiles/{userId}/internships/{id}`);
      assertErrorContract(companyRes, 403, 'FORBIDDEN', `${roleName} GET /companies/me/interns/{id}`);
    }

    // hr1 (mustChangePassword=true) -> 403 MUST_CHANGE_PASSWORD on both endpoints
    assert.strictEqual(hr1.mustChangePassword, true, 'hr1 must keep mustChangePassword=true');
    const hr1Headers = authHeaders(hr1.token);
    const [hr1ProfileRes, hr1CompanyRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand2.user.id}/internships/1`, { headers: hr1Headers }),
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/interns/${cand3.user.id}`, { headers: hr1Headers })
    ]);
    assertErrorContract(hr1ProfileRes, 403, 'MUST_CHANGE_PASSWORD', 'hr1 GET /profiles/{userId}/internships/{id}');
    assertErrorContract(hr1CompanyRes, 403, 'MUST_CHANGE_PASSWORD', 'hr1 GET /companies/me/interns/{id}');

    // candidate2 on candidate1 internship detail -> 404 NOT_FOUND
    const cand2OnCand1 = await http.get(
      `${BACKEND_BASE_URL}/api/v1/profiles/${cand1.user.id}/internships/1`,
      { headers: authHeaders(cand2.token) }
    );
    assertErrorContract(cand2OnCand1, 404, 'NOT_FOUND', 'candidate2 GET candidate1 internship 1');
  });
});
