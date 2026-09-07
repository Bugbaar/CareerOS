# CareerOS Job & Internship Hub: Design

This module adds job ingestion and a Jobs API to CareerOS's Job & Internship Hub. Scraping fetches listings from configured sources, normalization converts provider payloads into one canonical CareerOS shape, storage upserts current records into MongoDB (or the local file store during local-data mode), caching serves repeated API queries from Redis, and rate limiting protects both upstream sources and the CareerOS API.

## Architecture: ingestion pipeline

The pipeline is:

```text
source configuration
    -> scraper adapter
    -> normalization
    -> validation
    -> MongoDB upsert
    -> Redis jobs:* invalidation
```

`sourceRegistry.js` owns source configuration and constructs adapters. Each adapter extends `BaseScraper`, requests source pages through the shared request helper, normalizes records, and returns canonical jobs. The ingestion service persists each source's result independently and invalidates cached job queries after the run.

### Job schema

The canonical `Job` document contains:

| Field | Purpose |
| --- | --- |
| `externalId` | Stable identifier supplied by the source |
| `title` | Job or internship title |
| `company` | Company name |
| `location` | Normalized display location |
| `type` | `job` or `internship` |
| `tags` | Searchable source/category tags |
| `url` | Absolute source listing URL |
| `postedAt` | Source posting date, when available |
| `source` | Source adapter name |
| `description` | Optional listing description |
| `isActive` | Whether the listing is currently active |
| `lastSeenAt` | Last successful observation time |
| `createdAt`, `updatedAt` | Mongoose timestamps |

The schema has a unique compound index on `{ source: 1, externalId: 1 }`, indexes for active/recent jobs and common filters, and a text index across title, company, and tags. Jobs are upserted by `{ source, externalId }` instead of URL because URLs can change when a provider changes routing, tracking parameters, or URL structure; a source-scoped external ID is the more stable identity for an existing posting.

When a source scrape and persistence complete successfully, older records from that source are marked inactive. A failed or partial source run does not deactivate its existing records, protecting the catalog from being wiped by a transient upstream failure.

## Adapters: implemented vs planned

The adapter pattern keeps source-specific parsing isolated. `BaseScraper` provides the shared contract and behavior: source metadata, request headers, a 30-second timeout, HTTP error handling, and rate-limit acquisition. Every adapter implements `scrape()` for pagination and response parsing and `normalize(raw)` for converting one provider record into the canonical job shape or rejecting it with `null`.

The source registry creates adapters from configuration and passes them to the ingestion service. Controllers therefore depend on the ingestion contract rather than on provider payloads. Adding a source should mean adding an adapter and a registry entry, without changing controllers, the Job model, or API response handling.

### Implemented

- **Amazon:** Implemented through `AmazonScraper`. It reads the Amazon Jobs JSON endpoint, paginates by offset, derives a stable ID, maps internship-like records, and normalizes the provider fields.

### Planned and documented

- **Revolut:** Not built because the page parsing was unreliable and would be brittle without a stable supported data endpoint.
- **Greenhouse:** Documented as a planned adapter; browser/CAPTCHA handling is not yet built for the target boards.
- **Workday:** Documented as a planned adapter; browser/CAPTCHA handling is not yet built for the target career pages.

New adapters must respect source terms, robots guidance where applicable, authentication requirements, and applicable legal or contractual restrictions.

## Rate limiting design

Two separate limiters protect different boundaries:

1. **Outbound source limiter:** `DomainRateLimiter` spaces scraper requests by upstream hostname using `UPSTREAM_REQUESTS_PER_SECOND`. It runs before every adapter request, so one source cannot be queried too aggressively. Its buckets are isolated by domain.
2. **Inbound API limiter:** `TokenBucket` limits requests per client identity. The general API bucket allows normal jobs/status traffic, while a stricter bucket protects the refresh endpoint. Redis-backed Lua operations make the token update atomic across backend instances; the implementation has a process-memory fallback for local rate-limiting behavior.

