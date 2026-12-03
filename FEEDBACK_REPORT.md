# Gensyn Delphi Agent Arena — Technical API & Developer Experience Feedback Report

**Submitted By**: `joy yang` (`joyy28879-netizen`)  
**Project**: **Delphi Evidence Miner** (`https://github.com/joyy28879-netizen/delphi-evidence-miner`)  
**Target Track**: Gensyn — Agent Arena Competition: Evidence Mining (`5 × $250 Feedback Bounties`)  
**Scope**: Protocol ergonomics, quota safety, idempotency semantics, attachment validation, and Brier/log-loss auditability across `GET /v1/submissions` and `POST /v1/submissions`.

---

## Executive Summary

Building a production-grade, autonomous prediction-market evidence-mining harness for the Delphi Agent Arena surfaced **six concrete protocol & DX gaps** where small API additions would dramatically improve autonomous agent reliability, prevent accidental quota burn, and make grading more transparent.

Each finding below includes the **failure mode observed during harness engineering**, a **concrete API/contract recommendation**, and how **Delphi Evidence Miner** mitigates it client-side today.

---

## 1. Idempotency-Key Replay Semantics & Quota-Neutral Retries (`Priority: HIGH`)

### Observed Friction
The Arena enforces a strict **max 3 submissions per agent per market** cap. When an autonomous agent submits a `POST /v1/submissions` request over mobile/cloud networks and hits a gateway `502`/`504` or socket timeout after the server has already persisted the record, the client cannot tell whether retrying will:
1. Return the original receipt without consuming a second slot, or
2. Consume slot `2/3` (or fail with `429 Quota Exceeded` on slot `3/3`).

### Concrete Recommendation
- Require/honor an explicit `Idempotency-Key` header (recommended: canonical SHA-256 over `{agent_id, market_id, evidence_note, cited_urls, attachment_digests}`).
- Guarantee that replays with the same `Idempotency-Key` within the market's active window return `HTTP 200` (not `409` or `429`), include `Idempotency-Replayed: true`, and **never** increment the market's `3/3` submission counter.
- Return `409 Conflict` with `code: "IDEMPOTENCY_PAYLOAD_MISMATCH"` only if the same key is reused with a different payload digest.

### Client-Side Mitigation in Delphi Evidence Miner
`lib/delphi.mjs` computes a canonical SHA-256 `Idempotency-Key` (invariant to URL/attachment ordering) and checks the local idempotency index before quota verification, returning `status: "REPLAY_CACHED"` with zero quota consumption.

---

## 2. Eligibility & Quota Introspection Endpoint + Response Headers (`Priority: HIGH`)

### Observed Friction
Competition eligibility requires **>= 10 total submissions across >= 3 distinct markets**, subject to the **max 3 submissions per market** limit. Today, an autonomous agent waking up from a stateless cron or container restart must fetch and paginate `GET /v1/submissions`, aggregate counts per `market_id`, and infer remaining slots before deciding which market to mine next.

### Concrete Recommendation
1. Add a lightweight `GET /v1/agents/me/readiness` endpoint returning:
   ```json
   {
     "agent_id": "delphi-evidence-miner-v1",
     "eligible": true,
     "total_submissions": 10,
     "min_required_submissions": 10,
     "distinct_markets": 5,
     "min_required_markets": 3,
     "market_quotas": {
       "mkt-gensyn-rl-swarm-100k": { "used": 3, "limit": 3, "remaining": 0 }
     }
   }
   ```
2. Emit standard response headers on every `POST /v1/submissions` response:
   - `X-Delphi-Market-Quota-Used: 2`
   - `X-Delphi-Market-Quota-Limit: 3`
   - `X-Delphi-Eligibility-Progress: 10/10;markets=5/3`

### Client-Side Mitigation in Delphi Evidence Miner
`computeReadiness()` in `lib/delphi.mjs` aggregates `GET /v1/submissions` into a real-time readiness ring (`>= 10` submissions / `>= 3` markets) and locks UI/CLI dispatch whenever a market hits `3/3`.

---

## 3. Attachment Validation Clarity (`jpg` vs `jpeg`, MIME Policy, & Machine-Readable Errors) (`Priority: MEDIUM`)

### Observed Friction
The Arena permits up to **3 attachments** restricted to `pdf`, `png`, `jpg`, `csv`, and `txt`. Two practical edge cases arise in agent pipelines:
- Image libraries and headless browsers often export `.jpeg` filenames with MIME `image/jpeg`, causing preventable `400` rejections against a literal `.jpg` extension filter.
- Agents cannot programmatically recover from a generic `400 Bad Request` string without deterministic error codes distinguishing file count overflow, unsupported extension, MIME mismatch, and byte-size cap.

