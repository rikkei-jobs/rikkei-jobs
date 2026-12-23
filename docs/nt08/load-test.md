# NT-08: load test of the HR candidate search

k6 v2.4.0, 20 virtual users for 60 seconds on `GET /api/v1/jobs/{id}/candidates`
(random page 1 to 5, 12 per page), data from [scripts/nt16/seed.sql](../../scripts/nt16/seed.sql):
1,001 public profiles.

Machine: Intel Core i7-12700H, 16 GB RAM, Windows 11, Docker Compose stack; k6 ran on the same machine.

| Metric | Result |
| ------ | ------ |
| Requests | 15,494 (257 per second) |
| Failed requests | 0 (0.00%) |
| Average | 77 ms |
| Median | 70 ms |
| p90 | 112 ms |
| **p95** | **129 ms** |
| Maximum | 742 ms |

Both thresholds passed: `p(95) < 1000 ms` and `failed rate < 1%`.

## Run it

Start the stack, load the seed, then pass the JD id and the HR seed account to k6:

```bash
docker run --rm -i -e JOB_ID=<id> -e HR_EMAIL=hr1@rikkeijobs.test -e HR_PASSWORD \
  grafana/k6:latest run - < scripts/nt08/load.js
```

`HR_PASSWORD` is the dev seed password, taken from the environment.
