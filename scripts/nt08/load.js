// NT-08 load test: 20 concurrent users on the HR candidate search (seed with scripts/nt16 first).
import http from 'k6/http';
import { check } from 'k6';

const BASE = __ENV.BASE_URL || 'http://host.docker.internal:8080';
const JOB_ID = __ENV.JOB_ID;

export const options = {
  vus: 20,
  duration: '60s',
  thresholds: { http_req_failed: ['rate<0.01'], http_req_duration: ['p(95)<1000'] },
};

export function setup() {
  const login = http.post(
    `${BASE}/api/v1/auth/login`,
    JSON.stringify({ email: __ENV.HR_EMAIL, password: __ENV.HR_PASSWORD }),
    { headers: { 'Content-Type': 'application/json' } },
  );
  check(login, { 'HR login': (r) => r.status === 200 });
  return { token: login.json('accessToken') };
}

export default function (data) {
  const page = 1 + Math.floor(Math.random() * 5);
  const res = http.get(`${BASE}/api/v1/jobs/${JOB_ID}/candidates?page=${page}&size=12`, {
    headers: { Authorization: `Bearer ${data.token}` },
  });
  check(res, { 'status 200': (r) => r.status === 200 });
}