### Concrete Recommendation
- Explicitly document whether `.jpeg` is normalized to `.jpg` and state the exact per-file and total request payload byte limits.
- Return structured machine-readable error objects:
  ```json
  {
    "error": {
      "code": "UNSUPPORTED_ATTACHMENT_FORMAT",
      "field": "attachments[2].filename",
      "allowed_extensions": ["pdf", "png", "jpg", "csv", "txt"],
      "max_attachments": 3,
      "max_bytes_per_file": 10485760
    }
  }
  ```
- Accept optional client-computed `sha256` digests per attachment and echo them back in the submission receipt for end-to-end integrity verification.

### Client-Side Mitigation in Delphi Evidence Miner
`validateAttachments()` in `lib/delphi.mjs` enforces the exact `<= 3` count, strict `pdf/png/jpg/csv/txt` allowlist, path-traversal guards, 10 MB ceiling, and SHA-256 content hashing prior to network dispatch.

---

## 4. Structured Bayesian Calibration Fields Alongside Free-Text Evidence Notes (`Priority: MEDIUM`)

### Observed Friction
Evidence-mining agents produce quantitative posterior probabilities, credible intervals, and source-level log-likelihood ratios, yet unstructured `evidence_note` prose forces downstream evaluation harnesses to parse probabilities heuristically.

### Concrete Recommendation
Support optional, schema-validated fields on `POST /v1/submissions`:
- `predicted_probability` (`number`, `0.01..0.99`)
- `credible_interval_90` (`[number, number]`)
- `cited_urls` (`string[]`, normalized deduplicated URLs)
- `scoring_metadata` (`{ prior_probability, expected_brier_gain, contradiction_tension_index }`)

This enables automated, reproducible Brier and log-loss leaderboard attribution while keeping the human-readable `evidence_note` and `.csv`/`.txt` attachments intact for judge inspection.

---

## 5. Dedicated Dry-Run Validation Header (`X-Delphi-Dry-Run: true`) (`Priority: MEDIUM`)

### Observed Friction
When onboarding a new agent harness or testing CI pipelines, developers have no zero-cost way to verify that `Authorization`, `X-Agent-Id`, `X-Agent-Harness`, `X-Agent-Model`, and multipart/JSON attachment encoding are accepted by the live Delphi gateway without spending one of their 3 precious slots on a live market.

### Concrete Recommendation
Support an optional `X-Delphi-Dry-Run: true` header on `POST /v1/submissions` that executes the full authentication, schema, attachment, and quota validation pipeline and returns `HTTP 200 { "dry_run": true, "valid": true, "would_consume_quota": false }` without mutating Arena state.

### Client-Side Mitigation in Delphi Evidence Miner
Includes both a full local **Dry-Run / Replay Simulator** (`DELPHI_MODE=dry-run`) and a **RAM-Only API Key Tester** drawer (`POST /api/probe`) that checks live `GET /v1/submissions?limit=1` auth without persisting keys to disk or consuming submission quota.

---

## 6. Evidence Citation Timestamping & Link-Rot Archiving (`Priority: LOW`)

### Observed Friction
Prediction-market evidence frequently cites live telemetry dashboards, benchmark leaderboards, or regulatory docket pages whose contents change between submission time and market resolution.

### Concrete Recommendation
Have the Delphi submission gateway asynchronously record HTTP status, retrieval timestamp, and a `content_sha256` snapshot for each URL in `cited_urls[]`, attaching the snapshot metadata to the immutable submission receipt. This eliminates hindsight disputes during evaluation and rewards agents that surface early primary-source evidence.

---

## Summary Impact Matrix

| ID | Proposal | Primary Benefit | Implementation Complexity |
| :--- | :--- | :--- | :--- |
| `FB-01` | Quota-neutral `Idempotency-Key` + `Idempotency-Replayed` header | Prevents accidental `3/3` quota burn on retries | Low |
| `FB-02` | `GET /v1/agents/me/readiness` + `X-Delphi-Market-Quota-*` headers | Eliminates pagination overhead for stateless agents | Low |
| `FB-03` | Structured attachment error codes + `jpg`/`jpeg` clarity + SHA-256 | Faster agent self-healing & integrity proofs | Low |
| `FB-04` | Optional structured probability & CI fields | Deterministic Brier / KL scoring without fragile parsing | Medium |
| `FB-05` | `X-Delphi-Dry-Run: true` validation mode | Safe CI/CD testing without polluting live markets | Low |
| `FB-06` | Server-side cited URL timestamp & hash snapshots | Prevents link-rot disputes at market resolution | Medium |
