// Tier 1: Feature Coverage — UT-03 Candidate Contact Protection, Approval & Access Logs (T02372F)
// Verifies across :8080 and :3000:
// 1. TC-T1-UT03-01: hr2 searches PUBLIC candidate2 via GET /api/v1/candidates & GET /api/v1/jobs/2/candidates -> email/phone
//    strictly null/omitted (canSeeContact=false); GET /api/v1/candidates/2/contact -> 403 CONTACT_LOCKED with zero new logs.
// 2. TC-T1-UT03-02: Temporary candidate (PRIVATE, applying ONLY to Company 1 job 1) + temporary Company 1 HR (Mailpit OTP,
//    never altering hr1@rikkeijobs.test!): temp Company 1 HR GET /contact -> 200 (via=APPLICATION, +1 log); hr2 -> 403
//    CONTACT_LOCKED; hr2 POST /contact-requests for PRIVATE temp candidate & REJECTED candidate3 -> 404 NOT_FOUND.
// 3. TC-T1-UT03-03: hr2 POST /candidates/2/contact-requests (jobId=1 -> 404; jobId=2 -> 201 PENDING; dup -> 409; STAFF
//    blank reject -> 400; reject -> 200 REJECTED; re-process -> 409; hr2 resubmit -> STAFF approve -> 200 APPROVED;
//    hr2 GET /contact x2 -> 200 {email, phone} + 2 APPROVED_REQUEST logs; DN-03 /jobs/2/candidates shows canSeeContact=true,
//    accessVia=APPROVED_REQUEST with zero email/phone).
// 4. TC-T1-UT03-04: STAFF /staff/contact-access-logs filters & 400 negative params, candidate2 /me/contact-access-logs
//    isolation from candidate1, full 5-role RBAC 401/403 + hr1 MUST_CHANGE_PASSWORD, \u0000 control-char 400, SPA routes :3000.
// Cleans up all test-created rows in after() while keeping V83 seed id=1, applications 1..9, and hr1 100% intact.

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
    `${label}: error message must contain Vietnamese diacritics, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must not contain emoji`
  );
}

