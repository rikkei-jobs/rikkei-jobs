// Tier 1: Feature Coverage — HS-04 Candidate CV Builder, PDF Export & Public QR Profile
// Uses loginUser (POST /api/v1/auth/login) instead of mock SSO to preserve the shared /auth/sso IP budget.
// Restores all mutated candidate1/candidate2 seed states in after() so Tier 2/3/4 suites remain deterministic.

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
  assertNoSniffHeader,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

const CAND1_BACKEND_TOKEN = 'hs04-dev-cand1-backend-token-01';
const CAND1_FRONTEND_TOKEN = 'hs04-dev-cand1-frontend-token-02';
const CAND2_PUBLIC_TOKEN = 'hs04-dev-cand2-react-token-03';
const SEEDED_CAND1_TOKENS = new Set([CAND1_BACKEND_TOKEN, CAND1_FRONTEND_TOKEN]);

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

function assertValidPdfResponse(res, label) {
  assert.strictEqual(res.status, 200, `${label}: expected 200, got ${res.status}`);
  const contentType = (res.headers.get('content-type') || '').toLowerCase();
  assert.ok(
    contentType.includes('application/pdf'),
    `${label}: expected application/pdf, got "${contentType}"`
  );
  const contentDisposition = res.headers.get('content-disposition') || '';
  assert.ok(
    contentDisposition.includes('attachment'),
    `${label}: Content-Disposition must be attachment, got "${contentDisposition}"`
  );
  const cacheControl = (res.headers.get('cache-control') || '').toLowerCase();
  assert.ok(
    cacheControl.includes('no-store'),
    `${label}: Cache-Control must include no-store, got "${cacheControl}"`
  );
  assertNoSniffHeader(res.headers);
  assert.ok(
    Buffer.isBuffer(res.rawBuffer) && res.rawBuffer.byteLength > 4096,
    `${label}: PDF payload must not be empty or stub`
  );
  assert.strictEqual(
    res.rawBuffer.subarray(0, 5).toString('ascii'),
    '%PDF-',
    `${label}: PDF magic header mismatch`
  );
}

async function restoreCandidate2Public(cand2Token, staffToken, cand2UserId) {
  const visRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me/visibility`, {
    headers: authHeaders(cand2Token)
  });
  if (visRes.status !== 200) return;
  const vis = visRes.body?.visibility;
  if (vis === 'PUBLIC') return;

  if (vis === 'PRIVATE' || vis === 'REJECTED') {
    const pubRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/profiles/me/publish`,
      { consent: true },
      { headers: authHeaders(cand2Token) }
    );
    assert.strictEqual(pubRes.status, 200, `Restore candidate2 publish failed: ${pubRes.status}`);
  }
  const appRes = await http.post(
    `${BACKEND_BASE_URL}/api/v1/staff/profiles/${cand2UserId}/approve`,
    {},
    { headers: authHeaders(staffToken) }
  );
  assert.strictEqual(appRes.status, 200, `Restore candidate2 approve failed: ${appRes.status}`);
}

