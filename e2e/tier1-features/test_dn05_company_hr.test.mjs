// Tier 1: Feature Coverage — DN-05 Company Profile Preview, Staff Companies Directory & HR Lock/Unlock (T02315B)
// Verifies across :8080 and :3000:
// 1. GET /api/v1/staff/companies?q=&status=&page= (name/taxCode search, ACTIVE/LOCKED filter,
//    hrCount/jobCount, 400 on invalid status or control char q, %/_ wildcard escaping, UT-04 default compatibility)
// 2. GET /api/v1/staff/companies/{id} (company detail + hrAccounts, 400/404, non-STAFF 403, hr1 MUST_CHANGE_PASSWORD)
// 3. POST /api/v1/staff/hr-accounts/{id}/lock & /unlock using disposable ephemeral HR on Company 2:
//    - blank/whitespace/control-char reason -> 400 VALIDATION_ERROR
//    - non-HR users (CANDIDATE/MENTOR/STAFF/ADMIN) -> 404 NOT_FOUND
//    - lock -> 200 (LOCKED, lockedReason, lockedAt); double-lock -> 409 HR_ACCOUNT_ALREADY_LOCKED
//    - immediate JWT rejection (GET /companies/me -> 401 ACCOUNT_LOCKED) & login rejection (401 ACCOUNT_LOCKED)
//    - unlock -> 200 (ACTIVE, lockedReason=null, lockedAt=null); double-unlock -> 409 HR_ACCOUNT_ALREADY_ACTIVE
//    - re-login -> 200 & GET /companies/me -> 200
// 4. HR company profile multi-line description + PNG logo upload persistence (isolated ephemeral company)
// All ephemeral HR users and companies are cleaned up in after(); seeded hr1/hr2/company 1/2 remain untouched.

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
  nextEmail,
  authHeaders,
  loginUser,
  extractTempPasswordFromEmail,
  assertUnifiedErrorResponse,
  buildExactPngBuffer,
  buildLogoFormData,
  assertCloudinaryLogoUrl,
  fetchAndVerifyMockLogo,
  assertNoCloudinarySecrets,
  provisionCompanyAndHr
} from '../helpers/company-fixtures.mjs';

const execFileAsync = promisify(execFile);

const EXPECTED_LOCKED_MESSAGE = 'Tài khoản đã bị khóa bởi quản trị viên.';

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
    `${label}: error message must contain zero emoji`
  );
}

