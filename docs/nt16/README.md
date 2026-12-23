# NT-16: HR candidate search under 1 second with 1,000 profiles

## How it works

- `GET /api/v1/jobs/{id}/candidates` ranks from the `match_scores` cache. Only rows that are
  missing or stale are scored, in one batch.
- Rows go stale when the JD skills, a candidate's skills or the source score weights change.
- The page size is capped at 50; only the profiles of the page are loaded.
- `RequestTimingFilter` logs the duration of every `/api/v1` request.

## Reproduce

```bash
docker compose -p rikkei-jobs --env-file .env.example up -d --build --wait
docker compose -p rikkei-jobs --env-file .env.example exec -T postgres \
  sh -c 'psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB"' < scripts/nt16/seed.sql
node scripts/nt16/benchmark.mjs
```

For the query plans, run `scripts/nt16/explain.sql` with `NT16_JOB_ID` set to the JD the
benchmark reports. The captured output is in [explain.txt](explain.txt).

## Measured (2026-12-23)

Machine: Intel Core i7-12700H (20 threads), 16 GB RAM, Windows 11, Docker Compose stack.
1,001 public profiles, 50 load-test JDs; the searched JD asks for 5 skills.

| Call | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
| ---- | - | - | - | - | - | - | - | - | - | -- |
| ms | 389 | 51 | 52 | 50 | 50 | 47 | 49 | 43 | 41 | 45 |

Average: 82 ms. Call 1 scores every candidate; the others read the cache.

## Query plans

| Query | Before the V94 indexes | After |
| ----- | ---------------------- | ----- |
| Ranked page | sequential scan and sort, 0.410 ms | index scan, 0.050 ms |
| Candidates holding a skill | sequential scan, 0.766 ms | bitmap index scan, 0.224 ms |
| Public candidates | sequential scan, 0.183 ms | sequential scan, 0.142 ms |

The last query keeps a sequential scan because almost every profile in this data set is public,
so the planner is right to ignore the index.
