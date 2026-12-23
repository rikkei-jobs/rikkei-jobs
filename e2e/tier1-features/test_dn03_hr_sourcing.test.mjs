// Tier 1: Feature Coverage — DN-03 HR Job Summary, Candidate Sourcing (HS-05 Zero PII),
// Shortlist, Job Invitations & Candidate Invitations + UT-01 Apply Seam (T0232EA)
// Verifies across :8080 and :3000:
// 1. GET /api/v1/companies/me/jobs/summary (pipeline counts matching DB, shortlistCount, status filter, RBAC)
// 2. GET /api/v1/jobs/{id}/candidates (PUBLIC only per HS-05, descending DN-06 matchScore, minScore & skillIds filters,
//    ZERO email/phone/dob/address keys or @ emails in raw JSON, cross-company 404 byte-identical to missing)
// 3. POST/GET/DELETE /api/v1/jobs/{id}/shortlist/{userId} (201/200/204, private 404, cross-company 404, zero PII)
// 4. POST /api/v1/jobs/{id}/invite/{userId} (201, duplicate 409, EXPIRED/DRAFT/LOCKED 409, Mailpit /candidate/invitations)
// 5. GET /api/v1/me/invitations, POST /api/v1/me/invitations/{id}/decline (404 IDOR, 409 state),
//    and UT-01 POST /api/v1/jobs/{jobId}/apply (owned CV 201, foreign CV 404, SENT -> APPLIED, DECLINED stays DECLINED)
// 6. SPA routes (/hr/jobs, /hr/jobs/1/candidates, /candidate/invitations) -> 200 text/html on :3000
// Cleans up all created records in after(); hr1/hr2/mock/data.json remain untouched.

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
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
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse,
  provisionCompanyAndHr
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);
const FUTURE_DEADLINE = '2027-12-31T23:59:59+07:00';

