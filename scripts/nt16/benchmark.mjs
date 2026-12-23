// NT-16: times the HR candidate search for one load-test JD, 10 calls in a row.
import os from 'node:os';
import { DEV_SEED_PASSWORD } from '../../e2e/helpers/company-fixtures.mjs';

const base = process.env.BACKEND_BASE_URL ?? 'http://localhost:8080';
const json = async (path, init) => {
  const response = await fetch(`${base}${path}`, init);
  if (!response.ok) throw new Error(`${path} -> HTTP ${response.status}`);
  return response.json();
};

const login = await json('/api/v1/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ email: 'hr1@rikkeijobs.test', password: DEV_SEED_PASSWORD }),
});
const headers = { Authorization: `Bearer ${login.accessToken ?? login.token}` };
const jobs = await json('/api/v1/companies/me/jobs/summary?size=100', { headers });
const job = jobs.items.find((item) => (item.title ?? item.jobTitle).startsWith('NT16 '));
if (!job) throw new Error('No NT16 job: run seed.sql first');
const jobId = job.id ?? job.jobId;

const rows = [];
for (let call = 1; call <= 10; call += 1) {
  const start = performance.now();
  const page = await json(`/api/v1/jobs/${jobId}/candidates?page=1&size=20`, { headers });
  rows.push({ call, ms: Math.round(performance.now() - start), total: page.totalItems });
}
console.log(`JD ${jobId} | ${os.cpus()[0].model.trim()} x${os.cpus().length}`
  + ` | ${Math.round(os.totalmem() / 2 ** 30)} GB | ${os.platform()} ${os.release()}`);
console.table(rows);
console.log(`average: ${Math.round(rows.reduce((sum, row) => sum + row.ms, 0) / rows.length)} ms`);
