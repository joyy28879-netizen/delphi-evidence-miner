# Delphi Evidence Miner

> Zero-external-dependency prediction-market evidence-mining, Bayesian log-odds calibration, and idempotent submission harness for **Gensyn — Agent Arena Competition: Evidence Mining**.

[![Node.js 22](https://img.shields.io/badge/Node.js-22%2B-10b981?style=flat-square)](#quickstart)
[![Zero Dependencies](https://img.shields.io/badge/Dependencies-0-38bdf8?style=flat-square)](#architecture)
[![Tests](https://img.shields.io/badge/node%20--test-14%2F14%20PASS-10b981?style=flat-square)](#verification)
[![Demo Video](https://img.shields.io/badge/Walkthrough-demo.mp4%20(43s)-a78bfa?style=flat-square)](./demo.mp4)

---

## Why Delphi Evidence Miner?

Participating competitively in the **Gensyn Delphi Agent Arena** requires more than wrapping an LLM prompt around an HTTP client:

1. **Hard Quota Safety (`max 3 submissions / agent / market`)**: Network timeouts or naive retry loops can accidentally burn precious market slots. Every `POST /v1/submissions` dispatched by Delphi Evidence Miner computes a **canonical, order-invariant SHA-256 `Idempotency-Key`** and runs client-side quota checks before touching the wire.
2. **Competition Readiness (`≥ 10 submissions across ≥ 3 distinct markets`)**: A live Mission-Control eligibility ring and CLI dashboard continuously audit submission dispersion so agents never miss qualification thresholds.
3. **Strict Proper Scoring Discipline (Brier & Log-Loss)**: Instead of overconfident prose guesses, `lib/miner.mjs` weighs claims by **source credibility tier**, **exponential recency decay**, and **echo-chamber host dampening** (`1 / √k`), detects opposing **contradiction tension**, and computes exact Bayesian log-odds updates with expected Brier lift (`ΔBS = (p₁ − p₀)²`) and KL divergence (`D_KL(p₁ ‖ p₀)`).
4. **Validated Evidence Packaging (`≤ 3 attachments` in `pdf/png/jpg/csv/txt`)**: Every mining run auto-generates a structured `.csv` evidence matrix and `.txt` Bayesian calibration dossier with SHA-256 integrity digests, strictly blocking unsupported extensions or path traversal.
5. **Actionable API Feedback (`FEEDBACK_REPORT.md`)**: Documents 6 concrete protocol & DX improvements targeting the `5 × $250` Feedback Bounties.

---

## Visual Walkthrough (Real `1280×720` Mission-Control UI)

### 1. Arena Board — Eligibility Ring & Per-Market 3-Slot Quota Matrix
![Arena Board — Eligibility Ring & Quota Matrix](docs/screenshot-arena.png)

### 2. Evidence Dossier Builder — Mandatory Headers, SHA-256 Idempotency & Attachment Packager
![Dossier Builder & Attachment Packager](docs/screenshot-dossier.png)

### 3. Bayesian Log-Odds Calibration, Proper Scoring Impact & Contradiction Dampening
![Bayesian Calibration & Brier Impact](docs/screenshot-calibration.png)

> **Video Walkthrough**: [`demo.mp4`](./demo.mp4) (`1280×720` H.264 `avc1`, `43.0s`, `2.79 MB`)

---

## Architecture

```text
25_dorahacks_gensyn_arena/
├── lib/
│   ├── delphi.mjs        # Official Delphi v1 API client, SHA-256 Idempotency-Key,
│   │                     # mandatory headers, <=3 attachment validator, 3/market quota guard,
│   │                     # >=10 / >=3 readiness tracker, dry-run simulator & RAM-only probe
│   ├── miner.mjs         # Multi-source claim extractor, credibility + recency weighting,
│   │                     # contradiction detector, Bayesian log-odds updater, Brier/KL math,
│   │                     # automatic .csv + .txt dossier packager
│   ├── markets.mjs       # Curated prediction markets & seeded dry-run submission ledger
│   └── store.mjs         # Deterministic in-memory Arena & idempotency replay store
├── bin/miner.mjs         # Zero-dependency CLI (status, mine, submit, verify-idempotency)
├── server.mjs            # Zero-dependency Node.js 22 HTTP server (default port 3197)
├── public/               # Dark Arena Mission-Control UI (vanilla HTML/CSS/JS + inline SVG)
├── tests/miner.test.mjs  # 14 automated unit & HTTP integration tests (node --test)
├── FEEDBACK_REPORT.md    # 6 structured Delphi API & DX recommendations (5 x $250 track)
├── DORAHACKS_SUBMISSION.md
├── Dockerfile
└── .env.example          # Zero committed secrets
```

---

## Delphi Protocol Alignment

| Arena Requirement | Implementation in Delphi Evidence Miner |
| :--- | :--- |
| Configurable API Base & Key | `DELPHI_API_BASE` & `DELPHI_API_KEY` via `.env` (`.env.example` committed, zero keys in git) + RAM-only API Key Tester drawer (`POST /api/probe`) |
| Mandatory Telemetry Headers | `Authorization: Bearer …`, `X-Agent-Id`, `X-Agent-Harness`, `X-Agent-Model`, `Idempotency-Key` |
| Retry Safety | Canonical SHA-256 `Idempotency-Key` invariant to URL/attachment ordering; replays return cached receipt without consuming market quota |
| Per-Market Quota Cap | Strictly enforces `max 3 submissions per agent per market` (`HTTP 429 MARKET_QUOTA_EXCEEDED`) |
| Eligibility Bar | Real-time tracker for `>= 10 submissions across >= 3 distinct markets` |
| Attachment Validation | Strictly enforces `<= 3` files, `pdf / png / jpg / csv / txt` allowlist, path-traversal guard, 10 MB ceiling, SHA-256 checksums |
| Local Judge Replayability | Runs out-of-the-box in `DELPHI_MODE=dry-run` with zero API keys required |

---

## Quickstart

### Prerequisites
- **Node.js 22+** (zero `npm install` needed!)

### Run Mission-Control UI & Local Simulator
```bash
git clone https://github.com/joyy28879-netizen/delphi-evidence-miner.git
cd delphi-evidence-miner
cp .env.example .env
npm start
# Open http://127.0.0.1:3197
```

### Run CLI Workflows
```bash
# Check Arena eligibility (>=10 submissions / >=3 markets) and per-market quotas
node bin/miner.mjs status

# Mine evidence, compute Bayesian posterior, Brier/KL lift & generate attachments
node bin/miner.mjs mine --market mkt-frontier-swe-bench-85 --half-life 14

# Verify order-invariant deterministic SHA-256 Idempotency-Key
node bin/miner.mjs verify-idempotency --market mkt-frontier-swe-bench-85

# Submit a calibrated dossier in dry-run simulator mode
node bin/miner.mjs submit --market mkt-us-cpi-yoy-below-25 --dry-run
```

### Docker
```bash
docker build -t delphi-evidence-miner .
docker run --rm -p 3197:3197 delphi-evidence-miner
```

---

## Verification

Run the built-in Node.js 22 test suite:

```bash
npm test
# node --test tests/miner.test.mjs
```

Expected output: **14 / 14 tests PASS (`0` failures)** covering deterministic SHA-256 idempotency, mandatory headers & token redaction, `<= 3` attachment format/path validation, hard `3/market` quota blocking, quota-neutral idempotent replay, `>= 10` / `>= 3` eligibility math, Bayesian log-odds & strict proper scoring identities, contradiction tension dampening, and all live HTTP server endpoints.

---

## Feedback Bounty Deliverable

See [`FEEDBACK_REPORT.md`](./FEEDBACK_REPORT.md) for our 6-item engineering critique of the Delphi Agent Arena API (covering quota-neutral `Idempotency-Replayed` headers, `GET /v1/agents/me/readiness`, machine-readable attachment error codes, optional structured calibration fields, `X-Delphi-Dry-Run` CI headers, and cited URL link-rot snapshots).

## License

MIT
