// Tier 1: Feature Coverage — HS-05 Consent-Based Profile Visibility & Staff Review
// IMPORTANT: This suite REQUIRES a fresh stack per run:
//   docker compose -p rikkei-jobs --env-file .env.example down -v
//   APP_SECURITY_RATE_LIMIT_TRUST_PROXY_HEADERS=true docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
// Why: TC-T1-HS05-03/04 exercise candidate1's consent -> reject -> resubmit -> approve -> withdraw lifecycle
// (adding profile_reviews audit rows while restoring candidate1 to PRIVATE in after() for Tier 2/3/4 determinism).
// Uses loginUser (POST /api/v1/auth/login) instead of mock SSO to preserve the shared 60 req/60s /api/v1/auth/sso IP budget.
// Verifies HS-05 opaque-box acceptance criteria across :8080 and :3000:
// 1. Seed states: candidate1=PRIVATE, candidate2=PUBLIC, candidate3=REJECTED (with lastRejectionReason) + HR 404/200 + zero PII
// 2. Consent & transition boundaries: missing/false consent -> 400; PUT /profiles/me publicProfile=true -> 400; approve/reject/withdraw on PRIVATE -> 409
// 3. Publish -> PENDING (HR still 404 across /skills, /evaluations, /portfolio, /internships), staff queue & pagination/status bounds, 5-role RBAC (401/403)
// 4. Reject without/blank/>500 reason -> 400; reject with reason -> REJECTED + trimmed lastRejectionReason + review-history; resubmit -> approve -> PUBLIC (HR 200 zero PII) -> withdraw -> immediate HR 404 + full audit history