async function provisionActivatedHrOnCompany(companyId, prefix = 'dn05-lock-hr') {
  const hrEmail = nextEmail(prefix);
  const fullName = 'Nhân sự Kiểm thử DN05';
  const createRes = await http.post(
    `${BACKEND_BASE_URL}/api/v1/staff/companies/${companyId}/hr-accounts`,
    { email: hrEmail, fullName },
    { headers: authHeaders(staffAuthGlobal.token), timeoutMs: 8000 }
  );
  assert.strictEqual(
    createRes.status,
    201,
    `Failed to provision ephemeral HR on company ${companyId}: ${createRes.status} ${createRes.rawText}`
  );
  const created = createRes.body;

  const listBody = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, hrEmail, {
    maxRetries: 25,
    intervalMs: 150
  });
  assert.ok(
    listBody && Array.isArray(listBody.messages) && listBody.messages.length >= 1,
    `Mailpit did not receive onboarding email for ${hrEmail}`
  );
  const detailRes = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${listBody.messages[0].ID}`);
  assert.strictEqual(detailRes.status, 200, 'Failed to read Mailpit message detail');
  const tempPassword = extractTempPasswordFromEmail(detailRes.body);

  const firstLogin = await loginUser(BACKEND_BASE_URL, hrEmail, tempPassword);
  assert.strictEqual(firstLogin.mustChangePassword, true);

  const changeRes = await http.post(
    `${BACKEND_BASE_URL}/api/v1/auth/change-password`,
    { oldPassword: tempPassword, newPassword: HR_NEW_PASSWORD },
    { headers: authHeaders(firstLogin.token) }
  );
  assert.strictEqual(changeRes.status, 200, `change-password failed: ${changeRes.rawText}`);

  const activeLogin = await loginUser(BACKEND_BASE_URL, hrEmail, HR_NEW_PASSWORD);
  assert.strictEqual(activeLogin.mustChangePassword, false);

  return {
    userId: created.userId,
    companyId: created.companyId,
    email: hrEmail,
    fullName,
    password: HR_NEW_PASSWORD,
    token: activeLogin.token
  };
}

let staffAuthGlobal = null;

describe('Tier 1: DN-05 Company Profile Preview, Staff Companies & HR Lock/Unlock (T02315B)', () => {
  let backendOnline = false;
  let frontendOnline = false;
  let mailpitOnline = false;
  let postgresAvailable = false;

  let staffAuth = null;
  let hr1Auth = null;
  let hr2Auth = null;
  let candAuth = null;
  let mentorAuth = null;
  let adminAuth = null;

  const createdUserIds = [];
  const createdCompanyIds = [];

  before(async () => {
    backendOnline = await isReachable(`${BACKEND_BASE_URL}/api/v1/health`);
    frontendOnline = await isReachable(`${FRONTEND_BASE_URL}/api/v1/health`);
    mailpitOnline = await isReachable(MAILPIT_BASE_URL);

    try {
      const ok = await execPostgres('SELECT 1;');
      postgresAvailable = ok === '1';
    } catch {
      postgresAvailable = false;
    }

    if (backendOnline) {
      staffAuth = await loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test', DEV_SEED_PASSWORD);
      staffAuthGlobal = staffAuth;
      hr1Auth = await loginUser(BACKEND_BASE_URL, 'hr1@rikkeijobs.test', DEV_SEED_PASSWORD);
      hr2Auth = await loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD);
      candAuth = await loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD);
      mentorAuth = await loginUser(BACKEND_BASE_URL, 'mentor1@rikkeijobs.test', DEV_SEED_PASSWORD);
      adminAuth = await loginUser(BACKEND_BASE_URL, 'admin1@rikkeijobs.test', DEV_SEED_PASSWORD);
    }
  });

  after(async () => {
    if (!postgresAvailable) return;
    if (createdUserIds.length > 0) {
      const userIdList = createdUserIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 9);
      if (userIdList.length > 0) {
        const joined = userIdList.join(',');
        await execPostgres(`DELETE FROM password_reset_tokens WHERE user_id IN (${joined});`);
        await execPostgres(`DELETE FROM users WHERE id IN (${joined});`);
      }
    }
    if (createdCompanyIds.length > 0) {
      const compIdList = createdCompanyIds.map((id) => Number(id)).filter((id) => Number.isInteger(id) && id > 2);
      if (compIdList.length > 0) {
        await execPostgres(`DELETE FROM companies WHERE id IN (${compIdList.join(',')});`);
      }
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN05-01: GET /api/v1/staff/companies search, status filter, escaping & validation
  // --------------------------------------------------------------------------
  it('TC-T1-DN05-01: Should search by name/taxCode, filter ACTIVE/LOCKED, escape wildcards, and preserve UT-04 list compatibility', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    // Default UT-04 list call without filters returns hrCount & jobCount and preserves seeded companies
    const defaultRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies?page=1&size=100`, {
      headers: authHeaders(staffAuth.token)
    });
    assert.strictEqual(defaultRes.status, 200, `Default list failed: ${defaultRes.rawText}`);
    assert.strictEqual(defaultRes.body.page, 1);
    assert.strictEqual(defaultRes.body.size, 100);
    assert.ok(Array.isArray(defaultRes.body.items) && defaultRes.body.items.length >= 2);
    for (const item of defaultRes.body.items) {
      assert.strictEqual(typeof item.hrCount, 'number', 'hrCount must be numeric');
      assert.strictEqual(typeof item.jobCount, 'number', 'jobCount must be numeric');
      assert.ok(item.status === 'ACTIVE' || item.status === 'LOCKED');
    }

    // Search by company name (case-insensitive) via both :8080 and :3000
    const nameQuery = encodeURIComponent('đông dương');
    const [byNameBackend, byNameProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies?q=${nameQuery}`, {
        headers: authHeaders(staffAuth.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/companies?q=${nameQuery}`, {
        headers: authHeaders(staffAuth.token)
      })
    ]);
    assert.strictEqual(byNameBackend.status, 200);
    assert.strictEqual(byNameProxy.status, 200);
    assert.deepStrictEqual(byNameProxy.body, byNameBackend.body, ':3000 proxy must match :8080');
    assert.strictEqual(byNameBackend.body.items.length, 1);
    assert.strictEqual(byNameBackend.body.items[0].id, 2);
    assert.ok(byNameBackend.body.items[0].hrCount >= 1);
    assert.ok(byNameBackend.body.items[0].jobCount >= 3);

    // Search by Company 1 taxCode (0109283746)
    const byTaxRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies?q=0109283746`, {
      headers: authHeaders(staffAuth.token)
    });
    assert.strictEqual(byTaxRes.status, 200);
    assert.strictEqual(byTaxRes.body.items.length, 1);
    assert.strictEqual(byTaxRes.body.items[0].id, 1);
    assert.strictEqual(byTaxRes.body.items[0].taxCode, '0109283746');
    assert.ok(byTaxRes.body.items[0].hrCount >= 1);
    assert.ok(byTaxRes.body.items[0].jobCount >= 5);

    // Status filters: ACTIVE returns companies, LOCKED returns 0 items
    const activeRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/staff/companies?q=${nameQuery}&status=ACTIVE`,
      { headers: authHeaders(staffAuth.token) }
    );
    assert.strictEqual(activeRes.status, 200);
    assert.strictEqual(activeRes.body.items.length, 1);
    assert.strictEqual(activeRes.body.items[0].status, 'ACTIVE');

    const lockedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies?status=LOCKED`, {
      headers: authHeaders(staffAuth.token)
    });
    assert.strictEqual(lockedRes.status, 200);
    assert.strictEqual(lockedRes.body.items.length, 0);

    // Wildcard escaping (% and _) must not act as SQL wildcards matching all rows
    for (const wildcard of ['%', '_']) {
      const wildRes = await http.get(
        `${BACKEND_BASE_URL}/api/v1/staff/companies?q=${encodeURIComponent(wildcard)}`,
        { headers: authHeaders(staffAuth.token) }
      );
      assert.strictEqual(wildRes.status, 200);
      assert.strictEqual(wildRes.body.items.length, 0, `Wildcard "${wildcard}" must be escaped`);
    }

    // Invalid status and control chars in q -> 400 VALIDATION_ERROR
    const badStatusRes = await http.get(
      `${BACKEND_BASE_URL}/api/v1/staff/companies?status=INVALID_STATUS`,
      { headers: authHeaders(staffAuth.token) }
    );
    assertErrorContract(badStatusRes, 400, 'VALIDATION_ERROR', 'Invalid status filter');

    for (const badQ of ['test\u0000term', 'test\nterm']) {
      const badQRes = await http.get(
        `${BACKEND_BASE_URL}/api/v1/staff/companies?q=${encodeURIComponent(badQ)}`,
        { headers: authHeaders(staffAuth.token) }
      );
      assertErrorContract(badQRes, 400, 'VALIDATION_ERROR', 'Control character in q');
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN05-02: GET /api/v1/staff/companies/{id} detail, HR list & RBAC
  // --------------------------------------------------------------------------
  it('TC-T1-DN05-02: Should return company detail with hrAccounts on GET /staff/companies/{id} and enforce validation & RBAC', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');

    const [detailBackend, detailProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/2`, {
        headers: authHeaders(staffAuth.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/companies/2`, {
        headers: authHeaders(staffAuth.token)
      })
    ]);
    assert.strictEqual(detailBackend.status, 200);
    assert.strictEqual(detailProxy.status, 200);
    assert.deepStrictEqual(detailProxy.body, detailBackend.body);

    const detail = detailBackend.body;
    assert.strictEqual(detail.company.id, 2);
    assert.strictEqual(detail.company.hrCount, detail.hrAccounts.length);
    assert.ok(detail.company.jobCount >= 3);
    assert.ok(Array.isArray(detail.hrAccounts) && detail.hrAccounts.length >= 1);

    const hr2Row = detail.hrAccounts.find((h) => h.email === 'hr2@rikkeijobs.test');
    assert.ok(hr2Row, 'Company 2 hrAccounts must include hr2@rikkeijobs.test');
    assert.strictEqual(hr2Row.companyId, 2);
    assert.strictEqual(hr2Row.role, 'HR');
    assert.strictEqual(hr2Row.status, 'ACTIVE');
    assert.strictEqual(hr2Row.mustChangePassword, false);
    assert.strictEqual(hr2Row.lockedReason, null);
    assert.strictEqual(hr2Row.lockedAt, null);
    assert.ok(hr2Row.createdAt);

    // Invalid IDs (0, -1) -> 400 VALIDATION_ERROR; missing ID -> 404 NOT_FOUND
    for (const invalidId of [0, -1]) {
      const badIdRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/${invalidId}`, {
        headers: authHeaders(staffAuth.token)
      });
      assertErrorContract(badIdRes, 400, 'VALIDATION_ERROR', `Invalid companyId=${invalidId}`);
    }

    const notFoundRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/999999`, {
      headers: authHeaders(staffAuth.token)
    });
    assertErrorContract(notFoundRes, 404, 'NOT_FOUND', 'Missing company 999999');

    // Anonymous -> 401; non-STAFF roles -> 403 FORBIDDEN; hr1 -> 403 MUST_CHANGE_PASSWORD
    const anonRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/2`);
    assertErrorContract(anonRes, 401, 'UNAUTHORIZED', 'Anonymous GET /staff/companies/2');

    for (const [roleName, caller] of [
      ['CANDIDATE', candAuth],
      ['MENTOR', mentorAuth],
      ['HR (hr2)', hr2Auth],
      ['ADMIN', adminAuth]
    ]) {
      const forbiddenRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/2`, {
        headers: authHeaders(caller.token)
      });
      assertErrorContract(forbiddenRes, 403, 'FORBIDDEN', `${roleName} GET /staff/companies/2`);
    }

    const hr1Res = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/2`, {
      headers: authHeaders(hr1Auth.token)
    });
    assertErrorContract(hr1Res, 403, 'MUST_CHANGE_PASSWORD', 'hr1 GET /staff/companies/2');
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN05-03: Lock & unlock validation, non-HR 404 & RBAC guards
  // --------------------------------------------------------------------------
  it('TC-T1-DN05-03: Should reject blank/control-char lock reasons (400), non-HR targets (404), and non-STAFF callers (403)', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    const ephHr = await provisionActivatedHrOnCompany(2, 'dn05-guard-hr');
    createdUserIds.push(ephHr.userId);

    // Blank / whitespace / control-char reason -> 400 VALIDATION_ERROR
    for (const badReason of ['', '   ', 'invalid\u0000reason']) {
      const res = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/lock`,
        { reason: badReason },
        { headers: authHeaders(staffAuth.token) }
      );
      assertErrorContract(res, 400, 'VALIDATION_ERROR', `Lock with bad reason ${JSON.stringify(badReason)}`);
    }

    // Invalid userId <= 0 -> 400; missing userId 999999 -> 404
    const badLockIdRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/0/lock`,
      { reason: 'Kiểm tra ID không hợp lệ' },
      { headers: authHeaders(staffAuth.token) }
    );
    assertErrorContract(badLockIdRes, 400, 'VALIDATION_ERROR', 'Lock userId=0');

    const missingLockRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/999999/lock`,
      { reason: 'Tài khoản không tồn tại' },
      { headers: authHeaders(staffAuth.token) }
    );
    assertErrorContract(missingLockRes, 404, 'NOT_FOUND', 'Lock missing userId=999999');

    // Non-HR seeded accounts (candidate1, mentor1, staff1, admin1) -> 404 NOT_FOUND
    for (const [label, userObj] of [
      ['CANDIDATE', candAuth.user],
      ['MENTOR', mentorAuth.user],
      ['STAFF', staffAuth.user],
      ['ADMIN', adminAuth.user]
    ]) {
      const nonHrLockRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${userObj.id}/lock`,
        { reason: 'Không được khóa tài khoản ngoài vai trò HR' },
        { headers: authHeaders(staffAuth.token) }
      );
      assertErrorContract(nonHrLockRes, 404, 'NOT_FOUND', `Lock non-HR (${label})`);

      const nonHrUnlockRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${userObj.id}/unlock`,
        {},
        { headers: authHeaders(staffAuth.token) }
      );
      assertErrorContract(nonHrUnlockRes, 404, 'NOT_FOUND', `Unlock non-HR (${label})`);
    }

    // RBAC on lock/unlock endpoints
    const anonLockRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/lock`,
      { reason: 'Chưa xác thực' }
    );
    assertErrorContract(anonLockRes, 401, 'UNAUTHORIZED', 'Anonymous POST /lock');

    for (const [roleName, caller] of [
      ['CANDIDATE', candAuth],
      ['MENTOR', mentorAuth],
      ['HR (hr2)', hr2Auth],
      ['ADMIN', adminAuth]
    ]) {
      const forbiddenLock = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/lock`,
        { reason: 'Không có quyền' },
        { headers: authHeaders(caller.token) }
      );
      assertErrorContract(forbiddenLock, 403, 'FORBIDDEN', `${roleName} POST /lock`);

      const forbiddenUnlock = await http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/unlock`,
        {},
        { headers: authHeaders(caller.token) }
      );
      assertErrorContract(forbiddenUnlock, 403, 'FORBIDDEN', `${roleName} POST /unlock`);
    }

    const hr1LockRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/lock`,
      { reason: 'hr1 must change password' },
      { headers: authHeaders(hr1Auth.token) }
    );
    assertErrorContract(hr1LockRes, 403, 'MUST_CHANGE_PASSWORD', 'hr1 POST /lock');
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN05-04: Ephemeral HR lock -> immediate JWT & login 401 -> unlock -> recovery
  // --------------------------------------------------------------------------
  it('TC-T1-DN05-04: Should lock HR account, immediately reject pre-issued JWT and login with 401 ACCOUNT_LOCKED, enforce 409 conflicts, and unlock cleanly', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    const ephHr = await provisionActivatedHrOnCompany(2, 'dn05-lifecycle-hr');
    createdUserIds.push(ephHr.userId);

    // Pre-verify valid JWT before lock
    const beforeLockMe = await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me`, {
      headers: authHeaders(ephHr.token)
    });
    assert.strictEqual(beforeLockMe.status, 200);
    assert.strictEqual(beforeLockMe.body.id, 2);

    // Lock with multi-line Vietnamese reason
    const lockReason = 'Nhân sự đã chuyển bộ phận công tác.\nTạm ngưng quyền tuyển dụng từ tháng 12/2026.';
    const lockRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/lock`,
      { reason: lockReason },
      { headers: authHeaders(staffAuth.token) }
    );
    assert.strictEqual(lockRes.status, 200, `Lock failed: ${lockRes.rawText}`);
    assert.strictEqual(lockRes.body.id, ephHr.userId);
    assert.strictEqual(lockRes.body.companyId, 2);
    assert.strictEqual(lockRes.body.status, 'LOCKED');
    assert.strictEqual(lockRes.body.lockedReason, lockReason);
    assert.ok(lockRes.body.lockedAt && !Number.isNaN(Date.parse(lockRes.body.lockedAt)));

    // Verify staff company detail reflects LOCKED account state
    const detailLockedRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/2`, {
      headers: authHeaders(staffAuth.token)
    });
    assert.strictEqual(detailLockedRes.status, 200);
    const lockedEntry = detailLockedRes.body.hrAccounts.find((h) => h.id === ephHr.userId);
    assert.ok(lockedEntry, 'Ephemeral HR must appear in company 2 hrAccounts');
    assert.strictEqual(lockedEntry.status, 'LOCKED');
    assert.strictEqual(lockedEntry.lockedReason, lockReason);
    assert.ok(lockedEntry.lockedAt);

    // Double-lock -> 409 HR_ACCOUNT_ALREADY_LOCKED
    const doubleLockRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/lock`,
      { reason: 'Khóa lại lần hai' },
      { headers: authHeaders(staffAuth.token) }
    );
    assertErrorContract(doubleLockRes, 409, 'HR_ACCOUNT_ALREADY_LOCKED', 'Double lock HR');

    // Immediate rejection of ALREADY-ISSUED valid JWT across :8080 and :3000
    for (const [label, baseUrl] of [
      [':8080 GET /companies/me with locked JWT', BACKEND_BASE_URL],
      [':3000 GET /companies/me with locked JWT', FRONTEND_BASE_URL]
    ]) {
      const jwtRejectRes = await http.get(`${baseUrl}/api/v1/companies/me`, {
        headers: authHeaders(ephHr.token)
      });
      assertErrorContract(jwtRejectRes, 401, 'ACCOUNT_LOCKED', label);
      assert.strictEqual(jwtRejectRes.body.message, EXPECTED_LOCKED_MESSAGE);
    }

    // Login attempt while LOCKED -> 401 ACCOUNT_LOCKED
    const lockedLoginRes = await http.post(`${BACKEND_BASE_URL}/api/v1/auth/login`, {
      email: ephHr.email,
      password: ephHr.password
    });
    assertErrorContract(lockedLoginRes, 401, 'ACCOUNT_LOCKED', 'Login while LOCKED');
    assert.strictEqual(lockedLoginRes.body.message, EXPECTED_LOCKED_MESSAGE);

    // Unlock HR via :3000 proxy
    const unlockRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/unlock`,
      {},
      { headers: authHeaders(staffAuth.token) }
    );
    assert.strictEqual(unlockRes.status, 200, `Unlock failed: ${unlockRes.rawText}`);
    assert.strictEqual(unlockRes.body.id, ephHr.userId);
    assert.strictEqual(unlockRes.body.status, 'ACTIVE');
    assert.strictEqual(unlockRes.body.lockedReason, null);
    assert.strictEqual(unlockRes.body.lockedAt, null);

    // Double-unlock -> 409 HR_ACCOUNT_ALREADY_ACTIVE
    const doubleUnlockRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/hr-accounts/${ephHr.userId}/unlock`,
      {},
      { headers: authHeaders(staffAuth.token) }
    );
    assertErrorContract(doubleUnlockRes, 409, 'HR_ACCOUNT_ALREADY_ACTIVE', 'Double unlock HR');

    // Re-login and access /api/v1/companies/me -> 200
    const relogin = await loginUser(BACKEND_BASE_URL, ephHr.email, ephHr.password);
    const afterUnlockMe = await http.get(`${BACKEND_BASE_URL}/api/v1/companies/me`, {
      headers: authHeaders(relogin.token)
    });
    assert.strictEqual(afterUnlockMe.status, 200);
    assert.strictEqual(afterUnlockMe.body.id, 2);

    // Seeded hr2 must remain untouched & ACTIVE
    const hr2Check = await loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD);
    assert.strictEqual(hr2Check.user.status, 'ACTIVE');
  });

  // --------------------------------------------------------------------------
  // TC-T1-DN05-05: HR profile multi-line description + PNG logo upload + SPA routes
  // --------------------------------------------------------------------------
  it('TC-T1-DN05-05: Should persist multi-line description and CDN logo upload for /hr/company preview and serve SPA routes on :3000', async () => {
    assert.ok(backendOnline, 'Backend service must be reachable');
    assert.ok(frontendOnline, 'Frontend Nginx proxy must be reachable');
    assert.ok(mailpitOnline, 'Mailpit service must be reachable');

    const bundle = await provisionCompanyAndHr(BACKEND_BASE_URL, MAILPIT_BASE_URL, staffAuth.token, {
      activateHr: true
    });
    createdUserIds.push(bundle.hrAccount.userId);
    createdCompanyIds.push(bundle.company.id);

    const multiLineDescription = [
      'Đội ngũ kỹ sư Rikkei phát triển hệ thống tài chính và thương mại điện tử.',
      'Môi trường làm việc linh hoạt, chú trọng đào tạo thực chiến.',
      'Phúc lợi đầy đủ, thưởng hiệu suất và lộ trình thăng tiến rõ ràng.'
    ].join('\n');

    const updateRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/companies/me`,
      {
        name: bundle.company.name,
        industry: 'Công nghệ phần mềm',
        size: '201-1000',
        address: 'Tầng 21, Tòa nhà Handico, Phạm Hùng',
        city: 'Hà Nội',
        website: 'https://dn05-preview.example.vn',
        description: multiLineDescription,
        version: bundle.company.version
      },
      { headers: authHeaders(bundle.hrToken) }
    );
    assert.strictEqual(updateRes.status, 200, `Update company failed: ${updateRes.rawText}`);
    assert.strictEqual(updateRes.body.description, multiLineDescription);

    const pngBuf = buildExactPngBuffer(384);
    const logoRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/companies/me/logo`,
      buildLogoFormData(pngBuf, 'dn05-preview.png', 'image/png'),
      { headers: authHeaders(bundle.hrToken), timeoutMs: 8000 }
    );
    assert.strictEqual(logoRes.status, 200, `Logo upload failed: ${logoRes.rawText}`);
    assertCloudinaryLogoUrl(logoRes.body.logoUrl, bundle.company.id, 'png');
    assertNoCloudinarySecrets(logoRes.rawText);
    await fetchAndVerifyMockLogo(logoRes.body.logoUrl, pngBuf, 'image/png');

    // Verify persistence on GET /companies/me and GET /staff/companies/{id}
    const [meRes, staffDetailRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/companies/me`, {
        headers: authHeaders(bundle.hrToken)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/companies/${bundle.company.id}`, {
        headers: authHeaders(staffAuth.token)
      })
    ]);
    assert.strictEqual(meRes.status, 200);
    assert.strictEqual(meRes.body.description, multiLineDescription);
    assert.strictEqual(meRes.body.logoUrl, logoRes.body.logoUrl);

    assert.strictEqual(staffDetailRes.status, 200);
    assert.strictEqual(staffDetailRes.body.company.description, multiLineDescription);
    assert.strictEqual(staffDetailRes.body.company.logoUrl, logoRes.body.logoUrl);
    assert.strictEqual(staffDetailRes.body.company.hrCount, 1);
    assert.strictEqual(staffDetailRes.body.company.jobCount, 0);
    assert.strictEqual(staffDetailRes.body.hrAccounts.length, 1);
    assert.strictEqual(staffDetailRes.body.hrAccounts[0].email, bundle.hrEmail);
    assert.strictEqual(staffDetailRes.body.hrAccounts[0].mustChangePassword, false);

    // Verify SPA deep-links for /hr/company, /staff/companies, /staff/companies/2 on :3000
    for (const spaPath of ['/hr/company', '/staff/companies', '/staff/companies/2']) {
      const spaRes = await http.get(`${FRONTEND_BASE_URL}${spaPath}`, { timeoutMs: 8000 });
      assert.strictEqual(spaRes.status, 200, `Expected 200 for SPA ${spaPath}`);
      assert.ok((spaRes.headers.get('content-type') || '').includes('text/html'));
      assert.ok(spaRes.rawText.includes('<div id="root">'));
    }
  });
});
