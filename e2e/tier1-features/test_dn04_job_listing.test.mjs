// Tier 1: Feature Coverage — DN-04 candidate job listing (T023338)
// Verifies through nginx :3000 with the dev seed:
// 1. Combined filters intersect and invalid values are rejected.
// 2. "match" sorts a candidate's jobs by score; a guest gets no score.
// 3. Opening a JD returns the candidate's match breakdown.

import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { BACKEND_BASE_URL, FRONTEND_BASE_URL, isReachable } from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import { authHeaders, loginUser } from '../helpers/company-fixtures.mjs';

describe('Tier 1: DN-04 job listing filters and match sort (T023338)', () => {
  let online = false;
  let cand = null;

  const api = (path) => `${FRONTEND_BASE_URL}/api/v1${path}`;
  const list = async (query, token) => {
    const res = await http.get(api(`/public/jobs?size=50${query}`), token ? { headers: authHeaders(token) } : {});
    assert.strictEqual(res.status, 200, res.rawText);
    return res.body;
  };

  before(async () => {
    online = (await isReachable(`${BACKEND_BASE_URL}/api/v1/health`)) && (await isReachable(FRONTEND_BASE_URL));
    if (!online) return;
    cand = await loginUser(BACKEND_BASE_URL, 'candidate1@rikkeijobs.test');
  });

  it('TC-T1-DN04-01: city, level and type filters intersect; bad values give 400', async (t) => {
    if (!online) return t.skip('stack is not running');
    const page = await list(`&city=${encodeURIComponent('Hà Nội')}&level=JUNIOR&type=RECRUITMENT`);
    assert.ok(page.totalItems > 0, 'the seed has a junior job in Hà Nội');
    for (const job of page.items) {
      assert.deepStrictEqual([job.city, job.level, job.type], ['Hà Nội', 'JUNIOR', 'RECRUITMENT']);
    }
    for (const query of ['level=BOSS', 'type=X', 'skillIds=999999']) {
      const res = await http.get(api(`/public/jobs?${query}`));
      assert.strictEqual(res.status, 400, `${query}: ${res.rawText}`);
    }
  });

  it('TC-T1-DN04-02: match sort is ordered for a candidate and scoreless for a guest', async (t) => {
    if (!online) return t.skip('stack is not running');
    const scores = (await list('&sort=match', cand.token)).items.map((job) => job.matchScore);
    assert.ok(scores.length > 1);
    assert.deepStrictEqual(scores, [...scores].sort((a, b) => b - a));
    const guest = await list('&sort=match');
    assert.ok(guest.items.every((job) => job.matchScore === null));
  });

  it('TC-T1-DN04-03: the job detail carries the match breakdown only for a candidate', async (t) => {
    if (!online) return t.skip('stack is not running');
    const own = await http.get(api('/public/jobs/1'), { headers: authHeaders(cand.token) });
    assert.strictEqual(own.status, 200, own.rawText);
    assert.ok(Array.isArray(own.body.match.met) && Array.isArray(own.body.match.missing));
    const guest = await http.get(api('/public/jobs/1'));
    assert.strictEqual(guest.body.match, null);
  });
});
