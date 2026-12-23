// Tier 1: Feature Coverage — DN-07 JD moderation and company lock (T02323E)
// Verifies through nginx :3000 on a company provisioned by this suite:
// 1. A submitted JD waits in the STAFF queue and is hidden from candidates until approved.
// 2. Rejection requires a reason; HR reads it, then resubmits.
// 3. Locking hides approved JDs and blocks the HR account; unlocking restores both.
// 4. The company history records every staff action.

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { BACKEND_BASE_URL, FRONTEND_BASE_URL, MAILPIT_BASE_URL, isReachable } from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import {
  HR_NEW_PASSWORD,
  authHeaders,
  loginUser,
  provisionCompanyAndHr
} from '../helpers/company-fixtures.mjs';

describe('Tier 1: DN-07 JD moderation and company lock (T02323E)', () => {
  let online = false;
  let staff = null;
  let cand = null;
  let fixture = null;
  let jobId = null;

  const api = (path) => `${FRONTEND_BASE_URL}/api/v1${path}`;
  const as = (token) => ({ headers: authHeaders(token) });
  const publicStatus = async () => (await http.get(api(`/public/jobs/${jobId}`))).status;

  before(async () => {
    online = (await isReachable(`${BACKEND_BASE_URL}/api/v1/health`)) && (await isReachable(FRONTEND_BASE_URL));
    if (!online) return;
    staff = await loginUser(BACKEND_BASE_URL, 'staff1@rikkeijobs.test');
    cand = await loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test');
    fixture = await provisionCompanyAndHr(BACKEND_BASE_URL, MAILPIT_BASE_URL, staff.token);

    const skills = await http.get(api('/skills'), as(fixture.hrToken));
    const created = await http.post(
      api('/jobs'),
      {
        title: 'DN07 E2E Backend Developer',
        type: 'FULLTIME',
        city: 'Hà Nội',
        quantity: 1,
        deadline: new Date(Date.now() + 45 * 24 * 3600 * 1000).toISOString(),
        description: 'Phát triển dịch vụ tuyển dụng.'
      },
      as(fixture.hrToken)
    );
    assert.strictEqual(created.status, 201, `create JD failed: ${created.rawText}`);
    jobId = created.body.id;
    const set = await http.put(
      api(`/jobs/${jobId}/skills`),
      [{ skillId: skills.body[0].id, required: true, minScore: 60 }],
      as(fixture.hrToken)
    );
    assert.strictEqual(set.status, 200, `set skills failed: ${set.rawText}`);
    const submitted = await http.post(api(`/jobs/${jobId}/submit`), {}, as(fixture.hrToken));
    assert.strictEqual(submitted.body.status, 'PENDING', submitted.rawText);
  });

  it('TC-T1-DN07-01: pending JD is queued for staff, hidden from the job page, and only staff can moderate it', async (t) => {
    if (!online) return t.skip('stack is not running');
    assert.strictEqual(await publicStatus(), 404);
    const queue = await http.get(api(`/staff/jobs?companyId=${fixture.company.id}`), as(staff.token));
    assert.strictEqual(queue.status, 200, queue.rawText);
    assert.deepStrictEqual(queue.body.items.map((j) => j.id), [jobId]);
    for (const token of [cand.token, fixture.hrToken]) {
      const res = await http.post(api(`/staff/jobs/${jobId}/approve`), {}, as(token));
      assert.strictEqual(res.status, 403, res.rawText);
    }
  });

  it('TC-T1-DN07-02: rejection needs a reason, HR reads it and resubmits, approval publishes', async (t) => {
    if (!online) return t.skip('stack is not running');
    const empty = await http.post(api(`/staff/jobs/${jobId}/reject`), { reason: '  ' }, as(staff.token));
    assert.strictEqual(empty.status, 400, empty.rawText);
    const rejected = await http.post(
      api(`/staff/jobs/${jobId}/reject`),
      { reason: 'Thiếu quyền lợi' },
      as(staff.token)
    );
    assert.strictEqual(rejected.body.status, 'REJECTED', rejected.rawText);
    const seen = await http.get(api(`/jobs/${jobId}`), as(fixture.hrToken));
    assert.strictEqual(seen.body.rejectionReason, 'Thiếu quyền lợi', seen.rawText);

    await http.post(api(`/jobs/${jobId}/submit`), {}, as(fixture.hrToken));
    const approved = await http.post(api(`/staff/jobs/${jobId}/approve`), {}, as(staff.token));
    assert.strictEqual(approved.body.status, 'APPROVED', approved.rawText);
    assert.strictEqual(await publicStatus(), 200);
    const again = await http.post(api(`/staff/jobs/${jobId}/approve`), {}, as(staff.token));
    assert.strictEqual(again.status, 409, again.rawText);
  });

  it('TC-T1-DN07-03: locking hides the JD and blocks HR, unlocking restores, history records both', async (t) => {
    if (!online) return t.skip('stack is not running');
    const base = `/staff/companies/${fixture.company.id}`;
    const lock = await http.post(api(`${base}/lock`), { reason: 'Vi phạm quy định' }, as(staff.token));
    assert.strictEqual(lock.status, 204, lock.rawText);
    assert.strictEqual(await publicStatus(), 404);
    const blocked = await http.get(api('/companies/me'), as(fixture.hrToken));
    assert.strictEqual(blocked.status, 401, blocked.rawText);
    const login = await http.post(api('/auth/login'), {
      email: fixture.hrEmail,
      password: HR_NEW_PASSWORD
    });
    assert.strictEqual(login.body.code, 'ACCOUNT_LOCKED', login.rawText);

    const unlock = await http.post(api(`${base}/unlock`), {}, as(staff.token));
    assert.strictEqual(unlock.status, 204, unlock.rawText);
    assert.strictEqual(await publicStatus(), 200);
    await loginUser(BACKEND_BASE_URL, fixture.hrEmail, HR_NEW_PASSWORD);

    const history = await http.get(api(`${base}/history`), as(staff.token));
    assert.deepStrictEqual(
      history.body.items.map((e) => e.action),
      ['UNLOCK', 'LOCK', 'APPROVE_JD', 'REJECT_JD'],
      history.rawText
    );
    const closed = await http.post(api(`/staff/jobs/${jobId}/close`), {}, as(staff.token));
    assert.strictEqual(closed.body.status, 'CLOSED', closed.rawText);
  });
});