describe('Tier 1: UT-03 Candidate Contact Protection, Approval & Access Logs (T02372F)', () => {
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

  const createdRequestIds = [];
  const createdLogIds = [];
  const createdAppIds = [];
  const createdCvIds = [];
  const createdUserIds = [];

  before(async () => {
    [backendOnline, frontendOnline, mailpitOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL),
      isReachable(`${MAILPIT_BASE_URL}/api/v1/info`)
    ]);

    try {
      const check = await execPostgres('SELECT 1;');
      postgresAvailable = check === '1';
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
    }
  });

  after(async () => {
    if (!postgresAvailable) return;

    // Clean all test-created logs and contact requests strictly above V83 seed id=1
    await execPostgres('DELETE FROM contact_access_logs WHERE id > 1;');
    await execPostgres('DELETE FROM contact_requests WHERE id > 1;');

    if (createdLogIds.length > 0) {
      const lIds = createdLogIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 1);
      if (lIds.length > 0) {
        await execPostgres(`DELETE FROM contact_access_logs WHERE id IN (${lIds.join(',')});`);
      }
    }
    if (createdRequestIds.length > 0) {
      const rIds = createdRequestIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 1);
      if (rIds.length > 0) {
        await execPostgres(`DELETE FROM contact_requests WHERE id IN (${rIds.join(',')});`);
      }
    }

    if (createdAppIds.length > 0) {
      const aIds = createdAppIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 9);
      if (aIds.length > 0) {
        const joined = aIds.join(',');
        await execPostgres(`DELETE FROM application_cv_snapshots WHERE application_id IN (${joined});`);
        await execPostgres(`DELETE FROM application_status_history WHERE application_id IN (${joined});`);
        await execPostgres(`DELETE FROM applications WHERE id IN (${joined});`);
      }
    }

    if (createdCvIds.length > 0) {
      const cvIds = createdCvIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 3);
      if (cvIds.length > 0) {
        const joined = cvIds.join(',');
        await execPostgres(`DELETE FROM cv_sections WHERE cv_id IN (${joined});`);
        await execPostgres(`DELETE FROM cvs WHERE id IN (${joined});`);
      }
    }

    if (createdUserIds.length > 0) {
      const uIds = [...new Set(createdUserIds)]
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 9);
      if (uIds.length > 0) {
        const joined = uIds.join(',');
        await execPostgres(`DELETE FROM candidate_profiles WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM password_reset_tokens WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM users WHERE id IN (${joined});`);
      }
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT03-01: Contact masking & 403 CONTACT_LOCKED with zero audit logs
  // --------------------------------------------------------------------------
  it('TC-T1-UT03-01: Should mask candidate2 email/phone in search/sourcing and return 403 CONTACT_LOCKED on /contact without logging', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const logCountBefore = postgresAvailable
      ? Number(await execPostgres('SELECT count(*) FROM contact_access_logs;'))
      : null;

    // 1. HR search across :8080 and :3000 -> PUBLIC candidate2 visible with masked email/phone
    const [searchBackend, searchProxy, detailRes, dn03Res] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/candidates?page=1&size=20`, {
        headers: authHeaders(hr2.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/candidates?page=1&size=20`, {
        headers: authHeaders(hr2.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}`, {
        headers: authHeaders(hr2.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates`, {
        headers: authHeaders(hr2.token)
      })
    ]);

    assert.strictEqual(searchBackend.status, 200, `Search failed: ${searchBackend.rawText}`);
    assert.strictEqual(searchProxy.status, 200);
    assert.deepStrictEqual(searchProxy.body, searchBackend.body);
    assert.strictEqual(detailRes.status, 200, `Candidate detail failed: ${detailRes.rawText}`);
    assert.strictEqual(dn03Res.status, 200, `DN-03 sourcing failed: ${dn03Res.rawText}`);

    // No email/phone string anywhere in raw JSON responses
    assert.strictEqual(searchBackend.rawText.includes('@'), false, 'Search JSON must not leak any @ email');
    assert.strictEqual(detailRes.rawText.includes('@'), false, 'Detail JSON must not leak any @ email');
    assert.strictEqual(dn03Res.rawText.includes('@'), false, 'DN-03 sourcing JSON must not leak any @ email');

    const c2SearchItem = searchBackend.body.items.find((i) => i.userId === cand2.user.id);
    assert.ok(c2SearchItem, 'Public candidate2 must appear in /api/v1/candidates');
    assert.strictEqual(c2SearchItem.email, null);
    assert.strictEqual(c2SearchItem.phone, null);
    assert.strictEqual(c2SearchItem.canSeeContact, false);
    assert.strictEqual(c2SearchItem.accessVia, null);

    // PRIVATE candidate1 & REJECTED candidate3 must not be searchable
    assert.strictEqual(
      searchBackend.body.items.some((i) => i.userId === cand1.user.id || i.userId === cand3.user.id),
      false,
      'Non-public candidates must be excluded from /api/v1/candidates'
    );

    assert.strictEqual(detailRes.body.userId, cand2.user.id);
    assert.strictEqual(detailRes.body.email, null);
    assert.strictEqual(detailRes.body.phone, null);
    assert.strictEqual(detailRes.body.canSeeContact, false);

    const c2Sourced = dn03Res.body.items.find((i) => i.userId === cand2.user.id);
    assert.ok(c2Sourced, 'Public candidate2 must appear in DN-03 /jobs/2/candidates');
    assert.strictEqual(c2Sourced.canSeeContact, false);
    assert.strictEqual(c2Sourced.accessVia, null);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(c2Sourced, 'email'), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(c2Sourced, 'phone'), false);

    // 2. Direct /contact call while locked -> 403 CONTACT_LOCKED & zero new access logs
    const [lockedBackend, lockedProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact`, {
        headers: authHeaders(hr2.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact`, {
        headers: authHeaders(hr2.token)
      })
    ]);
    assertErrorContract(lockedBackend, 403, 'CONTACT_LOCKED', 'Locked /contact on :8080');
    assertErrorContract(lockedProxy, 403, 'CONTACT_LOCKED', 'Locked /contact on :3000');

    if (postgresAvailable) {
      const logCountAfter = Number(await execPostgres('SELECT count(*) FROM contact_access_logs;'));
      assert.strictEqual(logCountAfter, logCountBefore, '403 CONTACT_LOCKED must not insert contact_access_logs');
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT03-02: APPLICATION access via temp candidate & temp Co.1 HR + 404 PRIVATE/REJECTED guard
  // --------------------------------------------------------------------------
  it('TC-T1-UT03-02: Should grant APPLICATION contact access only to applied Company 1 HR (temp HR via Mailpit), block hr2, and return 404 on PRIVATE/REJECTED unlock requests', async () => {
    assert.ok(backendOnline && mailpitOnline && postgresAvailable, 'Backend, Mailpit, and Postgres must be reachable');

    // 1. Create ephemeral PRIVATE candidate applying ONLY to Company 1 job 1
    const tempCandEmail = nextEmail('cand-ut03');
    const insertedCandRaw = await execPostgres(
      `INSERT INTO users (email, password_hash, full_name, role_id, status, must_change_password, failed_login_count, created_at, updated_at)
       SELECT '${tempCandEmail}', password_hash, 'Ứng viên Tạm UT03', role_id, 'ACTIVE', FALSE, 0, NOW(), NOW()
       FROM users WHERE id = 1
       RETURNING id;`
    );
    const tempCandId = Number(insertedCandRaw.split(/\r?\n/)[0].trim());
    assert.ok(Number.isInteger(tempCandId) && tempCandId > 9, `Invalid tempCandId: ${insertedCandRaw}`);
    createdUserIds.push(tempCandId);

    const tempCandLogin = await loginUser(BACKEND_BASE_URL, tempCandEmail, DEV_SEED_PASSWORD);
    const profileRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/profiles/me`,
      {
        fullName: 'Ứng viên Tạm UT03',
        dob: '2002-05-15',
        gender: 'FEMALE',
        phone: '0988777666',
        email: tempCandEmail,
        address: 'Hà Nội',
        headline: 'Java Fresher',
        summary: 'Hồ sơ kiểm thử UT-03'
      },
      { headers: authHeaders(tempCandLogin.token) }
    );
    assert.strictEqual(profileRes.status, 200, `Temp candidate profile failed: ${profileRes.rawText}`);

    const cvRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs`,
      { name: 'CV UT03 Temp', targetPosition: 'Java Backend' },
      { headers: authHeaders(tempCandLogin.token) }
    );
    assert.strictEqual(cvRes.status, 201, `Create CV failed: ${cvRes.rawText}`);
    createdCvIds.push(cvRes.body.id);

    const applyRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/jobs/1/apply`,
      { cvId: cvRes.body.id, coverLetter: 'Ứng tuyển job 1 kiểm thử UT-03' },
      { headers: authHeaders(tempCandLogin.token) }
    );
    assert.strictEqual(applyRes.status, 201, `Apply job 1 failed: ${applyRes.rawText}`);
    createdAppIds.push(applyRes.body.id);

    // 2. Provision temporary Company 1 HR via Mailpit (never mutate hr1!)
    const tempHrEmail = nextEmail('hr-ut03-co1');
    const createHrRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/companies/1/hr-accounts`,
      { email: tempHrEmail, fullName: 'HR Tạm Công Ty 1' },
      { headers: authHeaders(staff1.token), timeoutMs: 8000 }
    );
    assert.strictEqual(createHrRes.status, 201, `Create temp Co1 HR failed: ${createHrRes.rawText}`);
    const tempHrId = createHrRes.body?.userId ?? createHrRes.body?.id;
    if (Number.isInteger(tempHrId) && !createdUserIds.includes(tempHrId)) {
      createdUserIds.push(tempHrId);
    }

    const mailList = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, tempHrEmail, {
      maxRetries: 25,
      intervalMs: 150
    });
    assert.ok(mailList?.messages?.length >= 1, `Mailpit missing email for ${tempHrEmail}`);
    const mailDetail = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${mailList.messages[0].ID}`);
    assert.strictEqual(mailDetail.status, 200);
    const tempPassword = extractTempPasswordFromEmail(mailDetail.body);

    const tempHrLogin = await loginUser(BACKEND_BASE_URL, tempHrEmail, tempPassword);
    if (Number.isInteger(tempHrLogin.user?.id) && !createdUserIds.includes(tempHrLogin.user.id)) {
      createdUserIds.push(tempHrLogin.user.id);
    }
    const changePwRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/auth/change-password`,
      { oldPassword: tempPassword, newPassword: HR_NEW_PASSWORD },
      { headers: authHeaders(tempHrLogin.token) }
    );
    assert.strictEqual(changePwRes.status, 200, `Change password failed: ${changePwRes.rawText}`);
    const activeCo1Hr = await loginUser(BACKEND_BASE_URL, tempHrEmail, HR_NEW_PASSWORD);

    // 3. Company 1 temp HR reveals temp candidate's contact -> 200 via APPLICATION (+1 log)
    const logCountBefore = Number(await execPostgres('SELECT count(*) FROM contact_access_logs;'));
    const revealRes = await http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${tempCandId}/contact`, {
      headers: authHeaders(activeCo1Hr.token)
    });
    assert.strictEqual(revealRes.status, 200, `Co1 HR reveal failed: ${revealRes.rawText}`);
    assert.strictEqual(revealRes.body.userId, tempCandId);
    assert.strictEqual(revealRes.body.email, tempCandEmail);
    assert.strictEqual(revealRes.body.phone, '0988777666');
    assert.strictEqual(revealRes.body.via, 'APPLICATION');
    const logCountAfter = Number(await execPostgres('SELECT count(*) FROM contact_access_logs;'));
    assert.strictEqual(logCountAfter, logCountBefore + 1, 'Successful APPLICATION reveal must add 1 audit log');

    // 4. Cross-company hr2 (Company 2) -> 403 CONTACT_LOCKED
    const hr2Locked = await http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${tempCandId}/contact`, {
      headers: authHeaders(hr2.token)
    });
    assertErrorContract(hr2Locked, 403, 'CONTACT_LOCKED', 'Company 2 hr2 on Company-1-only applicant');

    // 5. hr2 requesting unlock for PRIVATE temp candidate & REJECTED candidate3 -> 404 NOT_FOUND
    const reqPrivate = await http.post(
      `${BACKEND_BASE_URL}/api/v1/candidates/${tempCandId}/contact-requests`,
      { jobId: 2, reason: 'Thử xin mở hồ sơ đang PRIVATE' },
      { headers: authHeaders(hr2.token) }
    );
    assertErrorContract(reqPrivate, 404, 'NOT_FOUND', 'Contact request for PRIVATE temp candidate');

    const reqRejected = await http.post(
      `${BACKEND_BASE_URL}/api/v1/candidates/${cand3.user.id}/contact-requests`,
      { jobId: 2, reason: 'Thử xin mở hồ sơ bị REJECTED' },
      { headers: authHeaders(hr2.token) }
    );
    assertErrorContract(reqRejected, 404, 'NOT_FOUND', 'Contact request for REJECTED candidate3');
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT03-03: Full request -> reject -> resubmit -> approve -> reveal x2 -> DN-03 seam
  // --------------------------------------------------------------------------
  it('TC-T1-UT03-03: Should complete HR request -> STAFF reject (400/200/409) -> resubmit -> approve -> reveal x2 (2 logs) and reflect APPROVED_REQUEST in DN-03', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // 1. Cross-company jobId=1 -> 404 NOT_FOUND
    const crossJobReq = await http.post(
      `${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact-requests`,
      { jobId: 1, reason: 'Chọn nhầm JD công ty khác' },
      { headers: authHeaders(hr2.token) }
    );
    assertErrorContract(crossJobReq, 404, 'NOT_FOUND', 'Cross-company jobId=1 contact request');

    // 2. Valid request on Company 2 jobId=2 -> 201 PENDING
    const createRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact-requests`,
      { jobId: 2, reason: 'Cần liên hệ ứng viên Trần Thị Bình cho vị trí Java Backend' },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(createRes.status, 201, `Create contact request failed: ${createRes.rawText}`);
    assert.strictEqual(createRes.body.companyId, 2);
    assert.strictEqual(createRes.body.userId, cand2.user.id);
    assert.strictEqual(createRes.body.jobId, 2);
    assert.strictEqual(createRes.body.status, 'PENDING');
    const req1Id = createRes.body.id;
    createdRequestIds.push(req1Id);

    // Duplicate PENDING -> 409 CONFLICT
    const dupRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact-requests`,
      { jobId: 2, reason: 'Gửi lặp lại khi đang PENDING' },
      { headers: authHeaders(hr2.token) }
    );
    assertErrorContract(dupRes, 409, 'CONFLICT', 'Duplicate PENDING contact request');

    // 3. STAFF reject blank -> 400; valid reject -> 200 REJECTED; re-process -> 409
    const blankReject = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/contact-requests/${req1Id}/reject`,
      { reason: '   ' },
      { headers: authHeaders(staff1.token) }
    );
    assertErrorContract(blankReject, 400, 'VALIDATION_ERROR', 'Blank reject reason');

    const rejectRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/contact-requests/${req1Id}/reject`,
      { reason: 'Cần bổ sung mô tả phỏng vấn chi tiết hơn' },
      { headers: authHeaders(staff1.token) }
    );
    assert.strictEqual(rejectRes.status, 200, `Reject failed: ${rejectRes.rawText}`);
    assert.strictEqual(rejectRes.body.status, 'REJECTED');
    assert.strictEqual(rejectRes.body.rejectReason, 'Cần bổ sung mô tả phỏng vấn chi tiết hơn');

    const reApproveRejected = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/contact-requests/${req1Id}/approve`,
      {},
      { headers: authHeaders(staff1.token) }
    );
    assertErrorContract(reApproveRejected, 409, 'CONFLICT', 'Approve already REJECTED request');

    // 4. HR resubmits after REJECTED -> 201 PENDING -> STAFF approves -> 200 APPROVED
    const resubmitRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact-requests`,
      { jobId: 2, reason: 'Mời phỏng vấn kỹ thuật vòng 1 vị trí Backend Java' },
      { headers: authHeaders(hr2.token) }
    );
    assert.strictEqual(resubmitRes.status, 201, `Resubmit failed: ${resubmitRes.rawText}`);
    const req2Id = resubmitRes.body.id;
    createdRequestIds.push(req2Id);

    // STAFF lists PENDING filter and sees req2Id
    const staffListRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/staff/contact-requests?status=PENDING&page=1&size=20`,
      { headers: authHeaders(staff1.token) }
    );
    assert.strictEqual(staffListRes.status, 200);
    assert.ok(staffListRes.body.items.some((r) => r.id === req2Id && r.status === 'PENDING'));

    const approveRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/contact-requests/${req2Id}/approve`,
      {},
      { headers: authHeaders(staff1.token) }
    );
    assert.strictEqual(approveRes.status, 200, `Approve failed: ${approveRes.rawText}`);
    assert.strictEqual(approveRes.body.status, 'APPROVED');

    // Re-reject approved -> 409
    const rejectApproved = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/contact-requests/${req2Id}/reject`,
      { reason: 'Thử từ chối sau khi đã duyệt' },
      { headers: authHeaders(staff1.token) }
    );
    assertErrorContract(rejectApproved, 409, 'CONFLICT', 'Reject already APPROVED request');

    // 5. hr2 calls /contact TWICE (:8080 and :3000) -> 200 {email, phone} + 2 APPROVED_REQUEST log rows
    const logsBefore = postgresAvailable
      ? Number(
          await execPostgres(
            `SELECT count(*) FROM contact_access_logs WHERE company_id = 2 AND user_id = ${cand2.user.id} AND via = 'APPROVED_REQUEST';`
          )
        )
      : 0;

    const reveal1 = await http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact`, {
      headers: authHeaders(hr2.token)
    });
    const reveal2 = await http.get(`${FRONTEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact`, {
      headers: authHeaders(hr2.token)
    });
    for (const [label, r] of [[':8080', reveal1], [':3000', reveal2]]) {
      assert.strictEqual(r.status, 200, `Reveal ${label} failed: ${r.rawText}`);
      assert.strictEqual(r.body.userId, cand2.user.id);
      assert.strictEqual(r.body.email, 'candidate2@rikkeijobs.test');
      assert.strictEqual(r.body.via, 'APPROVED_REQUEST');
    }

    if (postgresAvailable) {
      const logsAfter = Number(
        await execPostgres(
          `SELECT count(*) FROM contact_access_logs WHERE company_id = 2 AND user_id = ${cand2.user.id} AND via = 'APPROVED_REQUEST';`
        )
      );
      assert.strictEqual(logsAfter - logsBefore, 2, 'Two /contact calls must write exactly 2 APPROVED_REQUEST log rows');
    }

    // 6. DN-03 /jobs/2/candidates reflects canSeeContact=true, accessVia=APPROVED_REQUEST while still ZERO email/phone
    const dn03After = await http.get(`${BACKEND_BASE_URL}/api/v1/jobs/2/candidates`, {
      headers: authHeaders(hr2.token)
    });
    assert.strictEqual(dn03After.status, 200);
    assert.strictEqual(dn03After.rawText.includes('@'), false, 'DN-03 sourcing must still emit zero emails');
    const c2After = dn03After.body.items.find((i) => i.userId === cand2.user.id);
    assert.ok(c2After);
    assert.strictEqual(c2After.canSeeContact, true);
    assert.strictEqual(c2After.accessVia, 'APPROVED_REQUEST');
    assert.strictEqual(Object.prototype.hasOwnProperty.call(c2After, 'email'), false);
    assert.strictEqual(Object.prototype.hasOwnProperty.call(c2After, 'phone'), false);
  });

  // --------------------------------------------------------------------------
  // TC-T1-UT03-04: Audit logs, candidate isolation, RBAC, 400 validation & SPA routes
  // --------------------------------------------------------------------------
  it('TC-T1-UT03-04: Should expose filtered STAFF logs, isolate candidate /me/contact-access-logs, enforce 400/401/403 RBAC, and serve SPA routes on :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // 1. STAFF log filter + invalid negative companyId/userId -> 400
    const staffLogsRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/staff/contact-access-logs?companyId=2&userId=${cand2.user.id}&page=1&size=20`,
      { headers: authHeaders(staff1.token) }
    );
    assert.strictEqual(staffLogsRes.status, 200, `STAFF logs failed: ${staffLogsRes.rawText}`);
    const co2Logs = staffLogsRes.body.items.filter(
      (row) => row.companyId === 2 && row.userId === cand2.user.id && row.via === 'APPROVED_REQUEST'
    );
    assert.ok(co2Logs.length >= 2, `Expected >= 2 APPROVED_REQUEST logs for (company=2, user=${cand2.user.id}), got ${co2Logs.length}`);

    for (const badQuery of ['companyId=0', 'companyId=-1', 'userId=0', 'userId=-5', 'from=2026-12-10T00:00:00Z&to=2026-12-01T00:00:00Z']) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/staff/contact-access-logs?${badQuery}`, {
          headers: authHeaders(staff1.token)
        }),
        400,
        'VALIDATION_ERROR',
        `STAFF logs invalid query ${badQuery}`
      );
    }

    // 2. Candidate /me/contact-access-logs isolation: cand2 sees Company 2 APPROVED_REQUEST, cand1 never sees cand2's Company 2 logs
    const [cand2LogsRes, cand1LogsRes] = await Promise.all([
      http.get(`${FRONTEND_BASE_URL}/api/v1/me/contact-access-logs?page=1&size=20`, {
        headers: authHeaders(cand2.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/me/contact-access-logs?page=1&size=20`, {
        headers: authHeaders(cand1.token)
      })
    ]);
    assert.strictEqual(cand2LogsRes.status, 200);
    assert.strictEqual(cand1LogsRes.status, 200);
    assert.ok(
      cand2LogsRes.body.items.filter((i) => i.companyId === 2 && i.via === 'APPROVED_REQUEST').length >= 2,
      'candidate2 must see >= 2 Company 2 APPROVED_REQUEST access log entries'
    );
    assert.strictEqual(
      cand1LogsRes.body.items.some((i) => i.companyId === 2 && i.via === 'APPROVED_REQUEST'),
      false,
      'candidate1 must never see candidate2 APPROVED_REQUEST logs'
    );

    // 3. Control character (\u0000) validation -> 400 VALIDATION_ERROR
    assertErrorContract(
      await http.get(`${BACKEND_BASE_URL}/api/v1/candidates?q=${encodeURIComponent('test\u0000')}`, {
        headers: authHeaders(hr2.token)
      }),
      400,
      'VALIDATION_ERROR',
      'NUL char in /candidates?q='
    );
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact-requests`,
        { jobId: 2, reason: 'Lý do chứa \u0000 NUL' },
        { headers: authHeaders(hr2.token) }
      ),
      400,
      'VALIDATION_ERROR',
      'NUL char in createContactRequest reason'
    );
    assertErrorContract(
      await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/contact-requests/1/reject`,
        { reason: 'Từ chối chứa \u0000 NUL' },
        { headers: authHeaders(staff1.token) }
      ),
      400,
      'VALIDATION_ERROR',
      'NUL char in rejectContactRequest reason'
    );

    // 4. RBAC 401/403 & hr1 MUST_CHANGE_PASSWORD across UT-03 endpoints
    const hrOnlyCalls = [
      (h) => http.get(`${BACKEND_BASE_URL}/api/v1/candidates`, { headers: h }),
      (h) => http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}`, { headers: h }),
      (h) => http.post(`${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact-requests`, { jobId: 2, reason: 'test' }, { headers: h }),
      (h) => http.get(`${BACKEND_BASE_URL}/api/v1/candidates/${cand2.user.id}/contact`, { headers: h })
    ];
    for (const call of hrOnlyCalls) {
      assertErrorContract(await call({}), 401, 'UNAUTHORIZED', 'Anon UT-03 HR route');
      assertErrorContract(await call(authHeaders(hr1.token)), 403, 'MUST_CHANGE_PASSWORD', 'hr1 UT-03 HR route');
      for (const [role, caller] of [['CANDIDATE', cand1], ['MENTOR', mentor1], ['STAFF', staff1], ['ADMIN', admin1]]) {
        assertErrorContract(await call(authHeaders(caller.token)), 403, 'FORBIDDEN', `${role} UT-03 HR route`);
      }
    }

    const staffOnlyCalls = [
      (h) => http.get(`${BACKEND_BASE_URL}/api/v1/staff/contact-requests`, { headers: h }),
      (h) => http.post(`${BACKEND_BASE_URL}/api/v1/staff/contact-requests/1/approve`, {}, { headers: h }),
      (h) => http.post(`${BACKEND_BASE_URL}/api/v1/staff/contact-requests/1/reject`, { reason: 'Lý do' }, { headers: h }),
      (h) => http.get(`${BACKEND_BASE_URL}/api/v1/staff/contact-access-logs`, { headers: h })
    ];
    for (const call of staffOnlyCalls) {
      assertErrorContract(await call({}), 401, 'UNAUTHORIZED', 'Anon UT-03 STAFF route');
      assertErrorContract(await call(authHeaders(hr1.token)), 403, 'MUST_CHANGE_PASSWORD', 'hr1 UT-03 STAFF route');
      for (const [role, caller] of [['CANDIDATE', cand1], ['HR', hr2], ['MENTOR', mentor1], ['ADMIN', admin1]]) {
        assertErrorContract(await call(authHeaders(caller.token)), 403, 'FORBIDDEN', `${role} UT-03 STAFF route`);
      }
    }

    assertErrorContract(await http.get(`${BACKEND_BASE_URL}/api/v1/me/contact-access-logs`), 401, 'UNAUTHORIZED', 'Anon /me/contact-access-logs');
    for (const [role, caller] of [['HR', hr2], ['MENTOR', mentor1], ['STAFF', staff1], ['ADMIN', admin1]]) {
      assertErrorContract(
        await http.get(`${BACKEND_BASE_URL}/api/v1/me/contact-access-logs`, { headers: authHeaders(caller.token) }),
        403,
        'FORBIDDEN',
        `${role} /me/contact-access-logs`
      );
    }

    // 5. SPA routes on :3000 return 200 text/html
    for (const spaPath of ['/hr/candidates', '/staff/contact-requests', '/staff/contact-logs', '/candidate/contact-logs']) {
      const res = await http.get(`${FRONTEND_BASE_URL}${spaPath}`, { timeoutMs: 8000 });
      assert.strictEqual(res.status, 200, `Expected 200 for ${spaPath}, got ${res.status}`);
      assert.ok((res.headers.get('content-type') || '').includes('text/html'));
      assert.ok(res.rawText.includes('<div id="root">'));
    }
  });
});
