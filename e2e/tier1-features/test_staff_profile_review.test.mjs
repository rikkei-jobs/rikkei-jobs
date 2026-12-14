// Tier 1: Feature Coverage — HS-06 Staff Profile Review, Masked Preview & Self-Declared Edits
// Uses loginUser (POST /api/v1/auth/login) instead of mock SSO to preserve the shared /auth/sso IP budget.
// Placed after test_profile_visibility and test_cv_builder in e2e/run-all.mjs.
// Restores candidate1 (profile, SELF_SKILL scores, PRIVATE visibility) and candidate3 (REJECTED V50 reason)
// in after() so Tier 2/3/4 suites remain 100% deterministic.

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

const V50_CAND3_REJECTION_REASON = 'Mô tả dự án còn sơ sài, vui lòng bổ sung vai trò và kết quả cụ thể.';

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

function assertNoMaskedContacts(res, forbiddenEmail, forbiddenPhone, label) {
  assert.ok(!res.rawText.includes(forbiddenEmail), `${label}: must not leak email`);
  assert.ok(!res.rawText.includes(forbiddenPhone), `${label}: must not leak phone`);
  assert.ok(!res.rawText.includes('"email"'), `${label}: JSON must omit "email" key`);
  assert.ok(!res.rawText.includes('"phone"'), `${label}: JSON must omit "phone" key`);
  assert.ok(!res.rawText.includes('"address"'), `${label}: JSON must omit "address" key`);
}