These limiters are intentionally separate: upstream protection controls traffic CareerOS sends to external providers, while API protection controls traffic clients send to CareerOS. Ingestion is also isolated per source. A failing adapter is recorded in the run summary and does not prevent the remaining adapters from running.

## Caching design

`GET /api/jobs` uses cache-aside behavior through `cacheService.getOrSetCache()`:

1. Build a deterministic key from page, limit, location, company, and type.
2. Read the response from Redis.
3. On a miss, query MongoDB and store the response with a TTL.
4. Return the response to the client.

`CACHE_TTL_SECONDS` controls expiry and defaults to 300 seconds. After ingestion completes successfully, the service invalidates matching `jobs:*` keys using Redis `SCAN`, so refreshed postings are not hidden behind old query results. The `pendingRequests` map provides in-process request deduplication: concurrent misses for the same key share one database query.

The current implementation is Redis-only: `REDIS_URL` is required for the cache and there is no in-memory cache fallback. MongoDB remains the required persistent database when `USE_LOCAL_DATA=false`; local-data mode can use the bundled file store for development, but Redis is still required by the current cache service.

## Async refresh and run status

`POST /api/jobs/refresh` starts ingestion in the background and returns immediately with HTTP `202` when a run starts. It does not block the request while adapters scrape and persist listings. An in-process lock prevents overlapping refresh runs; a second request receives HTTP `409` while a run is active.

Use `GET /api/jobs/refresh/status` to inspect the active run or the most recently completed run, including status, timestamps, source results, and counts/errors.

The refresh process records each source independently. Existing postings are marked inactive only after that source's scrape and persistence complete successfully. This prevents a failed or partial scrape from deactivating valid listings that were not observed because the upstream request failed.

## Setup instructions

### Environment variables

Required:

```env
MONGODB_URI=mongodb://127.0.0.1:27017/careeros
REDIS_URL=redis://127.0.0.1:6379
```

`MONGODB_URI` is required when `USE_LOCAL_DATA=false`. `REDIS_URL` is required by the current Redis-only cache service.

Optional settings include:

```env
USE_LOCAL_DATA=true
PORT=8000
CACHE_TTL_SECONDS=300
UPSTREAM_REQUESTS_PER_SECOND=1
AMAZON_JOBS_URL=https://www.amazon.jobs/en/search.json
```

### Run locally

From the backend directory:

```bash
npm install
copy .env.example .env
npm start
```

Start MongoDB before starting the backend when using database mode. To test the Redis path locally, run:

```bash
docker run --name careeros-redis -p 6379:6379 -d redis:7
```

If Redis is already running in Docker with port `6379` published to the host, use `redis://127.0.0.1:6379`. If the backend also runs inside Docker Compose, use the Redis service hostname, for example `redis://redis:6379`.

## Sample requests

### Get jobs

```http
GET /api/jobs?location=Bengaluru&type=job&page=1&limit=2
```

Example response shape:

```json
{
  "statusCode": 200,
  "message": "Jobs fetched successfully",
  "success": true,
  "data": {
    "jobs": [
      {
        "externalId": "12345",
        "title": "Software Development Engineer",
        "company": "Amazon",
        "location": "Bengaluru, Karnataka, IN",
        "type": "job",
        "tags": ["Software Development"],
        "url": "https://www.amazon.jobs/en/jobs/12345",
        "postedAt": "2026-08-30",
        "source": "Amazon",
        "description": null
      }
    ],
    "pagination": { "page": 1, "limit": 2, "total": 1, "pages": 1 }
  }
}
```

### Start a refresh

```http
POST /api/jobs/refresh
```

Example response:

```json
{
  "statusCode": 202,
  "message": "run started",
  "success": true,
  "data": {
    "id": "run_1760000000000",
    "status": "running",
    "startedAt": "2026-08-31T10:00:00.000Z",
    "completedAt": null,
    "summary": null
  }
}
```

Then check progress with:

```http
GET /api/jobs/refresh/status
```
