// NT-08: cross-module authorization, contact leak and basic security checks.
// Run alone against a seeded dev stack: node --test e2e/tier4-scenarios/test_security_nt08.test.mjs
import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { BACKEND_BASE_URL } from '../config.mjs';
import { http } from '../helpers/http-client.mjs';
import { authHeaders, loginUser } from '../helpers/company-fixtures.mjs';

const API = `${BACKEND_BASE_URL}/api/v1`;
const ROLES = {
  CANDIDATE: 'candidate1',
  HR: 'hr2',
  MENTOR: 'mentor1',
  STAFF: 'staff1',
  ADMIN: 'admin1',
};

// At least one endpoint per business module.
const MODULE_ENDPOINTS = [
  ['identity', '/admin/change-logs', 'ADMIN'],
  ['candidate', '/profiles/me', 'CANDIDATE'],
  ['company', '/companies/me', 'HR'],
  ['internship', '/staff/internship-demands', 'STAFF'],
  ['assessment', '/evaluation-templates', 'MENTOR'],
  ['learning', '/me/enrollments', 'CANDIDATE'],
  ['learning', '/staff/upskilling', 'STAFF'],
  ['recruitment', '/candidates', 'HR'],
  ['recruitment', '/staff/contact-requests', 'STAFF'],
  ['ai', '/me/interview-practices', 'CANDIDATE'],
  ['ai', '/admin/ai-config', 'ADMIN'],
];

// Resources of another user or company must look as if they do not exist.
const FOREIGN_RESOURCES = [
  ['recruitment: application of another candidate', 'candidate2', '/me/applications/1'],
  ['recruitment: offer of another candidate', 'candidate2', '/me/offers/1'],
  ['candidate: CV of another candidate', 'candidate2', '/cvs/1'],
  ['ai: interview practice of another candidate', 'candidate2', '/me/interview-practices/1'],
  ['recruitment: candidate search on another company JD', 'hr2', '/jobs/1/candidates'],
  ['recruitment: board of another company JD', 'hr2', '/jobs/1/board'],
  ['recruitment: applications of another company JD', 'hr2', '/hr/jobs/1/applications'],
  ['internship: intern who is not with this company', 'hr2', '/companies/me/interns/1'],
];

const sessions = {};
const get = (who, path) =>
  http.get(`${API}${path}`, who ? { headers: authHeaders(sessions[who].token) } : {});

/** Concatenated text of every XML part of an .xlsx (zip) file. */
function xlsxText(buffer) {
  let text = '';
  let end = buffer.length - 22;
  while (end >= 0 && buffer.readUInt32LE(end) !== 0x06054b50) end -= 1;
  assert.ok(end >= 0, 'export must be a zip file');
  let entry = buffer.readUInt32LE(end + 16);
  for (let i = 0; i < buffer.readUInt16LE(end + 10); i += 1) {
    const method = buffer.readUInt16LE(entry + 10);
    const size = buffer.readUInt32LE(entry + 20);
    const local = buffer.readUInt32LE(entry + 42);
    const start = local + 30 + buffer.readUInt16LE(local + 26) + buffer.readUInt16LE(local + 28);
    const data = buffer.subarray(start, start + size);
    text += (method === 8 ? inflateRawSync(data) : data).toString('utf8');
    entry +=
      46 +
      buffer.readUInt16LE(entry + 28) +
      buffer.readUInt16LE(entry + 30) +
      buffer.readUInt16LE(entry + 32);
  }
  return text;
}

