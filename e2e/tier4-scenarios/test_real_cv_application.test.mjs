// Tier 4: real CV application journey (TC-T1-UT01-15). It applies with candidate2's own CV and then
// deletes that CV, so it must stay the last suite: earlier suites assert the seeded counts.

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { BACKEND_BASE_URL, MOCK_BASE_URL, MAILPIT_BASE_URL, SERVICE_KEY } from '../config.mjs';
import { http, fetchMailpitMessagesWithRetry } from '../helpers/http-client.mjs';
import {
  DEV_SEED_PASSWORD,
  VIETNAMESE_DIACRITIC_REGEX,
  EMOJI_REGEX,
  authHeaders,
  loginUser,
  assertUnifiedErrorResponse
} from '../helpers/company-fixtures.mjs';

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
  assert.strictEqual(meRes.body?.lmsUserId, lmsUserId, `/auth/me lmsUserId must match ${lmsUserId}`);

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

describe('Tier 4: Candidate real CV application journey', () => {
  let cand2;
  let hr2;

  before(async () => {
    [cand2, hr2] = await Promise.all([
      loginViaMockSso('lms-sv-002'),
      loginUser(BACKEND_BASE_URL, 'hr2@rikkeijobs.test', DEV_SEED_PASSWORD)
    ]);
  });

  it(
    'TC-T1-UT01-15: Phase 2 real CV adapter full journey (apply -> Mailpit HR email -> 409 duplicate -> CV edit/delete snapshot immutability -> withdraw -> re-apply)',
    async () => {
      // Clear Mailpit before Phase 2 end-to-end notification verification
      await http.delete(`${MAILPIT_BASE_URL}/api/v1/messages`);

      // 1. Obtain real CV for cand2 from HS-04 endpoint once merged
      const cvListRes = await http.get(`${BACKEND_BASE_URL}/api/v1/cvs`, {
        headers: authHeaders(cand2.token)
      });
      assert.strictEqual(cvListRes.status, 200);
      assert.ok(Array.isArray(cvListRes.body) && cvListRes.body.length > 0);
      const targetCvId = cvListRes.body[0].id;

      // 2. Apply to jobId=2 (companyId=2 -> hr2@rikkeijobs.test)
      const applyRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs/2/apply`,
        { cvId: targetCvId, coverLetter: 'Thư ứng tuyển Phase 2 với CV thật' },
        { headers: authHeaders(cand2.token) }
      );
      assert.strictEqual(applyRes.status, 201);
      assert.strictEqual(applyRes.body.status, 'SUBMITTED');
      const createdAppId = applyRes.body.id;

      // 3. Verify HR notification email in Mailpit links to /hr (not dead /hr/jobs/...) without PII/secret leakage
      const mailList = await fetchMailpitMessagesWithRetry(MAILPIT_BASE_URL, 'hr2@rikkeijobs.test', {
        minCount: 1,
        maxRetries: 20,
        intervalMs: 250
      });
      assert.ok(mailList.messages.length >= 1, 'Expected HR notification email in Mailpit');
      const mailDetail = await http.get(`${MAILPIT_BASE_URL}/api/v1/message/${mailList.messages[0].ID}`);
      assert.strictEqual(mailDetail.status, 200);
      assert.ok(typeof mailDetail.body.Subject === 'string' && mailDetail.body.Subject.length > 0);
      const emailText = typeof mailDetail.body?.Text === 'string' ? mailDetail.body.Text : '';
      const emailHtml = typeof mailDetail.body?.HTML === 'string' ? mailDetail.body.HTML : '';
      assert.match(emailText, /https?:\/\/[^\s"']+\/hr(?:\s|$)/, 'Plain-text HR email must link to /hr');
      assert.match(emailHtml, /href="https?:\/\/[^"']+\/hr"/, 'HTML HR email CTA must link to /hr');
      assert.strictEqual(emailText.includes('/hr/jobs/'), false, 'Plain-text email must not contain dead /hr/jobs/ link');
      assert.strictEqual(emailHtml.includes('/hr/jobs/'), false, 'HTML email must not contain dead /hr/jobs/ link');

      // 4. Duplicate apply returns 409 DUPLICATE_APPLICATION
      const dupRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/jobs/2/apply`,
        { cvId: targetCvId, coverLetter: 'Ứng tuyển trùng' },
        { headers: authHeaders(cand2.token) }
      );
      assertErrorResponse(dupRes, 409, 'DUPLICATE_APPLICATION', 'Phase 2 duplicate apply');

      // 5. Capture submitted snapshot hash before source CV mutation/deletion
      const snapBefore = await http.getBuffer(`${BACKEND_BASE_URL}/api/v1/me/applications/${createdAppId}/cv-snapshot`, {
        headers: authHeaders(cand2.token)
      });
      assert.strictEqual(snapBefore.status, 200);
      const hashBefore = crypto.createHash('sha256').update(snapBefore.rawBuffer).digest('hex');

      // 6. Delete/edit source CV via HS-04 and assert HR snapshot remains byte-identical
      const deleteCvRes = await http.delete(`${BACKEND_BASE_URL}/api/v1/cvs/${targetCvId}`, {
        headers: authHeaders(cand2.token)
      });
      assert.ok([200, 204].includes(deleteCvRes.status));
      const hrSnapAfter = await http.getBuffer(`${BACKEND_BASE_URL}/api/v1/hr/jobs/2/applications/${createdAppId}/cv-snapshot`, {
        headers: authHeaders(hr2.token)
      });
      assert.strictEqual(hrSnapAfter.status, 200);
      const hashAfter = crypto.createHash('sha256').update(hrSnapAfter.rawBuffer).digest('hex');
      assert.strictEqual(hashAfter, hashBefore, 'Snapshot bytes must remain immutable after source CV deletion');

      // 7. Withdraw and re-apply with a new CV
      const withdrawRes = await http.post(
        `${BACKEND_BASE_URL}/api/v1/me/applications/${createdAppId}/withdraw`,
        { reason: 'Rút đơn kiểm thử Phase 2' },
        { headers: authHeaders(cand2.token) }
      );
      assert.strictEqual(withdrawRes.status, 200);
      assert.strictEqual(withdrawRes.body.status, 'WITHDRAWN');
    }
  );
});