async function execPostgres(sql) {
  const { stdout } = await execFileAsync('docker', [
    'exec',
    'rikkei-postgres',
    'psql',
    '-U',
    'rikkei_app',
    '-d',
    'rikkeijobs',
    '-q',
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
      `${label}: expected code "${expectedCode}", got "${res.body.code}" (${res.rawText})`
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

function assertZeroPii(rawText, items, label) {
  assert.strictEqual(
    /"(?:email|phone|dob|address)"/i.test(rawText),
    false,
    `${label}: raw response must contain zero PII field names (email/phone/dob/address)`
  );
  assert.strictEqual(
    rawText.includes('@'),
    false,
    `${label}: raw response must contain zero email addresses`
  );
  for (const item of items) {
    for (const forbiddenKey of ['email', 'phone', 'dob', 'address']) {
      assert.strictEqual(
        Object.prototype.hasOwnProperty.call(item, forbiddenKey),
        false,
        `${label}: item must omit "${forbiddenKey}"`
      );
    }
  }
}

describe('Tier 1: DN-03 HR Job Summary, Candidate Sourcing, Shortlist & Invitations (T0232EA)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;

  let hr1 = null;
  let hr2 = null;
  let cand1 = null;
  let cand2 = null;
  let cand3 = null;
  let mentor1 = null;
  let staff1 = null;
  let admin1 = null;

  let skillsByCode = new Map();
  let invitationJob2 = null;
  let invitationJob8 = null;

  const createdAppIds = [];
  const createdJobIds = [];
  const createdUserIds = [];
  const createdCompanyIds = [];

  before(async () => {
    backendOnline = await isReachable(`${BACKEND_BASE_URL}/api/v1/health`);
    frontendOnline = await isReachable(`${FRONTEND_BASE_URL}/api/v1/health`);
    mailpitOnline = await isReachable(MAILPIT_BASE_URL);

    try {
      const probe = await execPostgres('SELECT 1;');
      postgresAvailable = probe === '1';
    } catch {
      postgresAvailable = false;
    }

    if (backendOnline) {
      [hr1, hr2, cand1, cand2, cand3, mentor1, staff1, admin1] = await Promise.all([
        loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate3@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD)
      ]);

      const skillsRes = await http.get(`${BACKEND_BASE_URL}/api/v1/skills`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(skillsRes.status, 200);
      skillsByCode = new Map(skillsRes.body.map((s) => [s.code, s.id]));
    }
  });

  after(async () => {
    if (!postgresAvailable) return;
    await execPostgres('DELETE FROM shortlists WHERE job_id IN (2, 8, 12) OR user_id IN (1, 2, 3);');
    await execPostgres('DELETE FROM job_invitations WHERE job_id IN (2, 8, 12) OR user_id IN (1, 2, 3);');
    if (createdAppIds.length > 0) {
      const aIds = createdAppIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 9);
      if (aIds.length > 0) {
        const joined = aIds.join(',');
        await execPostgres(`DELETE FROM application_cv_snapshots WHERE application_id IN (${joined});`);
        await execPostgres(`DELETE FROM application_status_history WHERE application_id IN (${joined});`);
        await execPostgres(`DELETE FROM applications WHERE id IN (${joined});`);
      }
    }

    if (createdJobIds.length > 0) {
      const jIds = createdJobIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 14);
      if (jIds.length > 0) {
        const joined = jIds.join(',');
        await execPostgres(`DELETE FROM shortlists WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM job_invitations WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM match_scores WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM job_skills WHERE job_id IN (${joined});`);
        await execPostgres(`DELETE FROM jobs WHERE id IN (${joined});`);
      }
    }
    if (createdUserIds.length > 0) {
      const uIds = createdUserIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 9);
      if (uIds.length > 0) {
        const joined = uIds.join(',');
        await execPostgres(`DELETE FROM password_reset_tokens WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM users WHERE id IN (${joined});`);
      }
    }
    if (createdCompanyIds.length > 0) {
      const cIds = createdCompanyIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 2);
      if (cIds.length > 0) {
        await execPostgres(`DELETE FROM companies WHERE id IN (${cIds.join(',')});`);
      }
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN03-01: GET /api/v1/companies/me/jobs/summary
  // --------------------------------------------------------------------------
  it('TC-T1-DN03-01: Should return accurate pipeline application & shortlist counts on /companies/me/jobs/summary and enforce RBAC', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    const [summaryBackend, summaryProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary?page=1&size=20`, {
        headers: authHeaders(hr2.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/companies/me/jobs/summary?page=1&size=20`, {
        headers: authHeaders(hr2.token)
      })
    ]);
    assert.strictEqual(summaryBackend.status, 200, `Summary failed: ${summaryBackend.rawText}`);
    assert.strictEqual(summaryProxy.status, 200);
    assert.deepStrictEqual(summaryProxy.body, summaryBackend.body);

    const items = summaryBackend.body.items || [];
    const jobIds = new Set(items.map((j) => j.id));
    assert.ok(jobIds.has(2) && jobIds.has(8) && jobIds.has(12), 'Company 2 summary must include jobs 2, 8, 12');

    if (postgresAvailable) {
      for (const jd of items) {
        const dbPipelineCount = Number(
          await execPostgres(
            `SELECT count(*) FROM applications WHERE job_id = ${Number(jd.id)} AND status IN ('SUBMITTED','SCREENING','INTERVIEW','OFFER','HIRED','REJECTED');`
          )
        );
        const dbShortlistCount = Number(
          await execPostgres(`SELECT count(*) FROM shortlists WHERE job_id = ${Number(jd.id)};`)
        );
        assert.strictEqual(jd.totalApplications, dbPipelineCount, `totalApplications mismatch on jobId=${jd.id}`);
        assert.strictEqual(jd.shortlistCount, dbShortlistCount, `shortlistCount mismatch on jobId=${jd.id}`);
        const sumStatusCounts =
          jd.statusCounts.submitted +
          jd.statusCounts.screening +
          jd.statusCounts.interview +
          jd.statusCounts.offer +
          jd.statusCounts.hired +
          jd.statusCounts.rejected;
        assert.strictEqual(sumStatusCounts, jd.totalApplications);
      }
    }

    // Status filters: EXPIRED vs APPROVED vs invalid
    const expiredRes = await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary?status=EXPIRED`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(expiredRes.status, 200);
    assert.ok(expiredRes.body.items.some((j) => j.id === 12 && j.effectiveStatus === 'EXPIRED'));

    const approvedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary?status=APPROVED`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(approvedRes.status, 200);
    assert.ok(approvedRes.body.items.every((j) => j.effectiveStatus === 'APPROVED'));

    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary?status=BOGUS`, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'Invalid summary status'
    );

    // RBAC guards
    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary`), 401, 'UNAUTHORIZED', 'Anon /summary');
    for (const [label, caller] of [['CANDIDATE', cand1], ['MENTOR', mentor1], ['STAFF', staff1], ['ADMIN', admin1]]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary`, { headers: authHeaders(caller.token) }),
        403,
        'FORBIDDEN',
        `${label} /summary`
      );
    }
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary`, { headers: authHeaders(hr1.token) }),
      403,
      'MUST_CHANGE_PASSWORD',
      'hr1 /summary'
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN03-02: GET /api/v1/jobs/{id}/candidates (HS-05 PUBLIC only, Zero PII, Filters, IDOR)
  // --------------------------------------------------------------------------
  it('TC-T1-DN03-02: Should return only PUBLIC candidates ranked by matchScore with zero PII and filter by minScore/skillIds', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    const [candBackend, candProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates`, { headers: authHeaders(hr2.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/jobs/2/candidates`, { headers: authHeaders(hr2.token) })
    ]);
    assert.strictEqual(candBackend.status, 200, `Candidates search failed: ${candBackend.rawText}`);
    assert.strictEqual(candProxy.status, 200);
    assert.deepStrictEqual(candProxy.body, candBackend.body);

    const items = candBackend.body.items || [];
    assert.ok(items.length >= 1, 'At least public candidate2 must be returned');
    assertZeroPii(candBackend.rawText, items, 'GET /jobs/2/candidates');

    const returnedIds = new Set(items.map((i) => i.userId));
    assert.ok(returnedIds.has(cand2.user.id), 'Public candidate2 must be included');
    assert.strictEqual(returnedIds.has(cand1.user.id), false, 'Private candidate1 must be excluded (HS-05)');
    assert.strictEqual(returnedIds.has(cand3.user.id), false, 'Rejected/private candidate3 must be excluded (HS-05)');

    // Descending matchScore order
    for (let i = 1; i < items.length; i++) {
      assert.ok(items[i - 1].matchScore >= items[i].matchScore, 'Results must be sorted descending by matchScore');
    }

    const cand2Item = items.find((i) => i.userId === cand2.user.id);
    assert.strictEqual(cand2Item.shortlisted, false);

    // minScore filter
    const minPassRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?minScore=${cand2Item.matchScore}`,
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(minPassRes.status, 200);
    assert.ok(minPassRes.body.items.some((i) => i.userId === cand2.user.id));

    if (cand2Item.matchScore < 100) {
      const minFilterOutRes = await http.get(
        `${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?minScore=${cand2Item.matchScore + 1}`,
        { headers: authHeaders(hr2.token) }
      );
      assert.strictEqual(minFilterOutRes.status, 200);
      assert.strictEqual(minFilterOutRes.body.items.some((i) => i.userId === cand2.user.id), false);
    }

    // skillIds filter: JAVA includes cand2; DOCKER excludes cand2 (0 verified score on DOCKER)
    const javaId = skillsByCode.get('JAVA');
    const dockerId = skillsByCode.get('DOCKER');
    const javaRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?skillIds=${javaId}`,
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(javaRes.status, 200);
    assert.ok(javaRes.body.items.some((i) => i.userId === cand2.user.id));

    const dockerRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?skillIds=${dockerId}`,
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(dockerRes.status, 200);
    assert.strictEqual(dockerRes.body.items.some((i) => i.userId === cand2.user.id), false);

    // Cross-company anti-IDOR -> 404 byte-identical to missing 999999
    const crossCompanyRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/1/candidates`, {
      headers: authHeaders(hr2.token)
    });
    const missingJobRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/999999/candidates`, {
      headers: authHeaders(hr2.token)
    });
    assertErrorContract(crossCompanyRes, 404, 'NOT_FOUND', 'Cross-company GET /jobs/1/candidates');
    assertErrorContract(missingJobRes, 404, 'NOT_FOUND', 'Missing GET /jobs/999999/candidates');
    assert.strictEqual(crossCompanyRes.rawText, missingJobRes.rawText);

    // Validation boundaries
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?minScore=-1`, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'minScore=-1'
    );
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?minScore=101`, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'minScore=101'
    );
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates?skillIds=0`, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'skillIds=0'
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN03-03: POST/GET/DELETE /api/v1/jobs/{id}/shortlist/{userId}
  // --------------------------------------------------------------------------
  it('TC-T1-DN03-03: Should upsert, list (Zero PII), toggle shortlist, reflect shortlistCount, and reject private/cross-company', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');

    const createRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/shortlist/${cand2.user.id}`,
      { note: 'Ứng viên Java/React nổi bật' },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(createRes.status, 201, `Create shortlist failed: ${createRes.rawText}`);
    assert.strictEqual(createRes.body.jobId, 2);
    assert.strictEqual(createRes.body.userId, cand2.user.id);
    assert.strictEqual(createRes.body.note, 'Ứng viên Java/React nổi bật');

    const updateRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/jobs/2/shortlist/${cand2.user.id}`,
      { note: 'Đã cập nhật ghi chú vòng phỏng vấn' },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(updateRes.status, 200);
    assert.strictEqual(updateRes.body.note, 'Đã cập nhật ghi chú vòng phỏng vấn');

    const listRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/shortlist`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(listRes.status, 200);
    assert.strictEqual(listRes.body.length, 1);
    assert.strictEqual(listRes.body[0].userId, cand2.user.id);
    assert.strictEqual(listRes.body[0].note, 'Đã cập nhật ghi chú vòng phỏng vấn');
    assertZeroPii(listRes.rawText, listRes.body, 'GET /jobs/2/shortlist');

    // Summary & sourcing candidates reflect shortlisted state
    const sumRes = await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me/jobs/summary`, {
      headers: authHeaders(hr2.token)
    });
    const job2Sum = sumRes.body.items.find((j) => j.id === 2);
    assert.strictEqual(job2Sum.shortlistCount, 1);

    const sourcedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(sourcedRes.body.items.find((i) => i.userId === cand2.user.id).shortlisted, true);

    // Reject private candidates & cross-company JD -> 404
    for (const privId of [cand1.user.id, cand3.user.id, mentor1.user.id]) {
      assertErrorContract(
        await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/2/shortlist/${privId}`, {}, { headers: authHeaders(hr2.token) }),
        404,
        'NOT_FOUND',
        `Shortlist private/non-candidate userId=${privId}`
      );
    }
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/1/shortlist/${cand2.user.id}`, {}, { headers: authHeaders(hr2.token) }),
      404,
      'NOT_FOUND',
      'Cross-company shortlist POST'
    );

    const delRes = await http.delete(`${BACKEND_BASE_URL}/api/v1/jobs/2/shortlist/${cand2.user.id}`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(delRes.status, 204);

    assertErrorContract(
      await http.delete(`${BACKEND_BASE_URL}/api/v1/jobs/2/shortlist/${cand2.user.id}`, { headers: authHeaders(hr2.token) }),
      404,
      'NOT_FOUND',
      'Duplicate DELETE shortlist'
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN03-04: POST /api/v1/jobs/{id}/invite/{userId} + Mailpit + Guards
  // --------------------------------------------------------------------------
  it('TC-T1-DN03-04: Should send job invitation (201), dispatch Mailpit /candidate/invitations email, reject duplicate/ineligible (409), and block cross-company (404)', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    const beforeMail = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, 'candidate2@rikkeijobs.test', {
      minCount: 0,
      maxRetries: 2
    });
    const beforeIds = new Set(
      Array.isArray(beforeMail?.messages) ? beforeMail.messages.map((m) => m.ID) : []
    );

    const inviteMsg = 'Đội ngũ Java tại Đông Dương mời bạn ứng tuyển ngay!';
    const inv2Res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/invite/${cand2.user.id}`,
      { message: inviteMsg },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(inv2Res.status, 201, `Invite failed: ${inv2Res.rawText}`);
    assert.strictEqual(inv2Res.body.jobId, 2);
    assert.strictEqual(inv2Res.body.userId, cand2.user.id);
    assert.strictEqual(inv2Res.body.status, 'SENT');
    assert.strictEqual(inv2Res.body.message, inviteMsg);
    invitationJob2 = inv2Res.body;

    // Duplicate invite -> 409 DUPLICATE_JOB_INVITATION
    const dupRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/invite/${cand2.user.id}`,
      { message: 'Mời lại lần hai' },
      { headers: authHeaders(hr2.token) }
    );
    assertErrorContract(dupRes, 409, 'DUPLICATE_JOB_INVITATION', 'Duplicate invite');

    // Also invite cand2 to Company 2 Job #8 for decline lifecycle check in TC-T1-DN03-05
    const inv8Res = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/jobs/8/invite/${cand2.user.id}`,
      { message: 'Mời bạn tham gia vị trí QA/QC Engineer!' },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(inv8Res.status, 201);
    invitationJob8 = inv8Res.body;

    // Blank message -> 400; EXPIRED job #12 -> 409 JOB_NOT_ELIGIBLE; private cand1 -> 404; cross-company job #1 -> 404
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/2/invite/${cand2.user.id}`, { message: '   ' }, { headers: authHeaders(hr2.token) }),
      400,
      'VALIDATION_ERROR',
      'Blank invite message'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/12/invite/${cand2.user.id}`, { message: 'JD hết hạn' }, { headers: authHeaders(hr2.token) }),
      409,
      'JOB_NOT_ELIGIBLE',
      'Invite on EXPIRED job 12'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/2/invite/${cand1.user.id}`, { message: 'Hồ sơ riêng tư' }, { headers: authHeaders(hr2.token) }),
      404,
      'NOT_FOUND',
      'Invite private candidate1'
    );
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/1/invite/${cand2.user.id}`, { message: 'Khác công ty' }, { headers: authHeaders(hr2.token) }),
      404,
      'NOT_FOUND',
      'Cross-company invite on job 1'
    );

    // Ephemeral DRAFT & LOCKED-company APPROVED job -> 409 JOB_NOT_ELIGIBLE
    const bundle = await provisionCompanyAndHr(BACKEND_BASE_URL, MAILPIT_BASE_URL, staff1.token, { activateHr: true });
    createdUserIds.push(bundle.hrAccount.userId);
    createdCompanyIds.push(bundle.company.id);

    const draftJobRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs`,
      {
        title: `E2E DN03 Guard JD ${crypto.randomBytes(4).toString('hex')}`,
        position: 'Developer',
        level: 'JUNIOR',
        type: 'FULLTIME',
        quantity: 1,
        deadline: FUTURE_DEADLINE,
        description: 'E2E DN-03 invite eligibility check.'
      },
      { headers: authHeaders(bundle.hrToken) }
    );
    assert.strictEqual(draftJobRes.status, 201);
    const guardJobId = draftJobRes.body.id;
    createdJobIds.push(guardJobId);

    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${guardJobId}/invite/${cand2.user.id}`, { message: 'JD nháp' }, { headers: authHeaders(bundle.hrToken) }),
      409,
      'JOB_NOT_ELIGIBLE',
      'Invite on DRAFT job'
    );

    if (postgresAvailable) {
      await execPostgres(`UPDATE jobs SET status = 'APPROVED' WHERE id = ${guardJobId}; UPDATE companies SET status = 'LOCKED' WHERE id = ${bundle.company.id};`);
      assertErrorContract(
        await http.post(`${BACKEND_BASE_URL}/api/v1/jobs/${guardJobId}/invite/${cand2.user.id}`, { message: 'Công ty bị khóa' }, { headers: authHeaders(bundle.hrToken) }),
        401,
        'ACCOUNT_LOCKED',
        'HR of a LOCKED company cannot invite'
      );
    }

    // Mailpit verification: Vietnamese email with /candidate/invitations and zero third-party PII
    let newInviteMsgs = [];
    for (let attempt = 0; attempt < 25; attempt++) {
      const mailRes = await http.get(
        `${MAILPIT_BASE_URL}/api/v1/messages?query=${encodeURIComponent('to:candidate2@rikkeijobs.test')}`
      );
      if (mailRes.status === 200 && Array.isArray(mailRes.body?.messages)) {
        newInviteMsgs = mailRes.body.messages.filter(
          (m) => !beforeIds.has(m.ID) && String(m.Subject || '').includes('Lời mời ứng tuyển')
        );
        if (newInviteMsgs.length >= 2) {
          break;
        }
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    assert.ok(newInviteMsgs.length >= 2, `Expected >= 2 new invitation emails in Mailpit, got ${newInviteMsgs.length}`);
    const detail = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${newInviteMsgs[0].ID}`);
    assert.strictEqual(detail.status, 200);
    const textPart = detail.body?.Text || '';
    const htmlPart = detail.body?.HTML || '';
    assert.ok(VIETNAMESE_DIACRITIC_REGEX.test(textPart), 'Invitation email must contain Vietnamese diacritics');
    assert.ok(
      textPart.includes('/candidate/invitations'),
      `Invitation plain text must contain /candidate/invitations, got:\n${textPart}`
    );
    assert.ok(
      htmlPart.includes('/candidate/invitations'),
      `Invitation HTML must contain /candidate/invitations`
    );
    for (const leaked of ['hr2@rikkeijobs.test', 'candidate1@rikkeijobs.test', 'candidate3@rikkeijobs.test']) {
      assert.strictEqual(textPart.includes(leaked) || htmlPart.includes(leaked), false, `Invitation email must not leak ${leaked}`);
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN03-05: Candidate Invitations & UT-01 Apply Seam (SENT->APPLIED, DECLINED untouched)
  // --------------------------------------------------------------------------
  it('TC-T1-DN03-05: Should list invitations, decline with IDOR/409 guards, transition SENT->APPLIED on real UT-01 apply, and keep DECLINED untouched', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(invitationJob2 && invitationJob8, 'Invitations from TC-T1-DN03-04 must exist');

    // RBAC on /api/v1/me/invitations
    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/me/invitations`), 401, 'UNAUTHORIZED', 'Anon /me/invitations');
    for (const [label, caller] of [['HR', hr2], ['MENTOR', mentor1], ['STAFF', staff1], ['ADMIN', admin1]]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/me/invitations`, { headers: authHeaders(caller.token) }),
        403,
        'FORBIDDEN',
        `${label} /me/invitations`
      );
    }

    const listRes = await http.get(`${FRONTEND_BASE_URL}/api/v1/me/invitations`, {
      headers: authHeaders(cand2.token)
    });
    assert.strictEqual(listRes.status, 200);
    const inv2Row = listRes.body.find((i) => i.id === invitationJob2.id);
    const inv8Row = listRes.body.find((i) => i.id === invitationJob8.id);
    assert.ok(inv2Row && inv8Row, 'Candidate2 invitations must include job 2 and job 8');
    assert.strictEqual(inv2Row.status, 'SENT');
    assert.strictEqual(inv2Row.jobEligibleToApply, true);
    assert.strictEqual(inv8Row.status, 'SENT');

    // Other candidate IDOR decline -> 404 NOT_FOUND
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/me/invitations/${invitationJob8.id}/decline`, {}, { headers: authHeaders(cand1.token) }),
      404,
      'NOT_FOUND',
      'cand1 IDOR decline cand2 invitation'
    );

    const cand1Cvs = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(cand1.token) });
    assert.strictEqual(cand1Cvs.status, 200, `cand1 GET /api/v1/cvs failed: ${cand1Cvs.rawText}`);
    assert.ok(Array.isArray(cand1Cvs.body) && cand1Cvs.body.length > 0, `cand1 must have seeded CV: ${cand1Cvs.rawText}`);
    const cand1CvId = cand1Cvs.body[0].id;

    const cand2Cvs = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(cand2.token) });
    assert.strictEqual(cand2Cvs.status, 200, `cand2 GET /api/v1/cvs failed: ${cand2Cvs.rawText}`);
    assert.ok(Array.isArray(cand2Cvs.body) && cand2Cvs.body.length > 0, `cand2 must have seeded CV: ${cand2Cvs.rawText}`);
    const cand2CvId = cand2Cvs.body[0].id;

    // Foreign CV anti-IDOR on UT-01 apply (cand2 attempting cand1 owned CV) -> 404 NOT_FOUND
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs/2/apply`,
        { cvId: cand1CvId, coverLetter: 'Thử dùng CV của ứng viên khác' },
        { headers: authHeaders(cand2.token) }
      ),
      404,
      'NOT_FOUND',
      `Foreign cvId=${cand1CvId} apply anti-IDOR`
    );

    // Decline inv8 -> DECLINED; duplicate decline -> 409 INVITATION_STATE_CONFLICT
    const declineRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/me/invitations/${invitationJob8.id}/decline`,
      {},
      { headers: authHeaders(cand2.token) }
    );
    assert.strictEqual(declineRes.status, 200, `Decline failed: ${declineRes.rawText}`);
    assert.strictEqual(declineRes.body.status, 'DECLINED');

    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/me/invitations/${invitationJob8.id}/decline`, {}, { headers: authHeaders(cand2.token) }),
      409,
      'INVITATION_STATE_CONFLICT',
      'Second decline on inv8'
    );

    // Apply via real UT-01 with owned cand2 CV on job 2 (SENT -> APPLIED) and job 8 (DECLINED stays DECLINED)
    const applyJob2Res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs/2/apply`,
      { cvId: cand2CvId, coverLetter: 'Ứng tuyển từ lời mời trên job 2' },
      { headers: authHeaders(cand2.token) }
    );
    assert.strictEqual(applyJob2Res.status, 201, `Apply job 2 failed: ${applyJob2Res.rawText}`);
    assert.strictEqual(applyJob2Res.body.status, 'SUBMITTED');
    createdAppIds.push(applyJob2Res.body.id);

    const applyJob8Res = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs/8/apply`,
      { cvId: cand2CvId, coverLetter: 'Ứng tuyển trực tiếp job 8 sau khi từ chối lời mời' },
      { headers: authHeaders(cand2.token) }
    );
    assert.strictEqual(applyJob8Res.status, 201, `Apply job 8 failed: ${applyJob8Res.rawText}`);
    createdAppIds.push(applyJob8Res.body.id);

    const afterListRes = await http.get(`${BACKEND_BASE_URL}/api/v1/me/invitations`, {
      headers: authHeaders(cand2.token)
    });
    assert.strictEqual(afterListRes.status, 200);
    const inv2After = afterListRes.body.find((i) => i.id === invitationJob2.id);
    const inv8After = afterListRes.body.find((i) => i.id === invitationJob8.id);
    assert.strictEqual(inv2After.status, 'APPLIED', 'SENT invitation must transition to APPLIED after UT-01 apply');
    assert.strictEqual(inv8After.status, 'DECLINED', 'DECLINED invitation must remain DECLINED after UT-01 apply');

    // Declining already APPLIED invitation -> 409 INVITATION_STATE_CONFLICT
    assertErrorContract(
      await http.post(`${BACKEND_BASE_URL}/api/v1/me/invitations/${invitationJob2.id}/decline`, {}, { headers: authHeaders(cand2.token) }),
      409,
      'INVITATION_STATE_CONFLICT',
      'Decline already APPLIED invitation'
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN03-06: SPA routes on :3000
  // --------------------------------------------------------------------------
  it('TC-T1-DN03-06: Should serve SPA routes /hr/jobs, /hr/jobs/1/candidates, and /candidate/invitations on :3000 with 200 text/html', async () => {
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    for (const spaPath of ['/hr/jobs', '/hr/jobs/1/candidates', '/candidate/invitations']) {
      const res = await http.get(`${FRONTEND_BASE_URL}${spaPath}`, { timeoutMs: 8000 });
      assert.strictEqual(res.status, 200, `Expected 200 for ${spaPath}, got ${res.status}`);
      assert.ok((res.headers.get('content-type') || '').includes('text/html'));
      assert.ok(res.rawText.includes('<div id="root">'));
    }
  });
});