describe('Tier 1: HS-06 Staff Profile Review, Masked Preview & Self-Declared Edits', () => {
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

  let originalCand1Profile = null;
  let originalCand3Profile = null;
  let originalCand1SelfSkills = null;
  let javaSkillId = null;
  let javaVerifiedScoreBefore = null;
  let javaVerifiedEvidencesBefore = null;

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

      const [c1ProfileRes, c3ProfileRes, c1SkillsRes] = await Promise.all([
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, { headers: authHeaders(candidate1Auth.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, { headers: authHeaders(candidate3Auth.token) }),
        http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/skills`, { headers: authHeaders(candidate1Auth.token) })
      ]);
      assert.strictEqual(c1ProfileRes.status, 200);
      assert.strictEqual(c3ProfileRes.status, 200);
      assert.strictEqual(c1SkillsRes.status, 200);

      originalCand1Profile = c1ProfileRes.body;
      originalCand3Profile = c3ProfileRes.body;
      originalCand1SelfSkills = (c1SkillsRes.body || [])
        .filter((item) => Array.isArray(item.evidences) && item.evidences.some((ev) => ev.source === 'SELF') && item.selfScore !== null)
        .map((item) => ({ skillId: item.skill.id, selfScore: item.selfScore }));

      const javaItem = (c1SkillsRes.body || []).find((item) => item.skill?.code === 'JAVA');
      assert.ok(javaItem, 'candidate1 must have JAVA skill item');
      javaSkillId = javaItem.skill.id;
      javaVerifiedScoreBefore = javaItem.verifiedScore;
      javaVerifiedEvidencesBefore = (javaItem.evidences || []).filter((ev) => ev.verified === true);

      // Submit candidate1 first, then candidate3 so consentAt ASC ordering places candidate1 ahead of candidate3
      const pub1 = await http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
        { consent: true },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(pub1.status, 200, `Publish candidate1 failed: ${pub1.status} (${pub1.rawText})`);

      const pub3 = await http.post(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
        { consent: true },
        { headers: authHeaders(candidate3Auth.token) }
      );
      assert.strictEqual(pub3.status, 200, `Publish candidate3 failed: ${pub3.status} (${pub3.rawText})`);
    }
  });

  after(async () => {
    if (!backendOnline || !candidate1Auth || !candidate3Auth || !staff1Auth) return;

    // 1. Restore candidate1 profile text, SELF_SKILL scores, and PRIVATE visibility
    if (originalCand1Profile) {
      const restoreC1 = await http.put(
        `${BACKEND_BASE_URL}/api/v1/profiles/me`,
        {
          fullName: originalCand1Profile.fullName,
          dob: originalCand1Profile.dob,
          gender: originalCand1Profile.gender,
          phone: originalCand1Profile.phone,
          email: originalCand1Profile.email,
          address: originalCand1Profile.address,
          avatarUrl: originalCand1Profile.avatarUrl,
          headline: originalCand1Profile.headline,
          summary: originalCand1Profile.summary
        },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(restoreC1.status, 200, `Restore candidate1 profile failed: ${restoreC1.status}`);
    }

    if (Array.isArray(originalCand1SelfSkills)) {
      const restoreSelfSkills = await http.put(
        `${BACKEND_BASE_URL}/api/v1/profiles/me/self-skills`,
        originalCand1SelfSkills,
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(restoreSelfSkills.status, 200, `Restore candidate1 self-skills failed: ${restoreSelfSkills.status}`);
    }

    const c1VisRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
      headers: authHeaders(candidate1Auth.token)
    });
    if (c1VisRes.status === 200) {
      const vis = c1VisRes.body?.visibility;
      if (vis === 'REJECTED') {
        const resubmitRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
          { consent: true },
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(resubmitRes.status, 200, `Cleanup candidate1 resubmit failed: ${resubmitRes.status}`);
      }
      if (vis === 'PENDING' || vis === 'PUBLIC' || vis === 'REJECTED') {
        const withdrawRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`,
          {},
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(withdrawRes.status, 200, `Cleanup candidate1 withdraw failed: ${withdrawRes.status}`);
      }
    }

    // 2. Restore candidate3 profile and V50 REJECTED state with original rejection reason
    if (originalCand3Profile) {
      const restoreC3 = await http.put(
        `${BACKEND_BASE_URL}/api/v1/profiles/me`,
        {
          fullName: originalCand3Profile.fullName,
          dob: originalCand3Profile.dob,
          gender: originalCand3Profile.gender,
          phone: originalCand3Profile.phone,
          email: originalCand3Profile.email,
          address: originalCand3Profile.address,
          avatarUrl: originalCand3Profile.avatarUrl,
          headline: originalCand3Profile.headline,
          summary: originalCand3Profile.summary
        },
        { headers: authHeaders(candidate3Auth.token) }
      );
      assert.strictEqual(restoreC3.status, 200, `Restore candidate3 profile failed: ${restoreC3.status}`);
    }

    const c3VisRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
      headers: authHeaders(candidate3Auth.token)
    });
    if (c3VisRes.status === 200) {
      let vis = c3VisRes.body?.visibility;
      if (vis === 'PUBLIC') {
        const wRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/withdraw`,
          {},
          { headers: authHeaders(candidate3Auth.token) }
        );
        assert.strictEqual(wRes.status, 200);
        vis = 'PRIVATE';
      }
      if (vis === 'PRIVATE' || (vis === 'REJECTED' && c3VisRes.body?.lastRejectionReason !== V50_CAND3_REJECTION_REASON)) {
        const pRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
          { consent: true },
          { headers: authHeaders(candidate3Auth.token) }
        );
        assert.strictEqual(pRes.status, 200);
        vis = 'PENDING';
      }
      if (vis === 'PENDING') {
        const rRes = await http.post(
          `${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate3Auth.user.id}/reject`,
          { reason: V50_CAND3_REJECTION_REASON },
          { headers: authHeaders(staff1Auth.token) }
        );
        assert.strictEqual(rRes.status, 200, `Cleanup candidate3 reject failed: ${rRes.status}`);
      }
    }

    const [c1After, c2After, c3After] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: authHeaders(candidate1Auth.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: authHeaders(candidate2Auth.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, { headers: authHeaders(candidate3Auth.token) })
    ]);
    assert.strictEqual(c1After.body?.visibility, 'PRIVATE', 'candidate1 must end in PRIVATE state');
    assert.strictEqual(c2After.body?.visibility, 'PUBLIC', 'candidate2 must stay in PUBLIC state');
    assert.strictEqual(c3After.body?.visibility, 'REJECTED', 'candidate3 must end in REJECTED state');
    assert.strictEqual(c3After.body?.lastRejectionReason, V50_CAND3_REJECTION_REASON);
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS06-01: Staff PENDING queue ordering, filters (q/classCode/courseName), zero PII & validation
  // --------------------------------------------------------------------------
  it('TC-T1-HS06-01: Should list PENDING profiles oldest-first with classCode/courseName/rejectedTimes, support q/classCode/courseName filters without PII, and reject invalid params (400)', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const staffHeaders = authHeaders(staff1Auth.token);
    const [queueDirect, queueProxy] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?status=PENDING&page=1&size=20&sort=submittedAt,asc`, {
        headers: staffHeaders
      }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/profile-reviews?status=PENDING&page=1&size=20&sort=submittedAt,asc`, {
        headers: staffHeaders
      })
    ]);
    assert.strictEqual(queueDirect.status, 200);
    assert.strictEqual(queueProxy.status, 200);
    assert.deepStrictEqual(queueDirect.body, queueProxy.body, 'Queue response must match across :8080 and :3000');

    const items = queueDirect.body?.items || [];
    const idx1 = items.findIndex((row) => row.userId === candidate1Auth.user.id);
    const idx3 = items.findIndex((row) => row.userId === candidate3Auth.user.id);
    assert.ok(idx1 >= 0, 'Queue must include PENDING candidate1');
    assert.ok(idx3 >= 0, 'Queue must include PENDING candidate3');
    assert.ok(idx1 < idx3, 'Queue must order oldest submission (candidate1) before candidate3');
    assert.strictEqual(
      items.some((row) => row.userId === candidate2Auth.user.id),
      false,
      'PUBLIC candidate2 must not appear in PENDING queue'
    );

    const row1 = items[idx1];
    const row3 = items[idx3];
    assert.strictEqual(row1.classCode, 'KS25-CNTT1');
    assert.strictEqual(row1.courseName, 'K25');
    assert.strictEqual(typeof row1.rejectedTimes, 'number');
    assert.ok(row3.rejectedTimes >= 1, `candidate3 must show >= 1 prior rejection from V50, got ${row3.rejectedTimes}`);
    assertNoMaskedContacts(queueDirect, 'candidate1@rikkeijobs.test', '0901234567', 'Staff queue');
    assertNoMaskedContacts(queueDirect, 'candidate3@rikkeijobs.test', '0923456789', 'Staff queue');

    // Server-side filters: q (name only), classCode, courseName, combined, plus wildcard & PII oracle probes
    const [qCand1, qCand3, byClass, byCourse, combined, wildcardPct, emailProbe, phoneProbe, badClass] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?q=${encodeURIComponent('Văn An')}`, { headers: staffHeaders }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/profile-reviews?q=${encodeURIComponent('Minh Châu')}`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?classCode=ks25-cntt1`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?courseName=k25`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?q=An&classCode=KS25-CNTT1&courseName=K25`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?q=${encodeURIComponent('%')}`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?q=${encodeURIComponent('candidate1@rikkeijobs.test')}`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?q=0901234567`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?classCode=KHONG-TON-TAI`, { headers: staffHeaders })
    ]);

    assert.strictEqual(qCand1.status, 200);
    assert.ok(qCand1.body.items.some((r) => r.userId === candidate1Auth.user.id));
    assert.strictEqual(qCand1.body.items.some((r) => r.userId === candidate3Auth.user.id), false);

    assert.strictEqual(qCand3.status, 200);
    assert.ok(qCand3.body.items.some((r) => r.userId === candidate3Auth.user.id));
    assert.strictEqual(qCand3.body.items.some((r) => r.userId === candidate1Auth.user.id), false);

    assert.strictEqual(byClass.status, 200);
    assert.ok(byClass.body.items.some((r) => r.userId === candidate1Auth.user.id));
    assert.strictEqual(byCourse.status, 200);
    assert.ok(byCourse.body.items.some((r) => r.userId === candidate1Auth.user.id));

    assert.strictEqual(combined.status, 200);
    assert.strictEqual(combined.body.totalItems, 1);
    assert.strictEqual(combined.body.items[0].userId, candidate1Auth.user.id);

    for (const emptyRes of [wildcardPct, emailProbe, phoneProbe, badClass]) {
      assert.strictEqual(emptyRes.status, 200);
      assert.strictEqual(emptyRes.body.totalItems, 0, 'Wildcard/PII/missing filter must return 0 items');
    }

    // Invalid status & pagination bounds -> 400 VALIDATION_ERROR
    await Promise.all(
      ['status=PUBLIC', 'page=0', 'size=0', 'size=101', 'sort=userId,desc'].map(async (query) => {
        const badRes = await http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?${query}`, {
          headers: staffHeaders
        });
        assertErrorContract(badRes, 400, 'VALIDATION_ERROR', `Staff queue [${query}]`);
      })
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS06-02: Recruiter-identical preview with UT-03 contact masking & 404/400 boundaries
  // --------------------------------------------------------------------------
  it('TC-T1-HS06-02: Should expose recruiter-identical preview with UT-03 contact masking, verified vs self skills, and 404/400 on invalid userId', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const staffHeaders = authHeaders(staff1Auth.token);
    const [cand1Direct, cand1Proxy, cand2Preview, hr2Cand2Skills, missingRes, invalidIdRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/preview`, { headers: staffHeaders }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/staff/profiles/${candidate1Auth.user.id}/preview`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profiles/${candidate2Auth.user.id}/preview`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${candidate2Auth.user.id}/skills`, { headers: authHeaders(hr2Auth.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profiles/999999/preview`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profiles/not-a-number/preview`, { headers: staffHeaders })
    ]);

    assert.strictEqual(cand1Direct.status, 200);
    assert.strictEqual(cand1Proxy.status, 200);
    assert.deepStrictEqual(cand1Direct.body, cand1Proxy.body, 'Preview payload must match across :8080 and :3000');

    assert.strictEqual(cand1Direct.body.userId, candidate1Auth.user.id);
    assert.strictEqual(cand1Direct.body.visibility, 'PENDING');
    assert.strictEqual(cand1Direct.body.visibleToRecruiters, false);
    assert.strictEqual(cand1Direct.body.classCode, 'KS25-CNTT1');
    assert.strictEqual(cand1Direct.body.courseName, 'K25');
    assert.strictEqual(cand1Direct.body.email, undefined);
    assert.strictEqual(cand1Direct.body.phone, undefined);
    assert.strictEqual(cand1Direct.body.address, undefined);
    assertNoMaskedContacts(cand1Direct, 'candidate1@rikkeijobs.test', '0901234567', 'candidate1 preview');

    assert.ok(Array.isArray(cand1Direct.body.skills) && cand1Direct.body.skills.length >= 2);
    assert.ok(Array.isArray(cand1Direct.body.educations) && cand1Direct.body.educations.length >= 1);
    assert.ok(Array.isArray(cand1Direct.body.certificates) && cand1Direct.body.certificates.length >= 1);
    assert.ok(Array.isArray(cand1Direct.body.edits));

    const javaPreview = cand1Direct.body.skills.find((s) => s.skill?.code === 'JAVA');
    const commPreview = cand1Direct.body.skills.find((s) => s.skill?.code === 'COMMUNICATION');
    assert.ok(javaPreview && javaPreview.verifiedScore !== null && javaPreview.selfScore !== null);
    assert.ok(commPreview && commPreview.verifiedScore === null && commPreview.selfScore !== null);

    // Recruiter-identical check against PUBLIC candidate2 seen by hr2
    assert.strictEqual(cand2Preview.status, 200);
    assert.strictEqual(hr2Cand2Skills.status, 200);
    assert.deepStrictEqual(cand2Preview.body.skills, hr2Cand2Skills.body, 'Staff preview skills must match HR view');
    assertNoMaskedContacts(cand2Preview, 'candidate2@rikkeijobs.test', '0912345678', 'candidate2 preview');

    assertErrorContract(missingRes, 404, 'NOT_FOUND', 'Preview missing userId=999999');
    assertErrorContract(invalidIdRes, 400, 'VALIDATION_ERROR', 'Preview invalid userId');
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS06-03: Self-declared edits (HEADLINE/SUMMARY/SELF_SKILL) & validation boundaries
  // --------------------------------------------------------------------------
  it('TC-T1-HS06-03: Should update HEADLINE/SUMMARY/SELF_SKILL with audit edits while keeping verifiedScore intact and rejecting non-self fields (400)', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const staffHeaders = authHeaders(staff1Auth.token);
    const cand1Id = candidate1Auth.user.id;

    // 1. Validation rejections -> 400 VALIDATION_ERROR
    const invalidBodies = [
      ['missing reason', { field: 'SUMMARY', value: 'Mới' }],
      ['blank reason', { field: 'SUMMARY', value: 'Mới', reason: '   ' }],
      ['reason > 500', { field: 'SUMMARY', value: 'Mới', reason: 'a'.repeat(501) }],
      ['HEADLINE > 200', { field: 'HEADLINE', value: 'h'.repeat(201), reason: 'Kiểm tra độ dài' }],
      ['SUMMARY > 2000', { field: 'SUMMARY', value: 's'.repeat(2001), reason: 'Kiểm tra độ dài' }],
      ['VERIFIED_SCORE field', { field: 'VERIFIED_SCORE', value: '99', reason: 'Cố sửa điểm xác thực' }],
      ['verifiedScore field', { field: 'verifiedScore', value: '99', reason: 'Cố sửa điểm xác thực' }],
      ['EMAIL field', { field: 'EMAIL', value: 'hack@rikkeijobs.test', reason: 'Cố sửa email' }],
      ['CLASS_CODE field', { field: 'CLASS_CODE', value: 'KS99', reason: 'Cố sửa mã lớp' }],
      ['PROGRAM field', { field: 'PROGRAM', value: 'Khác', reason: 'Cố sửa hệ đào tạo' }],
      ['SELF_SKILL < 0', { field: 'SELF_SKILL', skillId: javaSkillId, value: '-0.01', reason: 'Kiểm tra' }],
      ['SELF_SKILL > 100', { field: 'SELF_SKILL', skillId: javaSkillId, value: '100.01', reason: 'Kiểm tra' }],
      ['SELF_SKILL NaN', { field: 'SELF_SKILL', skillId: javaSkillId, value: 'abc', reason: 'Kiểm tra' }],
      ['SELF_SKILL missing skillId', { field: 'SELF_SKILL', value: '75', reason: 'Kiểm tra' }],
      ['SELF_SKILL unknown skillId', { field: 'SELF_SKILL', skillId: 999999, value: '75', reason: 'Kiểm tra' }]
    ];

    await Promise.all(
      invalidBodies.map(async ([label, body]) => {
        const res = await http.put(`${BACKEND_BASE_URL}/api/v1/staff/profiles/${cand1Id}/self-declared`, body, {
          headers: staffHeaders
        });
        assertErrorContract(res, 400, 'VALIDATION_ERROR', `self-declared [${label}]`);
      })
    );

    const missingUserEdit = await http.put(
      `${BACKEND_BASE_URL}/api/v1/staff/profiles/999999/self-declared`,
      { field: 'HEADLINE', value: 'Backend Dev', reason: 'Kiểm tra 404' },
      { headers: staffHeaders }
    );
    assertErrorContract(missingUserEdit, 404, 'NOT_FOUND', 'self-declared missing userId=999999');

    // 2. Valid HEADLINE edit via :8080
    const newHeadline = 'Kỹ sư Java Backend (Đã chuẩn hoá)';
    const headlineReason = 'Chuẩn hoá tiêu đề nghề nghiệp theo mẫu';
    const headlineRes = await http.put(
      `${BACKEND_BASE_URL}/api/v1/staff/profiles/${cand1Id}/self-declared`,
      { field: 'HEADLINE', value: newHeadline, reason: headlineReason },
      { headers: staffHeaders }
    );
    assert.strictEqual(headlineRes.status, 200, `HEADLINE edit failed: ${headlineRes.status} (${headlineRes.rawText})`);
    assert.strictEqual(headlineRes.body.headline, newHeadline);
    assert.strictEqual(headlineRes.body.edits[0].field, 'HEADLINE');
    assert.strictEqual(headlineRes.body.edits[0].oldValue, originalCand1Profile.headline);
    assert.strictEqual(headlineRes.body.edits[0].newValue, newHeadline);
    assert.strictEqual(headlineRes.body.edits[0].reason, headlineReason);
    assert.strictEqual(headlineRes.body.edits[0].staffId, staff1Auth.user.id);

    // 3. Valid SUMMARY edit via :3000
    const newSummary = 'Sinh viên kỹ sư phần mềm Java & Spring Boot, hoàn thành dự án thực tập.';
    const summaryReason = 'Làm rõ kinh nghiệm thực tập backend';
    const summaryRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/staff/profiles/${cand1Id}/self-declared`,
      { field: 'SUMMARY', value: newSummary, reason: summaryReason },
      { headers: staffHeaders }
    );
    assert.strictEqual(summaryRes.status, 200, `SUMMARY edit failed: ${summaryRes.status} (${summaryRes.rawText})`);
    assert.strictEqual(summaryRes.body.summary, newSummary);
    assert.strictEqual(summaryRes.body.edits[0].field, 'SUMMARY');
    assert.strictEqual(summaryRes.body.edits[0].oldValue, originalCand1Profile.summary);
    assert.strictEqual(summaryRes.body.edits[0].newValue, newSummary);
    assert.strictEqual(summaryRes.body.edits[0].reason, summaryReason);
    assert.strictEqual(summaryRes.body.edits[0].staffId, staff1Auth.user.id);

    // 4. Valid SELF_SKILL edit -> updates selfScore while preserving verifiedScore & verified evidences
    const skillReason = 'Điều chỉnh điểm tự khai theo buổi trao đổi';
    const skillEditRes = await http.put(
      `${FRONTEND_BASE_URL}/api/v1/staff/profiles/${cand1Id}/self-declared`,
      { field: 'SELF_SKILL', skillId: javaSkillId, value: '85.5', reason: skillReason },
      { headers: staffHeaders }
    );
    assert.strictEqual(skillEditRes.status, 200, `SELF_SKILL edit failed: ${skillEditRes.status} (${skillEditRes.rawText})`);
    assert.strictEqual(skillEditRes.body.edits[0].field, 'SELF_SKILL');
    assert.strictEqual(skillEditRes.body.edits[0].newValue, '85.50');
    assert.strictEqual(skillEditRes.body.edits[0].reason, skillReason);
    assert.strictEqual(skillEditRes.body.edits[0].staffId, staff1Auth.user.id);

    const javaAfter = (skillEditRes.body.skills || []).find((s) => s.skill?.code === 'JAVA');
    assert.ok(javaAfter, 'JAVA skill must remain in preview');
    assert.strictEqual(Number(javaAfter.selfScore), 85.5);
    assert.strictEqual(javaAfter.verifiedScore, javaVerifiedScoreBefore, 'verifiedScore must remain untouched');
    assert.deepStrictEqual(
      (javaAfter.evidences || []).filter((ev) => ev.verified === true),
      javaVerifiedEvidencesBefore,
      'Verified evidences must remain untouched'
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS06-04: Reject (400/200) and Approve (200) -> queue removal & immediate HR visibility
  // --------------------------------------------------------------------------
  it('TC-T1-HS06-04: Should reject blank reason (400), move rejected candidate3 out of queue, and make approved candidate1 immediately visible to HR via /skills', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const staffHeaders = authHeaders(staff1Auth.token);
    const cand1Id = candidate1Auth.user.id;
    const cand3Id = candidate3Auth.user.id;

    const blankRejectRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/staff/profiles/${cand3Id}/reject`,
      { reason: '   ' },
      { headers: staffHeaders }
    );
    assertErrorContract(blankRejectRes, 400, 'VALIDATION_ERROR', 'Reject blank reason');

    const rejectRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/profiles/${cand3Id}/reject`,
      { reason: V50_CAND3_REJECTION_REASON },
      { headers: staffHeaders }
    );
    assert.strictEqual(rejectRes.status, 200, `Reject candidate3 failed: ${rejectRes.status}`);
    assert.strictEqual(rejectRes.body.visibility, 'REJECTED');
    assert.strictEqual(rejectRes.body.visibleToRecruiters, false);

    const approveRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/staff/profiles/${cand1Id}/approve`,
      {},
      { headers: staffHeaders }
    );
    assert.strictEqual(approveRes.status, 200, `Approve candidate1 failed: ${approveRes.status}`);
    assert.strictEqual(approveRes.body.visibility, 'PUBLIC');
    assert.strictEqual(approveRes.body.visibleToRecruiters, true);

    const [queueAfterRes, hrSkillsRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/staff/profile-reviews?status=PENDING`, { headers: staffHeaders }),
      http.get(`${BACKEND_BASE_URL}/api/v1/profiles/${cand1Id}/skills`, { headers: authHeaders(hr2Auth.token) })
    ]);

    assert.strictEqual(queueAfterRes.status, 200);
    assert.strictEqual(
      (queueAfterRes.body.items || []).some((row) => row.userId === cand1Id || row.userId === cand3Id),
      false,
      'Approved candidate1 and rejected candidate3 must leave PENDING queue immediately'
    );

    assert.strictEqual(hrSkillsRes.status, 200, `HR must see approved candidate1 skills immediately, got ${hrSkillsRes.status}`);
    const hrJava = (hrSkillsRes.body || []).find((s) => s.skill?.code === 'JAVA');
    assert.ok(hrJava, 'HR skills view must include JAVA');
    assert.strictEqual(Number(hrJava.selfScore), 85.5, 'HR must see staff-adjusted selfScore');
    assert.strictEqual(hrJava.verifiedScore, javaVerifiedScoreBefore, 'HR must see unchanged verifiedScore');
    assertNoMaskedContacts(hrSkillsRes, 'candidate1@rikkeijobs.test', '0901234567', 'HR skills after approve');
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS06-05: 5-role RBAC matrix & hr1 MUST_CHANGE_PASSWORD across :8080 and :3000
  // --------------------------------------------------------------------------
  it('TC-T1-HS06-05: Should enforce 401 UNAUTHORIZED, 403 MUST_CHANGE_PASSWORD (hr1), and 403 FORBIDDEN for non-STAFF roles on HS-06 endpoints', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const cand1Id = candidate1Auth.user.id;
    const editPayload = { field: 'HEADLINE', value: 'RBAC probe', reason: 'Kiểm tra phân quyền' };

    const callAll = (baseUrl, headers = {}) =>
      Promise.all([
        http.get(`${baseUrl}/api/v1/staff/profile-reviews?status=PENDING`, { headers }),
        http.get(`${baseUrl}/api/v1/staff/profiles/${cand1Id}/preview`, { headers }),
        http.put(`${baseUrl}/api/v1/staff/profiles/${cand1Id}/self-declared`, editPayload, { headers })
      ]);

    // Anonymous -> 401 across :8080 and :3000
    for (const [originLabel, baseUrl] of [
      [':8080', BACKEND_BASE_URL],
      [':3000', FRONTEND_BASE_URL]
    ]) {
      const anonResults = await callAll(baseUrl);
      for (const res of anonResults) {
        assertErrorContract(res, 401, 'UNAUTHORIZED', `${originLabel} anonymous HS-06`);
      }

      const hr1Results = await callAll(baseUrl, authHeaders(hr1Auth.token));
      for (const res of hr1Results) {
        assertErrorContract(res, 403, 'MUST_CHANGE_PASSWORD', `${originLabel} hr1 HS-06`);
      }
    }

    // Non-STAFF active roles -> 403 FORBIDDEN across :8080 and :3000
    await Promise.all(
      [
        ['CANDIDATE', candidate2Auth],
        ['HR', hr2Auth],
        ['MENTOR', mentor1Auth],
        ['ADMIN', admin1Auth]
      ].flatMap(([roleName, actor]) =>
        [
          [':8080', BACKEND_BASE_URL],
          [':3000', FRONTEND_BASE_URL]
        ].map(async ([originLabel, baseUrl]) => {
          const results = await callAll(baseUrl, authHeaders(actor.token));
          for (const res of results) {
            assertErrorContract(res, 403, 'FORBIDDEN', `${originLabel} ${roleName} HS-06`);
          }
        })
      )
    );
  });
});