describe('Tier 1: HS-04 Candidate CV Builder, PDF Export & Public QR Profile', () => {
  let backendOnline = false;
  let frontendOnline = false;

  let candidate1Auth = null;
  let candidate2Auth = null;
  let hr1Auth = null;
  let hr2Auth = null;
  let mentor1Auth = null;
  let staff1Auth = null;
  let admin1Auth = null;

  let originalCand1Profile = null;
  const createdCand1CvIds = new Set();

  before(async () => {
    [backendOnline, frontendOnline] = await Promise.all([
      isReachable(`${BACKEND_BASE_URL}/api/v1/health`),
      isReachable(FRONTEND_BASE_URL)
    ]);

    if (backendOnline) {
      [
        candidate1Auth,
        candidate2Auth,
        hr1Auth,
        hr2Auth,
        mentor1Auth,
        staff1Auth,
        admin1Auth
      ] = await Promise.all([
        loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test', DEV_SEED_PASSWORD),
        loginUser(BACKEND_BASE_URL, 'candidate2@rikkeijobs.test', DEV_SEED_PASSWORD),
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

    // Delete any non-seeded CVs created for candidate1
    const listRes = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, {
      headers: authHeaders(candidate1Auth.token)
    });
    if (listRes.status === 200 && Array.isArray(listRes.body)) {
      const toDelete = listRes.body.filter(
        (cv) => createdCand1CvIds.has(cv.id) || !SEEDED_CAND1_TOKENS.has(cv.publicToken)
      );
      await Promise.all(
        toDelete.map((cv) =>
          http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/${cv.id}`, {
            headers: authHeaders(candidate1Auth.token)
          })
        )
      );
    }

    if (originalCand1Profile) {
      const restoreRes = await http.put(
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
      assert.strictEqual(restoreRes.status, 200, `Restore candidate1 profile failed: ${restoreRes.status}`);
    }

    if (candidate2Auth && staff1Auth) {
      await restoreCandidate2Public(
        candidate2Auth.token,
        staff1Auth.token,
        candidate2Auth.user.id
      );
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS04-01: RBAC matrix (401 unauth, 403 non-CANDIDATE, hr1 MUST_CHANGE_PASSWORD)
  // --------------------------------------------------------------------------
  it('TC-T1-HS04-01: Should enforce 401 UNAUTHORIZED and 403 FORBIDDEN / MUST_CHANGE_PASSWORD across /api/v1/cvs endpoints', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const unauthResponses = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/cvs`),
      http.post(`${BACKEND_BASE_URL}/api/v1/cvs`, { name: 'Unauth CV' }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/1`),
      http.put(`${BACKEND_BASE_URL}/api/v1/cvs/1`, { name: 'Unauth Rename' }),
      http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/1`),
      http.put(`${BACKEND_BASE_URL}/api/v1/cvs/1/sections`, { sections: [] }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/1/preview`),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/1/catalog`),
      http.getBuffer(`${BACKEND_BASE_URL}/api/v1/cvs/1/pdf`)
    ]);
    for (const res of unauthResponses) {
      assertErrorContract(res, 401, 'UNAUTHORIZED', 'Anonymous /api/v1/cvs');
    }

    const hr1Res = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, {
      headers: authHeaders(hr1Auth.token)
    });
    assertErrorContract(hr1Res, 403, 'MUST_CHANGE_PASSWORD', 'hr1 GET /api/v1/cvs');

    await Promise.all(
      [
        ['HR(hr2)', hr2Auth],
        ['STAFF', staff1Auth],
        ['MENTOR', mentor1Auth],
        ['ADMIN', admin1Auth]
      ].map(async ([roleName, auth]) => {
        const headers = authHeaders(auth.token);
        const [listRes, createRes, detailRes, pdfRes] = await Promise.all([
          http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers }),
          http.post(`${BACKEND_BASE_URL}/api/v1/cvs`, { name: `${roleName} CV` }, { headers }),
          http.get(`${BACKEND_BASE_URL}/api/v1/cvs/1`, { headers }),
          http.get(`${BACKEND_BASE_URL}/api/v1/cvs/1/pdf`, { headers })
        ]);
        assertErrorContract(listRes, 403, 'FORBIDDEN', `${roleName} GET /api/v1/cvs`);
        assertErrorContract(createRes, 403, 'FORBIDDEN', `${roleName} POST /api/v1/cvs`);
        assertErrorContract(detailRes, 403, 'FORBIDDEN', `${roleName} GET /api/v1/cvs/1`);
        assertErrorContract(pdfRes, 403, 'FORBIDDEN', `${roleName} GET /api/v1/cvs/1/pdf`);
      })
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS04-02: Seeded CVs, verified + self-declared skills in preview/catalog & :3000 parity
  // --------------------------------------------------------------------------
  it('TC-T1-HS04-02: Should return V52 seeded CVs with publicToken and both verified & self-declared skills across :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const [c1Direct, c1Proxy, c2List] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(candidate1Auth.token) }),
      http.get(`${FRONTEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(candidate1Auth.token) }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, { headers: authHeaders(candidate2Auth.token) })
    ]);

    assert.strictEqual(c1Direct.status, 200);
    assert.strictEqual(c1Proxy.status, 200);
    assert.deepStrictEqual(c1Direct.body, c1Proxy.body, 'GET /api/v1/cvs must match across :8080 and :3000');
    assert.strictEqual(c1Direct.body.length, 2, 'candidate1 must start with 2 V52 seeded CVs');
    assert.deepStrictEqual(
      c1Direct.body.map((cv) => cv.publicToken).sort(),
      [CAND1_BACKEND_TOKEN, CAND1_FRONTEND_TOKEN].sort()
    );

    assert.strictEqual(c2List.status, 200);
    assert.strictEqual(c2List.body.length, 1, 'candidate2 must start with 1 V52 seeded CV');
    const cand2Cv = c2List.body[0];
    assert.strictEqual(cand2Cv.publicToken, CAND2_PUBLIC_TOKEN);
    assert.strictEqual(cand2Cv.publicPath, `/p/${CAND2_PUBLIC_TOKEN}`);

    const [cand2Detail, cand2Preview, cand2Catalog, cand1SeedPreview] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand2Cv.id}`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand2Cv.id}/preview`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand2Cv.id}/catalog`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${c1Direct.body[0].id}/preview`, {
        headers: authHeaders(candidate1Auth.token)
      })
    ]);

    assert.strictEqual(cand2Detail.status, 200);
    assert.strictEqual(cand2Detail.body.publicToken, CAND2_PUBLIC_TOKEN);
    assert.strictEqual(cand2Preview.status, 200);
    assert.strictEqual(cand2Catalog.status, 200);
    assert.strictEqual(cand1SeedPreview.status, 200);
    const cand1InternshipSection = (cand1SeedPreview.body.sections || []).find(
      (s) => s.type === 'INTERNSHIP'
    );
    assert.ok(
      cand1InternshipSection && cand1InternshipSection.items.length >= 1,
      'candidate1 seeded CV must include IOC internship section'
    );

    const skillsSection = (cand2Preview.body.sections || []).find((s) => s.type === 'SKILLS');
    assert.ok(skillsSection && skillsSection.items.length >= 2, 'candidate2 CV preview must include skills');
    const verifiedItems = skillsSection.items.filter((item) => item.verified === true);
    const selfDeclaredItems = skillsSection.items.filter((item) => item.verified === false);
    assert.ok(verifiedItems.length >= 1, 'candidate2 CV must expose at least one verified skill');
    assert.ok(selfDeclaredItems.length >= 1, 'candidate2 CV must expose at least one self-declared skill');
    assert.ok(
      verifiedItems.some((item) => item.details.some((d) => d.includes('Đã xác thực'))),
      'Verified skills must carry Vietnamese verified label'
    );
    assert.ok(
      selfDeclaredItems.some((item) => item.details.some((d) => d.includes('Tự khai'))),
      'Self-declared skills must carry explicit "Tự khai" label'
    );
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS04-03: Create, Rename, Sections reorder/toggle/exclude, Live profile & PDF export
  // --------------------------------------------------------------------------
  it('TC-T1-HS04-03: Should create, rename, reorder/toggle/empty sections, reflect live profile edits, and export valid PDF on :8080 and :3000', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // Capture original candidate1 profile for live reflection test & cleanup
    const meRes = await http.get(`${BACKEND_BASE_URL}/api/v1/profiles/me`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(meRes.status, 200);
    originalCand1Profile = meRes.body;

    // Invalid create validation check
    const blankCreateRes = await http.post(
      `${BACKEND_BASE_URL}/api/v1/cvs`,
      { name: '   ' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assertErrorContract(blankCreateRes, 400, 'VALIDATION_ERROR', 'POST /api/v1/cvs blank name');

    // Create new CV -> 201
    const createRes = await http.post(
      `${FRONTEND_BASE_URL}/api/v1/cvs`,
      { name: 'E2E Java Backend CV', targetPosition: 'Java Backend Fresher' },
      { headers: authHeaders(candidate1Auth.token) }
    );
    assert.strictEqual(createRes.status, 201, `Create CV failed: ${createRes.status} (${createRes.rawText})`);
    const createdCv = createRes.body;
    createdCand1CvIds.add(createdCv.id);

    assert.strictEqual(createdCv.name, 'E2E Java Backend CV');
    assert.strictEqual(createdCv.targetPosition, 'Java Backend Fresher');
    assert.strictEqual(createdCv.template, 'RIKKEI');
    assert.match(createdCv.publicToken, /^[A-Za-z0-9_-]{20,64}$/);
    assert.strictEqual(createdCv.publicPath, `/p/${createdCv.publicToken}`);
    assert.strictEqual(createdCv.sections.length, 6);

    try {
      // Rename CV -> 200
      const updateRes = await http.put(
        `${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}`,
        { name: 'E2E Fullstack CV', targetPosition: 'Fullstack Developer' },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(updateRes.status, 200, `Update CV failed: ${updateRes.status}`);
      assert.strictEqual(updateRes.body.name, 'E2E Fullstack CV');
      assert.strictEqual(updateRes.body.targetPosition, 'Fullstack Developer');

      // Inspect catalog to pick a specific skill ID
      const catalogRes = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}/catalog`, {
        headers: authHeaders(candidate1Auth.token)
      });
      assert.strictEqual(catalogRes.status, 200);
      const catalogSkills = (catalogRes.body.sections || []).find((s) => s.type === 'SKILLS')?.items || [];
      assert.ok(catalogSkills.length >= 2, 'candidate1 catalog must expose at least 2 skills');
      const pickedSkillId = catalogSkills[0].id;

      // Invalid section itemId <= 0 -> 400
      const badSectionRes = await http.put(
        `${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}/sections`,
        { sections: [{ section: 'SKILLS', itemIds: [0], sortOrder: 0, included: true }] },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assertErrorContract(badSectionRes, 400, 'VALIDATION_ERROR', 'PUT /sections invalid itemId');

      // Reorder SKILLS before SUMMARY, keep 1 skill item, and deselect all items in CERTIFICATES (included: false)
      const sectionsPayload = {
        sections: [
          { section: 'SKILLS', itemIds: [pickedSkillId], sortOrder: 0, included: true },
          { section: 'SUMMARY', itemIds: [], sortOrder: 1, included: true },
          { section: 'EDUCATION', itemIds: [], sortOrder: 2, included: true },
          { section: 'PROJECTS', itemIds: [], sortOrder: 3, included: true },
          { section: 'CERTIFICATES', itemIds: [], sortOrder: 4, included: false },
          { section: 'INTERNSHIP', itemIds: [], sortOrder: 5, included: false }
        ]
      };
      const putSectionsRes = await http.put(
        `${FRONTEND_BASE_URL}/api/v1/cvs/${createdCv.id}/sections`,
        sectionsPayload,
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(putSectionsRes.status, 200, `PUT /sections failed: ${putSectionsRes.status}`);
      assert.strictEqual(putSectionsRes.body.sections[0].section, 'SKILLS');
      assert.deepStrictEqual(putSectionsRes.body.sections[0].itemIds, [pickedSkillId]);
      assert.strictEqual(putSectionsRes.body.sections[4].included, false);

      // Preview reflects reordered sections, single selected skill, and excluded sections
      const previewRes = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}/preview`, {
        headers: authHeaders(candidate1Auth.token)
      });
      assert.strictEqual(previewRes.status, 200);
      assert.strictEqual(previewRes.body.sections[0].type, 'SKILLS');
      assert.strictEqual(previewRes.body.sections[0].items.length, 1);
      assert.strictEqual(previewRes.body.sections[0].items[0].id, pickedSkillId);
      assert.strictEqual(
        previewRes.body.sections.some((s) => s.type === 'CERTIFICATES' || s.type === 'INTERNSHIP'),
        false,
        'Excluded sections must not appear in CV preview'
      );

      // Live profile reflection (DEFECT #1 regression): omit deprecated publicProfile field -> 200,
      // preview immediately shows new summary, and subsequent PDF export succeeds
      const updatedSummary = 'E2E live reflection summary for HS-04 verification.';
      const profileUpdateRes = await http.put(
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
          summary: updatedSummary
        },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(profileUpdateRes.status, 200, `PUT /profiles/me without publicProfile failed: ${profileUpdateRes.status} (${profileUpdateRes.rawText})`);
      assert.strictEqual(profileUpdateRes.body?.summary, updatedSummary);

      const livePreviewRes = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}/preview`, {
        headers: authHeaders(candidate1Auth.token)
      });
      assert.strictEqual(livePreviewRes.status, 200);
      assert.strictEqual(livePreviewRes.body.summary, updatedSummary);

      // PDF export across :8080 and :3000
      const [pdfDirect, pdfProxy] = await Promise.all([
        http.getBuffer(`${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}/pdf`, {
          headers: authHeaders(candidate1Auth.token),
          timeoutMs: 8000
        }),
        http.getBuffer(`${FRONTEND_BASE_URL}/api/v1/cvs/${createdCv.id}/pdf`, {
          headers: authHeaders(candidate1Auth.token),
          timeoutMs: 8000
        })
      ]);
      assertValidPdfResponse(pdfDirect, ':8080 GET /api/v1/cvs/{id}/pdf');
      assertValidPdfResponse(pdfProxy, ':3000 GET /api/v1/cvs/{id}/pdf');
    } finally {
      await http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/${createdCv.id}`, {
        headers: authHeaders(candidate1Auth.token)
      });
      createdCand1CvIds.delete(createdCv.id);
    }
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS04-04: Public QR profile Two-Key gate, zero PII, immediate withdraw -> PRIVATE, 404 tokens
  // --------------------------------------------------------------------------
  it('TC-T1-HS04-04: Should enforce Two-Key Door on GET /api/v1/public/profiles/{publicToken}, hide immediately on withdraw, and return 404 on bad tokens', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    // 1. PUBLIC candidate2 vs PRIVATE candidate1 vs invalid/overlong tokens
    const [pubDirect, pubProxy, privRes, missingRes, overlongRes] = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/public/profiles/${CAND2_PUBLIC_TOKEN}`),
      http.get(`${FRONTEND_BASE_URL}/api/v1/public/profiles/${CAND2_PUBLIC_TOKEN}`),
      http.get(`${BACKEND_BASE_URL}/api/v1/public/profiles/${CAND1_BACKEND_TOKEN}`),
      http.get(`${BACKEND_BASE_URL}/api/v1/public/profiles/non-existent-hs04-token-000`),
      http.get(`${BACKEND_BASE_URL}/api/v1/public/profiles/${'a'.repeat(65)}`)
    ]);

    assert.strictEqual(pubDirect.status, 200);
    assert.strictEqual(pubProxy.status, 200);
    assert.deepStrictEqual(pubDirect.body, pubProxy.body, 'Public profile must match across :8080 and :3000');
    assert.strictEqual(pubDirect.body.publicVisible, true);
    assert.strictEqual(pubDirect.body.fullName, 'Trần Thị Bình');
    assert.ok(Array.isArray(pubDirect.body.verifiedSkills) && pubDirect.body.verifiedSkills.length > 0);
    assert.ok(
      !pubDirect.body.verifiedSkills.some((s) => s.code === 'COMMUNICATION'),
      'Public profile must exclude self-declared-only skills (COMMUNICATION)'
    );
    assert.ok(Array.isArray(pubDirect.body.internships), 'Public profile must include internships array');
    assert.ok(!pubDirect.rawText.includes('candidate2@rikkeijobs.test'), 'Public profile must not leak email');
    assert.ok(!pubDirect.rawText.includes('0912345678'), 'Public profile must not leak phone');
    assert.ok(!pubDirect.rawText.includes('"email"'), 'Public profile JSON must not expose email key');
    assert.ok(!pubDirect.rawText.includes('"phone"'), 'Public profile JSON must not expose phone key');

    assert.strictEqual(privRes.status, 200);
    assert.strictEqual(privRes.body.publicVisible, false);
    assert.strictEqual(privRes.body.fullName, null);
    assert.strictEqual(privRes.body.headline, null);
    assert.strictEqual(privRes.body.summary, null);
    assert.deepStrictEqual(privRes.body.verifiedSkills, []);
    assert.deepStrictEqual(privRes.body.internships, []);

    assertErrorContract(missingRes, 404, 'NOT_FOUND', 'Unknown publicToken');
    assertErrorContract(overlongRes, 404, 'NOT_FOUND', 'Overlong publicToken (>64)');

    // 2. Withdraw candidate2 -> immediate publicVisible: false with zero leaked fields, then restore PUBLIC
    try {
      const withdrawRes = await http.post(
        `${FRONTEND_BASE_URL}/api/v1/profiles/me/withdraw`,
        {},
        { headers: authHeaders(candidate2Auth.token) }
      );
      assert.strictEqual(withdrawRes.status, 200, `candidate2 withdraw failed: ${withdrawRes.status}`);
      assert.strictEqual(withdrawRes.body.visibility, 'PRIVATE');

      const afterWithdraw = await http.get(
        `${FRONTEND_BASE_URL}/api/v1/public/profiles/${CAND2_PUBLIC_TOKEN}`
      );
      assert.strictEqual(afterWithdraw.status, 200);
      assert.strictEqual(afterWithdraw.body.publicVisible, false);
      assert.strictEqual(afterWithdraw.body.fullName, null);
      assert.strictEqual(afterWithdraw.body.headline, null);
      assert.strictEqual(afterWithdraw.body.summary, null);
      assert.deepStrictEqual(afterWithdraw.body.verifiedSkills, []);
      assert.deepStrictEqual(afterWithdraw.body.internships, []);
    } finally {
      await restoreCandidate2Public(
        candidate2Auth.token,
        staff1Auth.token,
        candidate2Auth.user.id
      );
    }

    const restoredRes = await http.get(`${BACKEND_BASE_URL}/api/v1/public/profiles/${CAND2_PUBLIC_TOKEN}`);
    assert.strictEqual(restoredRes.status, 200);
    assert.strictEqual(restoredRes.body.publicVisible, true, 'candidate2 public profile must be restored after test');
  });

  // --------------------------------------------------------------------------
  // TC-T1-HS04-05: Cross-candidate IDOR (404), 5-CV cap (409 CV_LIMIT_REACHED), and DELETE (204)
  // --------------------------------------------------------------------------
  it('TC-T1-HS04-05: Should block cross-candidate IDOR with 404, enforce 5-CV limit with 409 CV_LIMIT_REACHED, and delete cleanly with 204', async () => {
    assert.ok(backendOnline && frontendOnline, 'Backend and frontend proxy must be reachable');

    const cand1ListRes = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, {
      headers: authHeaders(candidate1Auth.token)
    });
    assert.strictEqual(cand1ListRes.status, 200);
    const cand1CvId = cand1ListRes.body[0].id;

    // Cross-candidate IDOR across all /api/v1/cvs/{id}* operations -> 404 NOT_FOUND
    const idorProbes = await Promise.all([
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.put(
        `${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}`,
        { name: 'IDOR Hijack' },
        { headers: authHeaders(candidate2Auth.token) }
      ),
      http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.put(
        `${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}/sections`,
        { sections: [{ section: 'SUMMARY', itemIds: [], sortOrder: 0, included: true }] },
        { headers: authHeaders(candidate2Auth.token) }
      ),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}/preview`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}/catalog`, {
        headers: authHeaders(candidate2Auth.token)
      }),
      http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${cand1CvId}/pdf`, {
        headers: authHeaders(candidate2Auth.token)
      })
    ]);
    for (const res of idorProbes) {
      assertErrorContract(res, 404, 'NOT_FOUND', 'Cross-candidate CV IDOR');
    }

    // Create up to 5 CVs for candidate1 (starts with 2 seeded), then 6th must fail with 409 CV_LIMIT_REACHED
    const tempIds = [];
    try {
      for (let i = 0; i < 3; i++) {
        const res = await http.post(
          `${BACKEND_BASE_URL}/api/v1/cvs`,
          { name: `E2E Cap CV ${i + 1}` },
          { headers: authHeaders(candidate1Auth.token) }
        );
        assert.strictEqual(res.status, 201, `Creating CV #${i + 3} failed: ${res.status}`);
        tempIds.push(res.body.id);
        createdCand1CvIds.add(res.body.id);
      }

      const sixthRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/cvs`,
        { name: 'E2E Sixth CV Over Limit' },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assertErrorContract(sixthRes, 409, 'CV_LIMIT_REACHED', '6th CV exceeds 5-CV limit');

      // Delete one CV -> 204, verify GET returns 404, then re-creating succeeds
      const removedId = tempIds.pop();
      const delRes = await http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/${removedId}`, {
        headers: authHeaders(candidate1Auth.token)
      });
      assert.strictEqual(delRes.status, 204, `Expected 204 on DELETE, got ${delRes.status}`);
      createdCand1CvIds.delete(removedId);

      const afterDelGet = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs/${removedId}`, {
        headers: authHeaders(candidate1Auth.token)
      });
      assertErrorContract(afterDelGet, 404, 'NOT_FOUND', 'GET deleted CV');

      const recreateRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/cvs`,
        { name: 'E2E Recreated After Delete' },
        { headers: authHeaders(candidate1Auth.token) }
      );
      assert.strictEqual(recreateRes.status, 201, `Recreate after delete failed: ${recreateRes.status}`);
      tempIds.push(recreateRes.body.id);
      createdCand1CvIds.add(recreateRes.body.id);
    } finally {
      await Promise.all(
        tempIds.map(async (id) => {
          await http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/${id}`, {
            headers: authHeaders(candidate1Auth.token)
          });
          createdCand1CvIds.delete(id);
        })
      );
    }
  });
});
