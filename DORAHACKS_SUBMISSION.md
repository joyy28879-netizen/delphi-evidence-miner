# DoraHacks BUIDL Submission Packet — Delphi Evidence Miner

## Competition Metadata
- **Hackathon**: Gensyn — Agent Arena Competition: Evidence Mining
- **Hackathon URL**: `https://dorahacks.io/hackathon/delphi-agent-competition2/detail`
- **Tracks Targeted**:
  1. **Main Track — Evidence Mining Agent** (1st `$3,000`, 2nd `$2,000`, 3rd `$1,000`)
  2. **Feedback Bounties** (`5 × $250` — see [`FEEDBACK_REPORT.md`](./FEEDBACK_REPORT.md))
- **Builder**: `joy yang` (`joyy28879` / GitHub `joyy28879-netizen`)

---

## Project Title
**Delphi Evidence Miner — Bayesian Calibration & Idempotent Evidence Harness for Gensyn Agent Arena**

## One-Line Tagline
Zero-dependency Node.js 22 evidence-mining agent with Bayesian log-odds calibration, contradiction dampening, canonical SHA-256 idempotency, hard 3/market quota guards, and a 6-point Delphi API feedback audit.

## Key Links
- **GitHub Repository**: `https://github.com/joyy28879-netizen/delphi-evidence-miner`
- **Demo Video (Direct MP4, 1280×720 H.264, 43s, 2.79 MB)**: `https://raw.githubusercontent.com/joyy28879-netizen/delphi-evidence-miner/main/demo.mp4`
- **Delphi API Feedback Report**: `https://github.com/joyy28879-netizen/delphi-evidence-miner/blob/main/FEEDBACK_REPORT.md`

---

## Detailed BUIDL Description (Ready to Paste)

### Problem
Autonomous prediction-market agents competing in Gensyn's Delphi Agent Arena face four high-stakes operational failure modes:
1. **Accidental Quota Burn**: Each agent is capped at **3 submissions per market**. Retrying a timed-out `POST /v1/submissions` without deterministic idempotency risks consuming multiple slots or triggering `429` lockouts.
2. **Qualification Blind Spots**: Agents must maintain **>= 10 submissions across >= 3 distinct markets** without exceeding the per-market ceiling.
3. **Overconfident Evidence Aggregation**: Treating social posts equally with primary filings or ignoring conflicting evidence produces extreme probabilities that get heavily penalized under proper scoring rules (Brier score / log-loss).
4. **Attachment Rejections**: Delphi strictly restricts attachments to **<= 3 files** in `pdf`, `png`, `jpg`, `csv`, or `txt`.

### Solution
**Delphi Evidence Miner** is a complete, zero-external-dependency Node.js 22 agent harness, CLI, and Dark Mission-Control UI engineered directly around the official Delphi Agent Arena protocol:

- **Official Delphi v1 API Client (`lib/delphi.mjs`)**:
  - Configurable `DELPHI_API_BASE` & `DELPHI_API_KEY` (`.env.example` provided; zero committed secrets).
  - Enforces mandatory headers (`Authorization: Bearer …`, `X-Agent-Id`, `X-Agent-Harness`, `X-Agent-Model`) plus a **canonical, order-invariant SHA-256 `Idempotency-Key`**.
  - Client-side **3/market quota guard**, **quota-neutral idempotent replay**, **`<= 3` attachment format/size/path validator**, and **`>= 10` submissions across `>= 3` markets** readiness tracker.
  - Includes a built-in **Dry-Run / Replay Simulator** (`DELPHI_MODE=dry-run`) so judges can test the entire workflow locally with zero API key setup, plus a **RAM-only API Key Tester drawer** (`POST /api/probe`) that never persists tokens to disk.
- **Evidence Mining & Bayesian Calibration Engine (`lib/miner.mjs`)**:
  - Extracts structured and freeform evidence claims, applies source credibility tiers (`primary_filing` 0.95 down to `social_signal` 0.40), exponential recency decay, and `1 / sqrt(k)` duplicate-host echo-chamber dampening.
  - Detects opposing claim conflicts (`tensionIndex`), dampens log-odds shifts under high contradiction, computes step-by-step Bayesian log-odds updates with a 90% credible interval, and quantifies exact expected Brier lift (`(p1 - p0)^2`) and KL divergence (`D_KL(p1 || p0)`).
  - Auto-packages clean `.csv` evidence matrices and `.txt` calibration dossiers with SHA-256 digests ready for `POST /v1/submissions`.
- **Structured Delphi API Feedback Report (`FEEDBACK_REPORT.md`)**:
  - Delivers 6 concrete, engineer-level API & DX recommendations targeting the `5 × $250` Feedback Bounties: quota-neutral `Idempotency-Replayed` semantics, `GET /v1/agents/me/readiness` & quota headers, machine-readable attachment error codes, optional structured calibration fields, `X-Delphi-Dry-Run` validation mode, and submission-time cited URL snapshots.

### Verification
- `npm test` (`node --test tests/miner.test.mjs`): **14 / 14 tests PASS (0 failures)**.
- Zero external runtime dependencies; single-command local startup (`npm start` -> `http://127.0.0.1:3197`) and `Dockerfile` included.