import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import {
  BACKEND_BASE_URL,
  FRONTEND_BASE_URL,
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

function assertErrorContract(res, expectedStatus, expectedCode, label) {
  assert.strictEqual(
    res.status,
    expectedStatus,
    `${label}: expected HTTP ${expectedStatus}, got ${res.status} (${res.rawText})`
  );
  assertUnifiedErrorResponse(res);
  assert.strictEqual(
    res.body.code,
    expectedCode,
    `${label}: expected code ${expectedCode}, got ${res.body.code}`
  );
  assert.ok(
    VIETNAMESE_DIACRITIC_REGEX.test(res.body.message),
    `${label}: expected Vietnamese diacritics in message, got "${res.body.message}"`
  );
  assert.strictEqual(
    EMOJI_REGEX.test(res.body.message),
    false,
    `${label}: error message must not contain emoji`
  );
}

function hrCandidatePaths(userId) {
  return [
    `/api/v1/profiles/${userId}/skills`,
    `/api/v1/profiles/${userId}/evaluations`,
    `/api/v1/profiles/${userId}/portfolio`,
    `/api/v1/profiles/${userId}/internships`
  ];
}

async function assertHrCandidateIsolation(hrToken, userId, expectPublic, label) {
  const headers = authHeaders(hrToken);
  await Promise.all(
    hrCandidatePaths(userId).map(async (path) => {
      const [directRes, proxyRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}${path}`, { headers }),
        http.get(`${FRONTEND_BASE_URL}${path}`, { headers })
      ]);
      if (expectPublic) {
        assert.strictEqual(directRes.status, 200, `${label} (:8080 ${path}): expected 200, got ${directRes.status} (${directRes.rawText})`);
        assert.strictEqual(proxyRes.status, 200, `${label} (:3000 ${path}): expected 200, got ${proxyRes.status} (${proxyRes.rawText})`);
        assert.deepStrictEqual(directRes.body, proxyRes.body, `${label} (${path}): :8080 and :3000 payloads must match`);
      } else {
        assertErrorContract(directRes, 404, 'NOT_FOUND', `${label} (:8080 ${path})`);
        assertErrorContract(proxyRes, 404, 'NOT_FOUND', `${label} (:3000 ${path})`);
      }
    })
  );
}

async function assertNoCandidatePiiLeaked(hrToken, userId, forbiddenEmail, forbiddenPhone, label) {
  const headers = authHeaders(hrToken);
  await Promise.all(
    hrCandidatePaths(userId).map(async (path) => {
      const res = await http.get(`${BACKEND_BASE_URL}${path}`, { headers });
      assert.strictEqual(res.status, 200, `${label} PII check (${path}): expected 200, got ${res.status}`);
      assert.ok(!res.rawText.includes(forbiddenEmail), `${label} (${path}): candidate email must never leak to HR`);
      assert.ok(!res.rawText.includes(forbiddenPhone), `${label} (${path}): candidate phone must never leak to HR`);
      assert.ok(!res.rawText.includes('"email"'), `${label} (${path}): unexpected "email" JSON key for HR`);
      assert.ok(!res.rawText.includes('"phone"'), `${label} (${path}): unexpected "phone" JSON key for HR`);
    })
  );
}

describe('Tier 1: HS-05 Consent-Based Profile Visibility & Staff Review', () => {
  let backendOnline = false;
  let frontendOnline = false;

  let candidate1Auth = null;
  let candidate2Auth = null;
  let candidate3Auth = null;
  let hr1Auth = null;
  let hr2Auth = null;
  let mentor1Auth = null;
  let staff1Auth = null;
  let admin1Auth = null;

  before(async () => {
    [backendOnline, frontendOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL)
    ]);

    if (backendOnline) {
      [
        candidate1Auth,
        candidate2Auth,
        candidate3Auth,
        hr1Auth,
        hr2Auth,
        mentor1Auth,
        staff1Auth,
        admin1Auth
      ] = await Promise.all([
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
    if (!backendOnline || !candidate1Auth) return;

    // Restore candidate1 to PRIVATE while keeping candidate2 (PUBLIC) and candidate3 (REJECTED) intact
    const stateRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
      headers: authHeaders(candidate1Auth.token)
    });
    if (stateRes.status === 200) {
      const vis = stateRes.body?.visibility;
      if (vis === 'REJECTED') {
        const resubmitRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
          { consent: true },
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(resubmitRes.status, 200, `Cleanup resubmit failed: ${resubmitRes.status}`);
      }
      if (vis === 'PENDING' || vis === 'PUBLIC' || vis === 'REJECTED') {
        const withdrawRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`,
          {},
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(withdrawRes.status, 200, `Cleanup withdraw failed: ${withdrawRes.status}`);
      }
    }

    const [c1After, c2After, c3After] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: authHeaders(candidate1Auth.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: authHeaders(candidate2Auth.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: authHeaders(candidate3Auth.token) })
    ]);
    assert.strictEqual(c1After.body?.visibility, 'PRIVATE', 'candidate1 must end in PRIVATE seed state');
    assert.strictEqual(c2After.body?.visibility, 'PUBLIC', 'candidate2 PUBLIC seed state must stay preserved');
    assert.strictEqual(c3After.body?.visibility, 'REJECTED', 'candidate3 REJECTED seed state must stay preserved');
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS05-01: Seed visibility states across :8080 and :3000 + HR gate & zero PII
  // --------------------------------------------------------------------------
  it('TC-T1-HS05-01: Should verify V50 seed states (candidate1=PRIVATE, candidate2=PUBLIC, candidate3=REJECTED) across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const [c1Direct, c1Proxy, c2Direct, c3Direct] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
        headers: authHeaders(candidate1Auth.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/profiles/me/visibility`, {
        headers: authHeaders(candidate1Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
        headers: authHeaders(candidate3Auth.token)
      })
    ]);

    assert.strictEqual(c1Direct.status, 200);
    assert.strictEqual(c1Proxy.status, 200);
    assert.deepStrictEqual(c1Direct.body, c1Proxy.body, 'candidate1 visibility must match across :8080 and :3000');
    assert.strictEqual(c1Direct.body.visibility, 'PRIVATE');
    assert.strictEqual(c1Direct.body.publicProfile, false);
    assert.strictEqual(c1Direct.body.visibleToRecruiters, false);
    assert.strictEqual(c1Direct.body.lastRejectionReason, null);

    assert.strictEqual(c2Direct.status, 200);
    assert.strictEqual(c2Direct.body.visibility, 'PUBLIC');
    assert.strictEqual(c2Direct.body.publicProfile, true);
    assert.strictEqual(c2Direct.body.visibleToRecruiters, true);
    assert.strictEqual(c2Direct.body.lastRejectionReason, null);
    assert.ok(typeof c2Direct.body.consentAt === 'string' && c2Direct.body.consentAt.length > 0);

    assert.strictEqual(c3Direct.status, 200);
    assert.strictEqual(c3Direct.body.visibility, 'REJECTED');
    assert.strictEqual(c3Direct.body.publicProfile, true);
    assert.strictEqual(c3Direct.body.visibleToRecruiters, false);
    assert.ok(
      typeof c3Direct.body.lastRejectionReason === 'string' && c3Direct.body.lastRejectionReason.trim().length > 0,
      'candidate3 REJECTED seed must include non-empty lastRejectionReason'
    );

    // HR access matches visibility predicate & UT-01/UT-02 cv-snapshot remains readable when PRIVATE
    const [, , , , cvSnapshotRes] = await Promise.all([
      assertHrCandidateIsolation(hr2Auth.token, candidate1Auth.user.id, false, 'PRIVATE candidate1'),
      assertHrCandidateIsolation(hr2Auth.token, candidate3Auth.user.id, false, 'REJECTED candidate3'),
      assertHrCandidateIsolation(hr2Auth.token, candidate2Auth.user.id, true, 'PUBLIC candidate2'),
      assertNoCandidatePiiLeaked(
        hr2Auth.token,
        candidate2Auth.user.id,
        'candidate2@rikkeijobs.test',
        '0912345678',
        'PUBLIC candidate2'
      ),
      http.get(`${BACKEND_BASE_URL}/api/v1/hr/jobs/2/applications/1/cv-snapshot`, {
        headers: authHeaders(hr2Auth.token)
      })
    ]);
    assert.strictEqual(cvSnapshotRes.status, 200, 'Legitimate application cv-snapshot must remain accessible while profile is PRIVATE');
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS05-02: Consent validation, HS-02 bypass rejection, and 409/404 transition guards
  // --------------------------------------------------------------------------
  it('TC-T1-HS05-02: Should reject missing/false consent (400), HS-02 publicProfile=true bypass (400), and invalid PRIVATE transitions (409/404)', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    await Promise.all(
      [
        ['empty object', {}],
        ['consent false', { consent: false }],
        ['consent null', { consent: null }]
      ].map(async ([label, body]) => {
        const [directErr, proxyErr] = await Promise.all([
          http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/publish`, body, {
            headers: authHeaders(candidate1Auth.token)
          }),
          http.post(`${FRONTEND_BASE_URL}/api/v1/profiles/me/publish`, body, {
            headers: authHeaders(candidate1Auth.token)
          })
        ]);
        assertErrorContract(directErr, 400, 'VALIDATION_ERROR', `:8080 publish ${label}`);
        assertErrorContract(proxyErr, 400, 'VALIDATION_ERROR', `:3000 publish ${label}`);
      })
    );

    // HS-02 PUT /api/v1/profiles/me with publicProfile=true must be rejected with 400 VALIDATION_ERROR
    const meProfileRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(meProfileRes.status, 200);

    const [
      bypassRes,
      approvePrivateRes,
      rejectPrivateRes,
      withdrawPrivateRes,
      approveMissingRes,
      approveInvalidIdRes
    ] = await Promise.all([
      http.put(
        `${BACKEND_BASE_URL}/api/v1/profiles/me`,
        {
          fullName: meProfileRes.body.fullName || 'Nguyễn Văn An',
          publicProfile: true
        },
        { headers: authHeaders(candidate1Auth.token) }
      ),
      http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/approve`,
        {},
        { headers: authHeaders(staff1Auth.token) }
      ),
      http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/reject`,
        { reason: 'Hồ sơ chưa gửi duyệt' },
        { headers: authHeaders(staff1Auth.token) }
      ),
      http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`,
        {},
        { headers: authHeaders(candidate1Auth.token) }
      ),
      http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/profiles/999999/approve`,
        {},
        { headers: authHeaders(staff1Auth.token) }
      ),
      http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/profiles/not-a-number/approve`,
        {},
        { headers: authHeaders(staff1Auth.token) }
      )
    ]);

    assertErrorContract(bypassRes, 400, 'VALIDATION_ERROR', 'PUT /profiles/me publicProfile=true bypass');
    assertErrorContract(approvePrivateRes, 409, 'INVALID_VISIBILITY_TRANSITION', 'STAFF approve PRIVATE');
    assertErrorContract(rejectPrivateRes, 409, 'INVALID_VISIBILITY_TRANSITION', 'STAFF reject PRIVATE');
    assertErrorContract(withdrawPrivateRes, 409, 'INVALID_VISIBILITY_TRANSITION', 'Candidate withdraw PRIVATE');
    assertErrorContract(approveMissingRes, 404, 'NOT_FOUND', 'STAFF approve 999999');
    assertErrorContract(approveInvalidIdRes, 400, 'VALIDATION_ERROR', 'STAFF approve invalid userId');
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS05-03: Publish -> PENDING, HR stays 404, Staff queue & RBAC matrix
  // --------------------------------------------------------------------------
  it('TC-T1-HS05-03: Should move candidate1 PRIVATE -> PENDING on publish, keep HR blocked (404), populate staff queue, and enforce 401/403 RBAC', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const publishRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/profiles/me/publish`,
      { consent: true },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(publishRes.status, 200, `Publish failed: ${publishRes.status} (${publishRes.rawText})`);
    assert.strictEqual(publishRes.body?.visibility, 'PENDING');
    assert.strictEqual(publishRes.body?.publicProfile, true);
    assert.strictEqual(publishRes.body?.visibleToRecruiters, false);
    assert.ok(typeof publishRes.body?.consentAt === 'string' && publishRes.body.consentAt.length > 0);

    // Run independent PENDING-state read, double-publish 409, queue checks, and full RBAC matrix concurrently
    const [doublePublishRes, , queueDirect, queueProxy, hr1QueueRes] = await Promise.all([
      http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
        { consent: true },
        { headers: authHeaders(candidate1Auth.token) }
      ),
      assertHrCandidateIsolation(hr2Auth.token, candidate1Auth.user.id, false, 'PENDING candidate1'),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?status=PENDING&page=1&size=20`, {
        headers: authHeaders(staff1Auth.token)
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/profile-reviews?status=PENDING&page=1&size=20`, {
        headers: authHeaders(staff1Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews`, {
        headers: authHeaders(hr1Auth.token)
      }),
      ...['status=PUBLIC', 'page=0', 'size=0', 'size=101', 'sort=userId,desc'].map(async (query) => {
        const badQueueRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?${query}`, {
          headers: authHeaders(staff1Auth.token)
        });
        assertErrorContract(badQueueRes, 400, 'VALIDATION_ERROR', `Staff queue [${query}]`);
      }),
      Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`),
        http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/publish`, { consent: true }),
        http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`, {}),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/review-history`),
        http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews`),
        http.post(`${BACKEND_BASE_URL}/api/v1/staff/profiles/1/approve`, {}),
        http.post(`${BACKEND_BASE_URL}/api/v1/staff/profiles/1/reject`, { reason: 'x' })
      ]).then((responses) => {
        for (const res of responses) {
          assertErrorContract(res, 401, 'UNAUTHORIZED', 'Anonymous HS-05 endpoint');
        }
      }),
      ...[
        ['CANDIDATE', candidate2Auth],
        ['HR', hr2Auth],
        ['MENTOR', mentor1Auth],
        ['ADMIN', admin1Auth]
      ].map(async ([roleName, auth]) => {
        const h = authHeaders(auth.token);
        const [qRes, aRes, rRes] = await Promise.all([
          http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?status=PENDING`, { headers: h }),
          http.post(`${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/approve`, {}, { headers: h }),
          http.post(
            `${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/reject`,
            { reason: 'Forbidden probe' },
            { headers: h }
          )
        ]);
        assertErrorContract(qRes, 403, 'FORBIDDEN', `${roleName} GET /staff/profile-reviews`);
        assertErrorContract(aRes, 403, 'FORBIDDEN', `${roleName} POST /staff/profiles/{id}/approve`);
        assertErrorContract(rRes, 403, 'FORBIDDEN', `${roleName} POST /staff/profiles/{id}/reject`);
      }),
      ...[
        ['STAFF', staff1Auth],
        ['HR', hr2Auth],
        ['MENTOR', mentor1Auth],
        ['ADMIN', admin1Auth]
      ].map(async ([roleName, auth]) => {
        const h = authHeaders(auth.token);
        const [vRes, pRes, wRes, hRes] = await Promise.all([
          http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: h }),
          http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/publish`, { consent: true }, { headers: h }),
          http.post(`${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`, {}, { headers: h }),
          http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/review-history`, { headers: h })
        ]);
        assertErrorContract(vRes, 403, 'FORBIDDEN', `${roleName} GET /profiles/me/visibility`);
        assertErrorContract(pRes, 403, 'FORBIDDEN', `${roleName} POST /profiles/me/publish`);
        assertErrorContract(wRes, 403, 'FORBIDDEN', `${roleName} POST /profiles/me/withdraw`);
        assertErrorContract(hRes, 403, 'FORBIDDEN', `${roleName} GET /profiles/me/review-history`);
      })
    ]);

    assertErrorContract(doublePublishRes, 409, 'INVALID_VISIBILITY_TRANSITION', 'Double publish while PENDING');
    assertErrorContract(hr1QueueRes, 403, 'MUST_CHANGE_PASSWORD', 'hr1 GET /staff/profile-reviews');

    assert.strictEqual(queueDirect.status, 200);
    assert.strictEqual(queueProxy.status, 200);
    assert.deepStrictEqual(queueDirect.body, queueProxy.body, 'Staff review queue must match across :8080 and :3000');
    assert.strictEqual(queueDirect.body?.page, 1);
    assert.strictEqual(queueDirect.body?.size, 20);
    assert.ok(queueDirect.body?.totalItems >= 1, 'Pending queue must have at least 1 item');

    const queuedCand1 = (queueDirect.body?.items || []).find((row) => row.userId === candidate1Auth.user.id);
    assert.ok(queuedCand1, 'Pending review queue must include candidate1');
    assert.strictEqual(queuedCand1.email, undefined, 'Pending review queue must mask email (UT-03)');
    assert.strictEqual(queuedCand1.phone, undefined, 'Pending review queue must mask phone (UT-03)');
    assert.strictEqual(queuedCand1.address, undefined, 'Pending review queue must mask address (UT-03)');
    assert.ok(typeof queuedCand1.fullName === 'string' && queuedCand1.fullName.length > 0);
    assert.strictEqual(queuedCand1.classCode, 'KS25-CNTT1');
    assert.strictEqual(queuedCand1.courseName, 'K25');
    assert.strictEqual(typeof queuedCand1.rejectedTimes, 'number');
    assert.ok(typeof queuedCand1.submittedAt === 'string' && !Number.isNaN(Date.parse(queuedCand1.submittedAt)));
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS05-04: Reject (400/200) -> Resubmit -> Approve -> PUBLIC (HR 200) -> Withdraw (HR 404) & Audit
  // --------------------------------------------------------------------------
  it('TC-T1-HS05-04: Should complete reject -> resubmit -> approve (HR 200 zero PII) -> immediate withdraw (HR 404) with complete review-history', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // Reject validation: missing/blank/>500 reason -> 400 VALIDATION_ERROR
    await Promise.all(
      [
        ['empty object', {}],
        ['blank reason', { reason: '   ' }],
        ['reason > 500 chars', { reason: 'x'.repeat(501) }]
      ].map(async ([label, body]) => {
        const errRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/reject`,
          body,
          { headers: authHeaders(staff1Auth.token) }
        );
        assertErrorContract(errRes, 400, 'VALIDATION_ERROR', `STAFF reject [${label}]`);
      })
    );

    // Staff rejects with padded reason -> REJECTED + trimmed reason
    const rawReason = '  Cần bổ sung mô tả dự án và kết quả đạt được  ';
    const trimmedReason = 'Cần bổ sung mô tả dự án và kết quả đạt được';
    const rejectRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/reject`,
      { reason: rawReason },
      { headers: authHeaders(staff1Auth.token) }
    );
    assert.strictEqual(rejectRes.status, 200, `STAFF reject failed: ${rejectRes.status} (${rejectRes.rawText})`);
    assert.strictEqual(rejectRes.body?.visibility, 'REJECTED');
    assert.strictEqual(rejectRes.body?.visibleToRecruiters, false);
    assert.strictEqual(rejectRes.body?.lastRejectionReason, trimmedReason);

    const [candRejectedState, , rejectedHistoryRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
        headers: authHeaders(candidate1Auth.token)
      }),
      assertHrCandidateIsolation(hr2Auth.token, candidate1Auth.user.id, false, 'REJECTED candidate1'),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/review-history?page=1&size=20&sort=createdAt,desc`, {
        headers: authHeaders(candidate1Auth.token)
      }),
      ...['page=0', 'size=0', 'size=101', 'sort=userId,desc'].map(async (query) => {
        const badHistRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/review-history?${query}`, {
          headers: authHeaders(candidate1Auth.token)
        });
        assertErrorContract(badHistRes, 400, 'VALIDATION_ERROR', `Review history [${query}]`);
      })
    ]);

    assert.strictEqual(candRejectedState.status, 200);
    assert.strictEqual(candRejectedState.body?.visibility, 'REJECTED');
    assert.strictEqual(candRejectedState.body?.lastRejectionReason, trimmedReason);

    assert.strictEqual(rejectedHistoryRes.status, 200);
    assert.strictEqual(rejectedHistoryRes.body?.totalItems, 2);
    assert.strictEqual(rejectedHistoryRes.body?.items?.[0]?.action, 'REJECT');
    assert.strictEqual(rejectedHistoryRes.body?.items?.[0]?.reason, trimmedReason);
    assert.strictEqual(rejectedHistoryRes.body?.items?.[0]?.actorId, staff1Auth.user.id);
    assert.ok(!Number.isNaN(Date.parse(rejectedHistoryRes.body?.items?.[0]?.createdAt)));
    assert.strictEqual(rejectedHistoryRes.body?.items?.[1]?.action, 'SUBMIT');
    assert.strictEqual(rejectedHistoryRes.body?.items?.[1]?.actorId, candidate1Auth.user.id);

    // Candidate resubmits -> PENDING (lastRejectionReason cleared)
    const resubmitRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
      { consent: true },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(resubmitRes.status, 200);
    assert.strictEqual(resubmitRes.body?.visibility, 'PENDING');
    assert.strictEqual(resubmitRes.body?.visibleToRecruiters, false);
    assert.strictEqual(resubmitRes.body?.lastRejectionReason, null);

    // Staff approves -> PUBLIC
    const approveRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/approve`,
      {},
      { headers: authHeaders(staff1Auth.token) }
    );
    assert.strictEqual(approveRes.status, 200, `STAFF approve failed: ${approveRes.status} (${approveRes.rawText})`);
    assert.strictEqual(approveRes.body?.visibility, 'PUBLIC');
    assert.strictEqual(approveRes.body?.publicProfile, true);
    assert.strictEqual(approveRes.body?.visibleToRecruiters, true);

    // Approve again while PUBLIC -> 409, and HR sees 200 across all 4 endpoints with zero PII leaked
    const [reApproveRes] = await Promise.all([
      http.post(
        `${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/approve`,
        {},
        { headers: authHeaders(staff1Auth.token) }
      ),
      assertHrCandidateIsolation(hr2Auth.token, candidate1Auth.user.id, true, 'PUBLIC candidate1'),
      assertNoCandidatePiiLeaked(
        hr2Auth.token,
        candidate1Auth.user.id,
        'candidate1@rikkeijobs.test',
        '0901234567',
        'PUBLIC candidate1'
      )
    ]);
    assertErrorContract(reApproveRes, 409, 'INVALID_VISIBILITY_TRANSITION', 'STAFF approve already PUBLIC');

    // Candidate withdraws -> PRIVATE immediately
    const withdrawRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/profiles/me/withdraw`,
      {},
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(withdrawRes.status, 200, `Withdraw failed: ${withdrawRes.status} (${withdrawRes.rawText})`);
    assert.strictEqual(withdrawRes.body?.visibility, 'PRIVATE');
    assert.strictEqual(withdrawRes.body?.publicProfile, false);
    assert.strictEqual(withdrawRes.body?.visibleToRecruiters, false);
    assert.ok(typeof withdrawRes.body?.consentWithdrawnAt === 'string' && withdrawRes.body.consentWithdrawnAt.length > 0);

    // Immediate HR 404 on the very next request + full 5-transition audit history
    const [, fullHistoryRes] = await Promise.all([
      assertHrCandidateIsolation(hr2Auth.token, candidate1Auth.user.id, false, 'Withdrawn candidate1'),
      http.get(
        `${FRONTEND_BASE_URL}/api/v1/profiles/me/review-history?page=1&size=20&sort=createdAt,desc`,
        { headers: authHeaders(candidate1Auth.token) }
      )
    ]);
    assert.strictEqual(fullHistoryRes.status, 200);
    assert.strictEqual(fullHistoryRes.body?.totalItems, 5);
    const expectedActions = [
      ['WITHDRAW', candidate1Auth.user.id, null],
      ['APPROVE', staff1Auth.user.id, null],
      ['SUBMIT', candidate1Auth.user.id, null],
      ['REJECT', staff1Auth.user.id, trimmedReason],
      ['SUBMIT', candidate1Auth.user.id, null]
    ];
    for (let i = 0; i < expectedActions.length; i++) {
      const [expectedAction, expectedActorId, expectedReason] = expectedActions[i];
      const entry = fullHistoryRes.body.items[i];
      assert.strictEqual(entry.action, expectedAction, `History[${i}] action mismatch`);
      assert.strictEqual(entry.actorId, expectedActorId, `History[${i}] actorId mismatch`);
      assert.strictEqual(entry.reason, expectedReason, `History[${i}] reason mismatch`);
      assert.ok(typeof entry.createdAt === 'string' && !Number.isNaN(Date.parse(entry.createdAt)), `History[${i}] createdAt invalid`);
    }
  });
});
