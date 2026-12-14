// Tier 1: Feature Coverage — UT-07 Offer & Onboarding Lifecycle (Opaque-Box)
// Verifies seeded V64 baseline (candidate1 offer 1/2 & employment_record 1) read-only without mutating V22/V24/V64,
// complete 7-endpoint RBAC matrix (401/403 incl. hr1 MUST_CHANGE_PASSWORD & STAFF read-only vs HR mutations),
// byte-identical 404 cross-candidate & cross-company IDOR, eligibility & validation guards (409/400),
// Mailpit Vietnamese HTML-escaped offer notification email with CTA /candidate/offers (zero emoji),
// decline with mandatory reason (400/200/409 + HR sees declineReason),
// accept -> HIRED + employment_records + other open apps untouched + confirm-onboard idempotency,
// overdue EXPIRED read consistency & 409 OFFER_EXPIRED blocking, and concurrent offer/accept safety.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
  MOCK_BASE_URL,
  MAILPIT_BASE_URL,
  SERVICE_KEY,
  isReachable
} from '../config.mjs';
import { http, fetchMailpitMessagesWithRetry } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const CANDIDATE2_USER_ID = 2;
const CANDIDATE3_USER_ID = 3;
const CANDIDATE3_EMAIL = 'candidate3@rikkeijobs.test';
const COMPANY2_OPEN_JOB_ID = 2;
const COMPANY2_SECOND_JOB_ID = 8;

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

function futureIso(daysFromNow = 7) {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString();
}