describe('NT-08 cross-module security', () => {
  before(async () => {
    for (const name of [...Object.values(ROLES), 'candidate2']) {
      sessions[name] = await loginUser(BACKEND_BASE_URL, `${name}@rikkeijobs.test`);
    }
  });

  describe('authorization per module', () => {
    for (const [module, path, allowed] of MODULE_ENDPOINTS) {
      it(`${module}: GET ${path} allows only ${allowed}`, async () => {
        assert.equal((await get(null, path)).status, 401, 'anonymous');
        for (const [role, who] of Object.entries(ROLES)) {
          const res = await get(who, path);
          assert.equal(res.status, role === allowed ? 200 : 403, `${role} ${res.rawText}`);
        }
      });
    }

    for (const [label, who, path] of FOREIGN_RESOURCES) {
      it(`${label} returns 404`, async () => {
        const res = await get(who, path);
        assert.equal(res.status, 404, res.rawText);
        assert.equal(res.body.code, 'NOT_FOUND');
      });
    }
  });

  describe('HR never receives contact details before they are unlocked', () => {
    let secrets;

    before(async () => {
      const me = await get('candidate2', '/profiles/me');
      assert.equal(me.status, 200, me.rawText);
      const email = 'candidate2@rikkeijobs.test';
      secrets = [email, me.body.phone, me.body.contactEmail].filter(Boolean);
    });

    const assertNoContact = (text, where) => {
      for (const secret of secrets) {
        assert.ok(!text.includes(secret), `${where} leaks a contact detail`);
      }
    };

    for (const path of [
      '/candidates?page=1&size=50',
      '/candidates/2',
      '/jobs/2/candidates?page=1&size=50',
      '/jobs/2/match/2',
      '/jobs/2/board',
      '/hr/jobs/2/applications',
      '/profiles/2/skills',
      '/profiles/2/portfolio',
      '/profiles/2/evaluations',
      '/profiles/2/internships',
      '/companies/me/interns',
      '/companies/me/interviews',
    ]) {
      it(`GET ${path}`, async () => {
        const res = await get('hr2', path);
        assert.equal(res.status, 200, res.rawText);
        assertNoContact(res.rawText, path);
      });
    }

    it('shortlist responses', async () => {
      const headers = authHeaders(sessions.hr2.token);
      const added = await http.post(`${API}/jobs/2/shortlist/2`, {}, { headers });
      assert.ok(added.status < 300, added.rawText);
      const list = await get('hr2', '/jobs/2/shortlist');
      assert.equal(list.status, 200, list.rawText);
      assertNoContact(added.rawText + list.rawText, 'shortlist');
      await http.delete(`${API}/jobs/2/shortlist/2`, { headers });
    });

    it('recruitment Excel export', async () => {
      const res = await fetch(`${API}/reports/recruitment/export`, {
        headers: authHeaders(sessions.hr2.token),
      });
      assert.equal(res.status, 200);
      assertNoContact(xlsxText(Buffer.from(await res.arrayBuffer())), 'export');
    });

    it('contact endpoint stays locked', async () => {
      const res = await get('hr2', '/candidates/2/contact');
      assert.equal(res.status, 403, res.rawText);
      assert.equal(res.body.code, 'CONTACT_LOCKED');
    });
  });

  describe('injection, stored markup and uploads', () => {
    const injection = encodeURIComponent("' OR '1'='1' --");

    for (const [who, path] of [
      [null, `/public/jobs?q=${injection}`],
      ['hr2', `/candidates?q=${injection}`],
    ]) {
      it(`SQL injection in ${path.split('?')[0]} search matches nothing`, async () => {
        const res = await get(who, path);
        assert.equal(res.status, 200, res.rawText);
        assert.equal(res.body.items.length, 0);
      });
    }

    it('markup in a text field is returned as inert JSON', async () => {
      const headers = authHeaders(sessions.candidate2.token);
      // publicProfile has its own publish/withdraw actions, so it is not sent back.
      const { publicProfile, ...before } = (await get('candidate2', '/profiles/me')).body;
      const payload = '<img src=x onerror=alert(1)><script>alert(2)</script>';
      try {
        const saved = await http.put(`${API}/profiles/me`, { ...before, summary: payload }, { headers });
        assert.equal(saved.status, 200, saved.rawText);
        const read = await fetch(`${API}/profiles/me`, { headers });
        assert.match(read.headers.get('content-type'), /^application\/json/);
        assert.equal(read.headers.get('x-content-type-options'), 'nosniff');
        assert.equal((await read.json()).summary, payload);
      } finally {
        await http.put(`${API}/profiles/me`, before, { headers });
      }
    });

    for (const [label, type, name, bytes] of [
      ['an executable', 'application/x-msdownload', 'run.exe', Buffer.from('MZ-not-a-document')],
      ['text disguised as PNG', 'image/png', 'fake.png', Buffer.from('<svg onload=alert(1)>')],
      ['a file over 5MB', 'application/pdf', 'big.pdf', Buffer.alloc(5 * 1024 * 1024 + 1, 0x20)],
    ]) {
      it(`upload rejects ${label}`, async () => {
        const form = new FormData();
        form.append('file', new Blob([bytes], { type }), name);
        const res = await fetch(`${API}/files`, {
          method: 'POST',
          headers: authHeaders(sessions.candidate2.token),
          body: form,
        });
        assert.ok([400, 413, 415].includes(res.status), `got ${res.status}`);
      });
    }
  });

  describe('JWT', () => {
    const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
    const call = (token) => http.get(`${API}/auth/me`, { headers: authHeaders(token) });
    const claims = () =>
      JSON.parse(Buffer.from(sessions.candidate1.token.split('.')[1], 'base64url'));

    it('rejects an unsigned token', async () => {
      const token = `${encode({ alg: 'none' })}.${encode(claims())}.`;
      assert.equal((await call(token)).status, 401);
    });

    it('rejects edited claims under the original signature', async () => {
      const [header, , signature] = sessions.candidate1.token.split('.');
      const token = `${header}.${encode({ ...claims(), role: 'ADMIN' })}.${signature}`;
      assert.equal((await call(token)).status, 401);
    });

    it('rejects an expired token signed with a foreign key', async () => {
      const body = `${encode({ alg: 'HS256' })}.${encode({ ...claims(), exp: 1 })}`;
      const signature = createHmac('sha256', 'not-the-server-key').update(body).digest('base64url');
      assert.equal((await call(`${body}.${signature}`)).status, 401);
    });
  });
});