function futureDate(daysFromNow = 14) {
  return new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function buildValidOfferPayload(overrides = {}) {
  return {
    position: 'Backend Java Engineer',
    salary: '24.000.000 VND / tháng',
    startDate: futureDate(14),
    workLocation: 'Tầng 8, Tòa nhà FPT, Duy Tân, Hà Nội',
    note: 'Thử việc 2 tháng hưởng 100% lương.',
    responseDeadline: futureIso(7),
    ...overrides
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

describe('Tier 1: UT-07 Offer & Onboarding Lifecycle', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mockOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;

  let cand1;
  let cand2;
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
    status = 'INTERVIEW',
    coverLetter = 'Hồ sơ kiểm thử E2E UT-07'
  } = {}) {
    assert.ok(postgresAvailable, 'rikkei-postgres must be reachable for UT-07 fixture setup');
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
      `DELETE FROM employment_records WHERE application_id IN (${idList}); ` +
        `DELETE FROM offers WHERE application_id IN (${idList}); ` +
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
    }
  }

  async function withPassedInterviewApplication({
    jobId = COMPANY2_OPEN_JOB_ID,
    userId = CANDIDATE3_USER_ID,
    roundName = 'Vòng 1: Đánh giá chuyên môn'
  } = {}, fn) {
    return withTempApplication({ jobId, userId, status: 'INTERVIEW' }, async (appId) => {
      const roundRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/rounds`,
        {
          name: roundName,
          interviewerEmail: 'interviewer@fpt.example.test',
          scheduledAt: futureIso(1)
        },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(roundRes.status, 201, `Create interview round failed: ${roundRes.rawText}`);

      const passRes = await http.put(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/rounds/${roundRes.body.id}`,
        { result: 'PASS', score: 90, note: 'Đạt yêu cầu tuyển dụng', version: 0 },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(passRes.status, 200, `Update round PASS failed: ${passRes.rawText}`);
      return fn(appId);
    });
  }

  before(async () => {
    [backendOnline, frontendOnline, mockOnline, mailpitOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MOCK_BASE_URL}/mock/requests`),
      isReachable(`${MAILPIT_BASE_URL}/api/v1/info`)
    ]);

    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');
    assert.ok(mockOnline, 'Mock LMS service must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    const probe = await execPostgres('SELECT 1;');
    postgresAvailable = probe === '1';
    assert.ok(postgresAvailable, 'rikkei-postgres must be reachable');

    [cand1, cand2, mentor1, staff1, admin1, hr1, hr2, cand3] = await Promise.all([
      loginViaMockSso('lms-sv-001'),
      loginViaMockSso('lms-sv-002'),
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
    assert.strictEqual(cand2.user.id, CANDIDATE2_USER_ID, 'candidate2 must resolve to user_id=2');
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

  it('TC-T1-UT07-01: Should preserve V64 seeded offers and employment record for candidate1 with :3000 proxy parity', async () => {
    const [offersBackend, offersProxy, offer1Detail, empBackend, empProxy, cand2Offers, cand2Emp] =
      await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/me/offers`, { headers: authHeaders(cand1.token) }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/me/offers`, { headers: authHeaders(cand1.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/me/offers/1`, { headers: authHeaders(cand1.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/me/employment-records`, { headers: authHeaders(cand1.token) }),
        http.get(`${FRONTEND_BASE_URL}/api/v1/me/employment-records`, { headers: authHeaders(cand1.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/me/offers`, { headers: authHeaders(cand2.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/me/employment-records`, { headers: authHeaders(cand2.token) })
      ]);

    assert.strictEqual(offersBackend.status, 200);
    assert.strictEqual(offersProxy.status, 200);
    assert.deepStrictEqual(offersBackend.body, offersProxy.body, ':8080 and :3000 GET /me/offers must match');
    assert.strictEqual(offersBackend.body.length, 2, 'candidate1 must have 2 seeded V64 offers');

    const [offer1, offer2] = offersBackend.body;
    assert.strictEqual(offer1.id, 1);
    assert.strictEqual(offer1.applicationId, 4);
    assert.strictEqual(offer1.companyId, 3);
    assert.strictEqual(offer1.status, 'SENT');
    assert.strictEqual(offer1.position, 'Backend Engineer (Spring Boot)');
    assert.strictEqual(offer1.respondedAt, null);
    assert.strictEqual(offer1.declineReason, null);
    assert.strictEqual(offer1.confirmedAt, null);

    assert.strictEqual(offer2.id, 2);
    assert.strictEqual(offer2.applicationId, 5);
    assert.strictEqual(offer2.companyId, 4);
    assert.strictEqual(offer2.status, 'ACCEPTED');
    assert.ok(offer2.respondedAt, 'Seeded ACCEPTED offer 2 must have respondedAt');
    assert.strictEqual(offer2.confirmedAt, null);

    assert.strictEqual(offer1Detail.status, 200);
    assert.strictEqual(offer1Detail.body.id, 1);
    assert.strictEqual(offer1Detail.body.status, 'SENT');

    assert.strictEqual(empBackend.status, 200);
    assert.strictEqual(empProxy.status, 200);
    assert.deepStrictEqual(empBackend.body, empProxy.body, ':8080 and :3000 GET /me/employment-records must match');
    assert.strictEqual(empBackend.body.length, 1, 'candidate1 must have 1 seeded V64 employment record');
    assert.strictEqual(empBackend.body[0].id, 1);
    assert.strictEqual(empBackend.body[0].applicationId, 5);
    assert.strictEqual(empBackend.body[0].companyId, 4);
    assert.strictEqual(empBackend.body[0].jobId, 4);
    assert.strictEqual(empBackend.body[0].position, 'Frontend Developer (ReactJS)');
    assert.ok(typeof empBackend.body[0].companyName === 'string' && empBackend.body[0].companyName.length > 0);
    assert.strictEqual(empBackend.body[0].confirmedAt, null);

    assert.strictEqual(cand2Offers.status, 200);
    assert.deepStrictEqual(cand2Offers.body, []);
    assert.strictEqual(cand2Emp.status, 200);
    assert.deepStrictEqual(cand2Emp.body, []);
  });

  it('TC-T1-UT07-02: Should enforce 401/403 RBAC matrix across all 7 UT-07 endpoints and allow STAFF read-only detail', async () => {
    const candidateEndpoints = [
      { name: 'GET /me/offers', send: (h) => http.get(`${BACKEND_BASE_URL}/api/v1/me/offers`, { headers: h }) },
      { name: 'GET /me/offers/1', send: (h) => http.get(`${BACKEND_BASE_URL}/api/v1/me/offers/1`, { headers: h }) },
      { name: 'POST /me/offers/1/accept', send: (h) => http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/1/accept`, undefined, { headers: h }) },
      { name: 'POST /me/offers/1/decline', send: (h) => http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/1/decline`, { reason: 'RBAC probe' }, { headers: h }) },
      { name: 'GET /me/employment-records', send: (h) => http.get(`${BACKEND_BASE_URL}/api/v1/me/employment-records`, { headers: h }) }
    ];

    const hrEndpoints = [
      { name: 'POST /applications/4/offer', send: (h) => http.post(`${BACKEND_BASE_URL}/api/v1/applications/4/offer`, buildValidOfferPayload(), { headers: h }) },
      { name: 'POST /applications/4/offer/confirm-onboard', send: (h) => http.post(`${BACKEND_BASE_URL}/api/v1/applications/4/offer/confirm-onboard`, undefined, { headers: h }) }
    ];

    for (const ep of [...candidateEndpoints, ...hrEndpoints]) {
      const anonRes = await ep.send({});
      assertErrorResponse(anonRes, 401, 'UNAUTHORIZED', `Anonymous ${ep.name}`);

      const hr1Res = await ep.send(authHeaders(hr1.token));
      assertErrorResponse(hr1Res, 403, 'MUST_CHANGE_PASSWORD', `hr1 MUST_CHANGE_PASSWORD ${ep.name}`);
    }

    for (const [roleName, actor] of [['HR(hr2)', hr2], ['MENTOR', mentor1], ['STAFF', staff1], ['ADMIN', admin1]]) {
      for (const ep of candidateEndpoints) {
        const res = await ep.send(authHeaders(actor.token));
        assertErrorResponse(res, 403, 'FORBIDDEN', `${roleName} on ${ep.name}`);
      }
    }

    for (const [roleName, actor] of [['CANDIDATE(cand1)', cand1], ['CANDIDATE(cand2)', cand2], ['MENTOR', mentor1], ['STAFF', staff1], ['ADMIN', admin1]]) {
      for (const ep of hrEndpoints) {
        const res = await ep.send(authHeaders(actor.token));
        assertErrorResponse(res, 403, 'FORBIDDEN', `${roleName} on ${ep.name}`);
      }
    }

    // STAFF retains read-only access on GET /api/v1/applications/{id} including offer object
    const staffReadRes = await http.get(`${BACKEND_BASE_URL}/api/v1/applications/4`, {
      headers: authHeaders(staff1.token)
    });
    assert.strictEqual(staffReadRes.status, 200, `STAFF GET /applications/4 failed: ${staffReadRes.rawText}`);
    assert.strictEqual(staffReadRes.body.id, 4);
    assert.strictEqual(staffReadRes.body.status, 'OFFER');
    assert.strictEqual(staffReadRes.body.canSendOffer, false);
    assert.ok(staffReadRes.body.offer && staffReadRes.body.offer.id === 1, 'STAFF detail must include offer 1');
    assert.strictEqual(staffReadRes.body.offer.status, 'SENT');
  });

  it('TC-T1-UT07-03: Should return byte-identical 404 NOT_FOUND for cross-candidate and cross-company HR IDOR probes', async () => {
    const missingGet = await http.get(`${BACKEND_BASE_URL}/api/v1/me/offers/999999`, {
      headers: authHeaders(cand2.token)
    });
    const missingAccept = await http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/999999/accept`, undefined, {
      headers: authHeaders(cand2.token)
    });
    const missingDecline = await http.post(
      `${BACKEND_BASE_URL}/api/v1/me/offers/999999/decline`,
      { reason: 'Missing IDOR probe' },
      { headers: authHeaders(cand2.token) }
    );
    assertErrorResponse(missingGet, 404, 'NOT_FOUND', 'cand2 missing offer 999999');
    assertErrorResponse(missingAccept, 404, 'NOT_FOUND', 'cand2 missing accept 999999');
    assertErrorResponse(missingDecline, 404, 'NOT_FOUND', 'cand2 missing decline 999999');

    for (const [label, candActor] of [['cand2', cand2], ['cand3', cand3]]) {
      const idorGet = await http.get(`${BACKEND_BASE_URL}/api/v1/me/offers/1`, {
        headers: authHeaders(candActor.token)
      });
      const idorAccept = await http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/1/accept`, undefined, {
        headers: authHeaders(candActor.token)
      });
      const idorDecline = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/offers/1/decline`,
        { reason: 'IDOR decline probe' },
        { headers: authHeaders(candActor.token) }
      );
      assertErrorResponse(idorGet, 404, 'NOT_FOUND', `${label} GET offer 1 IDOR`);
      assertErrorResponse(idorAccept, 404, 'NOT_FOUND', `${label} accept offer 1 IDOR`);
      assertErrorResponse(idorDecline, 404, 'NOT_FOUND', `${label} decline offer 1 IDOR`);
      assert.strictEqual(idorGet.rawText, missingGet.rawText, `${label} GET offer IDOR 404 must be byte-identical`);
      assert.strictEqual(idorAccept.rawText, missingAccept.rawText, `${label} accept offer IDOR 404 must be byte-identical`);
      assert.strictEqual(idorDecline.rawText, missingDecline.rawText, `${label} decline offer IDOR 404 must be byte-identical`);
    }

    // Non-positive IDs also return 404 NOT_FOUND
    const zeroOffer = await http.get(`${BACKEND_BASE_URL}/api/v1/me/offers/0`, {
      headers: authHeaders(cand1.token)
    });
    assertErrorResponse(zeroOffer, 404, 'NOT_FOUND', 'GET /me/offers/0');

    // Cross-company HR (hr2, company 2) probing app 4 (company 3) -> byte-identical 404 NOT_FOUND
    const [hrMissingOffer, hrCrossOffer, hrMissingOnboard, hrCrossOnboard] = await Promise.all([
      http.post(`${BACKEND_BASE_URL}/api/v1/applications/999999/offer`, buildValidOfferPayload(), {
        headers: authHeaders(hr2.token)
      }),
      http.post(`${BACKEND_BASE_URL}/api/v1/applications/4/offer`, buildValidOfferPayload(), {
        headers: authHeaders(hr2.token)
      }),
      http.post(`${BACKEND_BASE_URL}/api/v1/applications/999999/offer/confirm-onboard`, undefined, {
        headers: authHeaders(hr2.token)
      }),
      http.post(`${BACKEND_BASE_URL}/api/v1/applications/4/offer/confirm-onboard`, undefined, {
        headers: authHeaders(hr2.token)
      })
    ]);
    assertErrorResponse(hrMissingOffer, 404, 'NOT_FOUND', 'hr2 missing app 999999 offer');
    assertErrorResponse(hrCrossOffer, 404, 'NOT_FOUND', 'hr2 cross-company app 4 offer');
    assert.strictEqual(hrCrossOffer.rawText, hrMissingOffer.rawText, 'Cross-company offer 404 must be byte-identical');

    assertErrorResponse(hrMissingOnboard, 404, 'NOT_FOUND', 'hr2 missing app 999999 confirm-onboard');
    assertErrorResponse(hrCrossOnboard, 404, 'NOT_FOUND', 'hr2 cross-company app 4 confirm-onboard');
    assert.strictEqual(hrCrossOnboard.rawText, hrMissingOnboard.rawText, 'Cross-company confirm-onboard 404 must be byte-identical');
  });

  it('TC-T1-UT07-04: Should reject offer when app is not INTERVIEW or lacks PASS final round (409 OFFER_NOT_ELIGIBLE) and reject invalid payloads (400)', async () => {
    await withTempApplication({ status: 'SUBMITTED' }, async (appSubmitted) => {
      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appSubmitted}/offer`,
        buildValidOfferPayload(),
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(res, 409, 'OFFER_NOT_ELIGIBLE', 'Send offer on SUBMITTED status');
    });

    await withTempApplication({ status: 'INTERVIEW' }, async (appNoRounds) => {
      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appNoRounds}/offer`,
        buildValidOfferPayload(),
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(res, 409, 'OFFER_NOT_ELIGIBLE', 'Send offer on INTERVIEW with 0 rounds');
    });

    await withTempApplication({ status: 'INTERVIEW' }, async (appPending) => {
      const pendingRoundRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appPending}/rounds`,
        { name: 'Vòng chờ kết quả', interviewerEmail: 'qa@fpt.example.test', scheduledAt: futureIso(1) },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(pendingRoundRes.status, 201);

      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appPending}/offer`,
        buildValidOfferPayload(),
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(res, 409, 'OFFER_NOT_ELIGIBLE', 'Send offer on INTERVIEW with PENDING round');
    });

    await withTempApplication({ status: 'INTERVIEW' }, async (appFail) => {
      const r1Res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appFail}/rounds`,
        { name: 'Vòng 1', interviewerEmail: 'r1@fpt.example.test', scheduledAt: futureIso(1) },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(r1Res.status, 201);
      await http.put(
        `${BACKEND_BASE_URL}/api/v1/applications/${appFail}/rounds/${r1Res.body.id}`,
        { result: 'PASS', score: 85, note: 'Đạt vòng 1', version: 0 },
        { headers: authHeaders(hr2.token) }
      );
      const r2Res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appFail}/rounds`,
        { name: 'Vòng 2', interviewerEmail: 'r2@fpt.example.test', scheduledAt: futureIso(2) },
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(r2Res.status, 201);
      await http.put(
        `${BACKEND_BASE_URL}/api/v1/applications/${appFail}/rounds/${r2Res.body.id}`,
        { result: 'FAIL', score: 45, note: 'Không đạt vòng cuối', version: 0 },
        { headers: authHeaders(hr2.token) }
      );

      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appFail}/offer`,
        buildValidOfferPayload(),
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(res, 409, 'OFFER_NOT_ELIGIBLE', 'Send offer on INTERVIEW with last round FAIL');
    });

    await withPassedInterviewApplication({}, async (appEligible) => {
      const detailRes = await http.get(`${BACKEND_BASE_URL}/api/v1/applications/${appEligible}`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(detailRes.status, 200);
      assert.strictEqual(detailRes.body.canSendOffer, true);
      assert.strictEqual(detailRes.body.offer, null);

      const invalidPayloads = [
        ['blank position', buildValidOfferPayload({ position: '   ' })],
        ['blank salary', buildValidOfferPayload({ salary: '' })],
        ['missing startDate', buildValidOfferPayload({ startDate: null })],
        ['blank workLocation', buildValidOfferPayload({ workLocation: '   ' })],
        ['past responseDeadline', buildValidOfferPayload({ responseDeadline: '2020-01-01T00:00:00Z' })]
      ];
      for (const [label, payload] of invalidPayloads) {
        const badRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/applications/${appEligible}/offer`,
          payload,
          { headers: authHeaders(hr2.token) }
        );
        assertErrorResponse(badRes, 400, 'VALIDATION_ERROR', `Invalid offer payload (${label})`);
      }
    });
  });

  it('TC-T1-UT07-05: Should send offer (201), dispatch Vietnamese HTML-escaped email with CTA /candidate/offers, block duplicate offer (409), and block premature onboard (409)', async () => {
    await withPassedInterviewApplication({ userId: CANDIDATE3_USER_ID }, async (appId) => {
      await http.delete(`${MAILPIT_BASE_URL}/api/v1/messages`);

      const hostilePosition = 'Backend Engineer <script>alert("xss")</script> & Java';
      const hostileLocation = 'Tầng 12 <b>FPT</b> & Cầu Giấy';
      const sendRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer`,
        buildValidOfferPayload({ position: hostilePosition, workLocation: hostileLocation }),
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(sendRes.status, 201, `Send offer failed: ${sendRes.rawText}`);
      assert.strictEqual(sendRes.body.applicationId, appId);
      assert.strictEqual(sendRes.body.status, 'SENT');
      assert.strictEqual(sendRes.body.position, hostilePosition);
      assert.strictEqual(sendRes.body.confirmedAt, null);

      // Duplicate offer -> 409 OFFER_ALREADY_EXISTS
      const dupRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer`,
        buildValidOfferPayload(),
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(dupRes, 409, 'OFFER_ALREADY_EXISTS', 'Duplicate offer on same application');

      // Confirm onboard before ACCEPTED/HIRED -> 409 ONBOARD_NOT_ELIGIBLE
      const earlyOnboardRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer/confirm-onboard`,
        undefined,
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(earlyOnboardRes, 409, 'ONBOARD_NOT_ELIGIBLE', 'Confirm onboard while SENT');

      // HR detail reflects OFFER status and canSendOffer=false
      const hrDetail = await http.get(`${BACKEND_BASE_URL}/api/v1/applications/${appId}`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(hrDetail.status, 200);
      assert.strictEqual(hrDetail.body.status, 'OFFER');
      assert.strictEqual(hrDetail.body.canSendOffer, false);
      assert.ok(hrDetail.body.offer && hrDetail.body.offer.id === sendRes.body.id);

      // Verify Mailpit delivered Vietnamese HTML-escaped email with CTA /candidate/offers and zero emoji
      const mailList = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, CANDIDATE3_EMAIL, {
        minCount: 1,
        maxRetries: 25,
        intervalMs: 200
      });
      assert.ok(mailList?.messages?.length >= 1, 'Expected candidate offer email in Mailpit');
      const mailDetail = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${mailList.messages[0].ID}`);
      assert.strictEqual(mailDetail.status, 200);

      const subject = mailDetail.body?.Subject || '';
      const emailText = typeof mailDetail.body?.Text === 'string' ? mailDetail.body.Text : '';
      const emailHtml = typeof mailDetail.body?.HTML === 'string' ? mailDetail.body.HTML : '';

      assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(subject), 'Offer email subject must contain Vietnamese diacritics');
      assert.strictEqual(EMOJI_REGEX.test(subject), false, 'Offer email subject must contain zero emoji');
      assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(emailText), 'Offer email plain text must contain Vietnamese diacritics');
      assert.strictEqual(EMOJI_REGEX.test(emailText), false, 'Offer email plain text must contain zero emoji');
      assert.strictEqual(EMOJI_REGEX.test(emailHtml), false, 'Offer email HTML must contain zero emoji');

      assert.match(emailText, /https?:\/\/[^\s"']+\/candidate\/offers(?:\s|$)/, 'Plain-text email must link to /candidate/offers');
      assert.match(emailHtml, /href="https?:\/\/[^"']+\/candidate\/offers"/, 'HTML email CTA must link to /candidate/offers');
      assert.strictEqual(emailHtml.includes('<script>'), false, 'HTML email must escape <script> tag');
      assert.ok(emailHtml.includes('&lt;script&gt;'), 'HTML email must contain escaped &lt;script&gt;');
      assert.ok(emailHtml.includes('&lt;b&gt;FPT&lt;/b&gt;'), 'HTML email must escape <b> tag in workLocation');
    });
  });

  it('TC-T1-UT07-06: Should require non-blank decline reason (400), transition to DECLINED/REJECTED (200), expose reason to HR, and block re-response (409)', async () => {
    await withPassedInterviewApplication({ userId: CANDIDATE3_USER_ID }, async (appId) => {
      const sendRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer`,
        buildValidOfferPayload({ position: 'QA Automation Engineer' }),
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(sendRes.status, 201);
      const offerId = sendRes.body.id;

      // Blank reason -> 400 VALIDATION_ERROR
      const blankDecline = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`,
        { reason: '   ' },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(blankDecline, 400, 'VALIDATION_ERROR', 'Blank decline reason');

      // Valid reason -> 200 DECLINED
      const declineReason = 'Đã nhận được đề nghị phù hợp hơn về địa điểm làm việc.';
      const declineRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`,
        { reason: `  ${declineReason}  ` },
        { headers: authHeaders(cand3.token) }
      );
      assert.strictEqual(declineRes.status, 200, `Decline offer failed: ${declineRes.rawText}`);
      assert.strictEqual(declineRes.body.status, 'DECLINED');
      assert.strictEqual(declineRes.body.declineReason, declineReason);
      assert.ok(declineRes.body.respondedAt, 'Declined offer must set respondedAt');

      // HR sees app REJECTED and declineReason
      const hrDetail = await http.get(`${BACKEND_BASE_URL}/api/v1/applications/${appId}`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(hrDetail.status, 200);
      assert.strictEqual(hrDetail.body.status, 'REJECTED');
      assert.strictEqual(hrDetail.body.offer.status, 'DECLINED');
      assert.strictEqual(hrDetail.body.offer.declineReason, declineReason);

      // Re-accept or re-decline -> 409 OFFER_ALREADY_RESPONDED
      const reAccept = await http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`, undefined, {
        headers: authHeaders(cand3.token)
      });
      assertErrorResponse(reAccept, 409, 'OFFER_ALREADY_RESPONDED', 'Accept after DECLINED');

      const reDecline = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`,
        { reason: 'Thử từ chối lại' },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(reDecline, 409, 'OFFER_ALREADY_RESPONDED', 'Decline after DECLINED');

      // Confirm onboard after DECLINED -> 409 ONBOARD_NOT_ELIGIBLE
      const onboardDeclined = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer/confirm-onboard`,
        undefined,
        { headers: authHeaders(hr2.token) }
      );
      assertErrorResponse(onboardDeclined, 409, 'ONBOARD_NOT_ELIGIBLE', 'Confirm onboard after DECLINED');

      // No employment record created for declined offer
      const cand3Emp = await http.get(`${BACKEND_BASE_URL}/api/v1/me/employment-records`, {
        headers: authHeaders(cand3.token)
      });
      assert.strictEqual(cand3Emp.status, 200);
      assert.strictEqual(cand3Emp.body.some((rec) => rec.applicationId === appId), false);
    });
  });

  it('TC-T1-UT07-07: Should complete full Accept -> HIRED -> employment_records -> Confirm Onboard idempotently while leaving other open apps untouched', async () => {
    await withPassedInterviewApplication(
      { jobId: COMPANY2_OPEN_JOB_ID, userId: CANDIDATE2_USER_ID },
      async (offerAppId) => {
        await withTempApplication(
          { jobId: COMPANY2_SECOND_JOB_ID, userId: CANDIDATE2_USER_ID, status: 'SUBMITTED' },
          async (otherOpenAppId) => {
            const expectedStartDate = futureDate(21);
            const sendRes = await http.post(
              `${BACKEND_BASE_URL}/api/v1/applications/${offerAppId}/offer`,
              buildValidOfferPayload({
                position: 'Senior Java Backend',
                startDate: expectedStartDate
              }),
              { headers: authHeaders(hr2.token) }
            );
            assert.strictEqual(sendRes.status, 201);
            const offerId = sendRes.body.id;

            // Candidate accepts via Nginx :3000 proxy
            const acceptRes = await http.post(
              `${FRONTEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`,
              undefined,
              { headers: authHeaders(cand2.token) }
            );
            assert.strictEqual(acceptRes.status, 200, `Accept offer failed: ${acceptRes.rawText}`);
            assert.strictEqual(acceptRes.body.status, 'ACCEPTED');
            assert.ok(acceptRes.body.respondedAt, 'Accepted offer must set respondedAt');
            assert.strictEqual(acceptRes.body.confirmedAt, null);

            // Accepted app transitions to HIRED; other open app stays SUBMITTED
            const [hiredAppRes, otherAppRes, empListRes] = await Promise.all([
              http.get(`${BACKEND_BASE_URL}/api/v1/me/applications/${offerAppId}`, {
                headers: authHeaders(cand2.token)
              }),
              http.get(`${BACKEND_BASE_URL}/api/v1/me/applications/${otherOpenAppId}`, {
                headers: authHeaders(cand2.token)
              }),
              http.get(`${BACKEND_BASE_URL}/api/v1/me/employment-records`, {
                headers: authHeaders(cand2.token)
              })
            ]);

            assert.strictEqual(hiredAppRes.status, 200);
            assert.strictEqual(hiredAppRes.body.status, 'HIRED');
            assert.strictEqual(hiredAppRes.body.canWithdraw, false);

            assert.strictEqual(otherAppRes.status, 200);
            assert.strictEqual(otherAppRes.body.status, 'SUBMITTED', 'Other open application must remain untouched');

            assert.strictEqual(empListRes.status, 200);
            const newEmp = empListRes.body.find((r) => r.applicationId === offerAppId);
            assert.ok(newEmp, 'Accepted offer must create an employment_records entry');
            assert.strictEqual(newEmp.userId, CANDIDATE2_USER_ID);
            assert.strictEqual(newEmp.companyId, 2);
            assert.strictEqual(newEmp.jobId, COMPANY2_OPEN_JOB_ID);
            assert.strictEqual(newEmp.position, 'Senior Java Backend');
            assert.ok(typeof newEmp.companyName === 'string' && newEmp.companyName.length > 0);
            assert.strictEqual(newEmp.startDate, expectedStartDate);
            assert.strictEqual(newEmp.confirmedAt, null);

            // Re-accept or decline after ACCEPTED -> 409 OFFER_ALREADY_RESPONDED
            const reAccept = await http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`, undefined, {
              headers: authHeaders(cand2.token)
            });
            assertErrorResponse(reAccept, 409, 'OFFER_ALREADY_RESPONDED', 'Accept after ACCEPTED');

            const postAcceptDecline = await http.post(
              `${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`,
              { reason: 'Đổi ý' },
              { headers: authHeaders(cand2.token) }
            );
            assertErrorResponse(postAcceptDecline, 409, 'OFFER_ALREADY_RESPONDED', 'Decline after ACCEPTED');

            // HR2 confirms onboard -> sets confirmedAt; repeat call is idempotent
            const confirm1 = await http.post(
              `${BACKEND_BASE_URL}/api/v1/applications/${offerAppId}/offer/confirm-onboard`,
              undefined,
              { headers: authHeaders(hr2.token) }
            );
            assert.strictEqual(confirm1.status, 200, `Confirm onboard failed: ${confirm1.rawText}`);
            assert.ok(confirm1.body.confirmedAt, 'confirm-onboard must populate confirmedAt');

            const confirm2 = await http.post(
              `${BACKEND_BASE_URL}/api/v1/applications/${offerAppId}/offer/confirm-onboard`,
              undefined,
              { headers: authHeaders(hr2.token) }
            );
            assert.strictEqual(confirm2.status, 200);
            assert.ok(
              Math.abs(Date.parse(confirm2.body.confirmedAt) - Date.parse(confirm1.body.confirmedAt)) <= 1,
              `confirm-onboard must be idempotent (got ${confirm1.body.confirmedAt} vs ${confirm2.body.confirmedAt})`
            );

            const [empAfterOnboard, staffDetail] = await Promise.all([
              http.get(`${BACKEND_BASE_URL}/api/v1/me/employment-records`, { headers: authHeaders(cand2.token) }),
              http.get(`${BACKEND_BASE_URL}/api/v1/applications/${offerAppId}`, { headers: authHeaders(staff1.token) })
            ]);
            const confirmedRec = empAfterOnboard.body.find((r) => r.applicationId === offerAppId);
            assert.strictEqual(confirmedRec.confirmedAt, confirm2.body.confirmedAt);
            assert.strictEqual(staffDetail.status, 200);
            assert.strictEqual(staffDetail.body.status, 'HIRED');
            assert.strictEqual(staffDetail.body.offer.confirmedAt, confirm2.body.confirmedAt);
          }
        );
      }
    );
  });

  it('TC-T1-UT07-08: Should expose EXPIRED on read paths past deadline and block accept/decline with 409 OFFER_EXPIRED', async () => {
    await withPassedInterviewApplication({ userId: CANDIDATE3_USER_ID }, async (appId) => {
      const sendRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer`,
        buildValidOfferPayload({ position: 'DevOps Intern' }),
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(sendRes.status, 201);
      const offerId = sendRes.body.id;

      // Backdate deadline in DB to simulate overdue offer prior to hourly cron run
      await execPostgres(`UPDATE offers SET response_deadline = NOW() - INTERVAL '1 hour' WHERE id = ${offerId};`);

      // Read consistency: both candidate & HR see status = EXPIRED
      const [candDetail, hrDetail] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}`, { headers: authHeaders(cand3.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/applications/${appId}`, { headers: authHeaders(hr2.token) })
      ]);
      assert.strictEqual(candDetail.status, 200);
      assert.strictEqual(candDetail.body.status, 'EXPIRED');
      assert.strictEqual(hrDetail.status, 200);
      assert.strictEqual(hrDetail.body.offer.status, 'EXPIRED');

      // Candidate cannot accept or decline overdue offer -> 409 OFFER_EXPIRED & app transitions to REJECTED
      const acceptExpired = await http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`, undefined, {
        headers: authHeaders(cand3.token)
      });
      assertErrorResponse(acceptExpired, 409, 'OFFER_EXPIRED', 'Accept overdue offer');

      const declineExpired = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`,
        { reason: 'Thử từ chối offer quá hạn' },
        { headers: authHeaders(cand3.token) }
      );
      assertErrorResponse(declineExpired, 409, 'OFFER_EXPIRED', 'Decline already EXPIRED offer');

      const hrAfterExpire = await http.get(`${BACKEND_BASE_URL}/api/v1/applications/${appId}`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(hrAfterExpire.status, 200);
      assert.strictEqual(hrAfterExpire.body.status, 'REJECTED');
      assert.strictEqual(hrAfterExpire.body.offer.status, 'EXPIRED');
    });
  });

  it('TC-T1-UT07-09: Should enforce single-winner concurrency on parallel sendOffer and parallel accept/decline with zero 500s', async () => {
    await withPassedInterviewApplication({ userId: CANDIDATE3_USER_ID }, async (appId) => {
      const sendResults = await Promise.all(
        Array.from({ length: 5 }, (_, idx) =>
          http.post(
            `${BACKEND_BASE_URL}/api/v1/applications/${appId}/offer`,
            buildValidOfferPayload({ position: `Parallel Offer #${idx + 1}` }),
            { headers: authHeaders(hr2.token) }
          )
        )
      );
      assert.strictEqual(sendResults.filter((r) => r.status === 201).length, 1, 'Concurrent sendOffer must have exactly 1 winner (201)');
      assert.strictEqual(sendResults.filter((r) => r.status === 409).length, 4, 'Concurrent sendOffer losers must get 409');
      assert.strictEqual(sendResults.filter((r) => r.status >= 500).length, 0, 'Concurrent sendOffer must emit zero 500s');

      const winningOffer = sendResults.find((r) => r.status === 201).body;
      const offerId = winningOffer.id;

      const responseResults = await Promise.all([
        http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`, undefined, { headers: authHeaders(cand3.token) }),
        http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`, undefined, { headers: authHeaders(cand3.token) }),
        http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/accept`, undefined, { headers: authHeaders(cand3.token) }),
        http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`, { reason: 'Race 1' }, { headers: authHeaders(cand3.token) }),
        http.post(`${BACKEND_BASE_URL}/api/v1/me/offers/${offerId}/decline`, { reason: 'Race 2' }, { headers: authHeaders(cand3.token) })
      ]);

      assert.strictEqual(responseResults.filter((r) => r.status === 200).length, 1, 'Concurrent accept/decline must have exactly 1 winner (200)');
      assert.strictEqual(responseResults.filter((r) => r.status === 409).length, 4, 'Concurrent accept/decline losers must get 409');
      assert.strictEqual(responseResults.filter((r) => r.status >= 500).length, 0, 'Concurrent accept/decline must emit zero 500s');
    });
  });
});
