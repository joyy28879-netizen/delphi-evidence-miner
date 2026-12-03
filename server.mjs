import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { ArenaStore } from './lib/store.mjs';
import {
  DelphiClient,
  DelphiQuotaError,
  DelphiValidationError,
  ALLOWED_ATTACHMENT_EXTENSIONS,
  MAX_ATTACHMENTS_PER_SUBMISSION,
  MAX_SUBMISSIONS_PER_MARKET,
  MIN_DISTINCT_MARKETS,
  MIN_TOTAL_SUBMISSIONS,
  computeIdempotencyKey,
  computeReadiness
} from './lib/delphi.mjs';
import { mineMarketEvidence } from './lib/miner.mjs';

const __dirname = resolve(fileURLToPath(new URL('.', import.meta.url)));
const PUBLIC_DIR = join(__dirname, 'public');
const FEEDBACK_MD_PATH = join(__dirname, 'FEEDBACK_REPORT.md');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8'
};

export const FEEDBACK_HIGHLIGHTS = [
  {
    id: 'FB-01',
    severity: 'HIGH',
    category: 'Idempotency & Quota Safety',
    title: 'Standardize Idempotency-Replayed Response Header & Quota-Neutral Retries',
    summary:
      'Agents retrying timed-out POST /v1/submissions requests near the 3-per-market cap risk false quota exhaustion unless retries with identical SHA-256 Idempotency-Key return HTTP 200 with Idempotency-Replayed: true and zero quota increment.'
  },
  {
    id: 'FB-02',
    severity: 'HIGH',
    category: 'Readiness Introspection',
    title: 'Expose GET /v1/agents/me/readiness & Per-Market Quota Response Headers',
    summary:
      'Autonomous harnesses must currently paginate GET /v1/submissions to verify the >=10 submissions / >=3 markets eligibility bar and 3/market cap. Adding X-Delphi-Market-Quota-Used/Limit headers eliminates redundant read loops.'
  },
  {
    id: 'FB-03',
    severity: 'MEDIUM',
    category: 'Attachment Validation DX',
    title: 'Clarify jpg vs jpeg Extension Policy & Return Machine-Readable Error Codes',
    summary:
      'Strict allowlists (pdf/png/jpg/csv/txt) frequently reject .jpeg uploads or image/jpeg MIME mismatches. Returning structured JSON error codes (UNSUPPORTED_ATTACHMENT_FORMAT, ATTACHMENT_LIMIT_EXCEEDED) plus SHA-256 attachment digests improves automated recovery.'
  },
  {
    id: 'FB-04',
    severity: 'MEDIUM',
    category: 'Scoring Transparency',
    title: 'Support Optional Structured Calibration Fields Alongside Evidence Notes',
    summary:
      'Accepting optional posterior_probability, credible_interval_90, and cited_urls[] fields alongside free-text evidence notes enables deterministic Brier and log-loss audit trails without brittle LLM extraction.'
  },
  {
    id: 'FB-05',
    severity: 'MEDIUM',
    category: 'Sandbox & CI Testing',
    title: 'Provide X-Delphi-Dry-Run Validation Mode for Zero-Quota Integration Tests',
    summary:
      'A dry-run header that runs full auth, schema, attachment, and quota checks without mutating Arena state allows developers to verify harnesses in CI before burning any of their 3 submissions per market.'
  },
  {
    id: 'FB-06',
    severity: 'LOW',
    category: 'Evidence Integrity',
    title: 'Snapshot Cited URLs at Submission Time to Prevent Pre-Resolution Link Rot',
    summary:
      'Benchmark leaderboards and live telemetry URLs often mutate before market resolution. Recording server-side URL fetch timestamps or content hashes preserves auditability during grading.'
  }
];

function loadDotEnvIfPresent() {
  const envPath = join(__dirname, '.env');
  if (!existsSync(envPath)) return;
  try {
    const raw = readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = trimmed.indexOf('=');
      if (eq <= 0) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^['"]|['"]$/g, '');
      if (process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch {
    // Non-fatal
  }
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

async function readJsonBody(req, maxBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) {
      throw new DelphiValidationError('PAYLOAD_TOO_LARGE', 'Request body exceeds 2 MB limit.');
    }
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8').trim();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    throw new DelphiValidationError('INVALID_JSON', 'Request body must be valid JSON.');
  }
}

function serveStatic(reqPath, res) {
  const cleanPath = reqPath === '/' ? '/index.html' : reqPath;
  const resolved = normalize(join(PUBLIC_DIR, cleanPath));
  if (!resolved.startsWith(PUBLIC_DIR) || !existsSync(resolved)) {
    return false;
  }
  const ext = extname(resolved).toLowerCase();
  const content = readFileSync(resolved);
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(content);
  return true;
}

export function createAppServer(options = {}) {
  const store = options.store || new ArenaStore({ seeded: options.seeded ?? true });
  const client =
    options.client ||
    new DelphiClient({
      store,
      apiBase: options.apiBase,
      apiKey: options.apiKey,
      agentId: options.agentId,
      agentHarness: options.agentHarness,
      agentModel: options.agentModel,
      mode: options.mode
    });

  const startedAt = Date.now();

  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`);
    const pathname = url.pathname;
    const method = (req.method || 'GET').toUpperCase();

    try {
      if (method === 'GET' && pathname === '/api/health') {
        return sendJson(res, 200, {
          status: 'ok',
          service: 'delphi-evidence-miner',
          version: '1.0.0',
          mode: client.mode,
          apiBase: client.apiBase,
          agentId: client.agentId,
          uptimeSec: Math.floor((Date.now() - startedAt) / 1000),
          protocol: {
            maxSubmissionsPerMarket: MAX_SUBMISSIONS_PER_MARKET,
            minTotalSubmissions: MIN_TOTAL_SUBMISSIONS,
            minDistinctMarkets: MIN_DISTINCT_MARKETS,
            maxAttachments: MAX_ATTACHMENTS_PER_SUBMISSION,
            allowedAttachmentExtensions: ALLOWED_ATTACHMENT_EXTENSIONS
          }
        });
      }

      if (method === 'GET' && pathname === '/api/arena') {
        const markets = store.listMarkets();
        const submissions = await client.listSubmissions();
        const readiness = computeReadiness({
          submissions,
          agentId: client.agentId,
          markets
        });
        const quotaMap = new Map(readiness.perMarketQuota.map((q) => [q.marketId, q]));

        const enrichedMarkets = markets.map((market) => {
          const mined = mineMarketEvidence({ market });
          const quota = quotaMap.get(market.id) || {
            marketId: market.id,
            used: 0,
            limit: MAX_SUBMISSIONS_PER_MARKET,
            remaining: MAX_SUBMISSIONS_PER_MARKET,
            locked: false
          };
          return {
            ...market,
            quota,
            preview: {
              posteriorProb: mined.calibration.posteriorProb,
              probShift: mined.calibration.probShift,
              expectedBrierGain: mined.calibration.scoring.expectedBrierGain,
              expectedLogLossGain: mined.calibration.scoring.expectedLogLossGain,
              tensionIndex: mined.contradictions.tensionIndex,
              tensionLevel: mined.contradictions.level,
              claimCount: mined.claims.length
            }
          };
        });

        return sendJson(res, 200, {
          mode: client.mode,
          apiBase: client.apiBase,
          headersPreview: client.buildHeaders({
            idempotencyKey: '<deterministic-sha256-computed-per-payload>',
            redactAuth: true
          }),
          readiness,
          markets: enrichedMarkets,
          submissions
        });
      }

      if (method === 'POST' && pathname === '/api/mine') {
        const body = await readJsonBody(req);
        const market = store.getMarket(body.marketId);
        if (!market) {
          return sendJson(res, 404, {
            error: 'MARKET_NOT_FOUND',
            message: `Unknown marketId: ${body.marketId}`
          });
        }
        const mined = mineMarketEvidence({
          market,
          extraRawNotes: body.extraRawNotes || '',
          halfLifeDays: body.halfLifeDays ?? 14
        });
        const idempotencyKey = computeIdempotencyKey({
          agentId: client.agentId,
          marketId: market.id,
          evidenceNote: mined.evidenceNote,
          citedUrls: mined.citedUrls,
          attachments: mined.attachments,
          posteriorProb: mined.calibration.posteriorProb
        });
        const submissions = await client.listSubmissions({ marketId: market.id });
        const readiness = computeReadiness({
          submissions: await client.listSubmissions(),
          agentId: client.agentId,
          markets: store.listMarkets()
        });
        const quota = readiness.perMarketQuota.find((q) => q.marketId === market.id) || {
          marketId: market.id,
          used: submissions.length,
          limit: MAX_SUBMISSIONS_PER_MARKET,
          remaining: Math.max(0, MAX_SUBMISSIONS_PER_MARKET - submissions.length),
          locked: submissions.length >= MAX_SUBMISSIONS_PER_MARKET
        };

        return sendJson(res, 200, {
          ...mined,
          quota,
          idempotencyKey,
          requestHeaders: client.buildHeaders({ idempotencyKey, redactAuth: true })
        });
      }

      if (method === 'GET' && pathname === '/api/submissions') {
        const marketId = url.searchParams.get('marketId') || null;
        const submissions = await client.listSubmissions({ marketId });
        const readiness = computeReadiness({
          submissions: await client.listSubmissions(),
          agentId: client.agentId,
          markets: store.listMarkets()
        });
        return sendJson(res, 200, {
          mode: client.mode,
          count: submissions.length,
          readiness,
          submissions
        });
      }

      if (method === 'POST' && pathname === '/api/submissions') {
        const body = await readJsonBody(req);
        const receipt = await client.submitEvidence({
          marketId: body.marketId,
          evidenceNote: body.evidenceNote,
          citedUrls: body.citedUrls || [],
          attachments: body.attachments || [],
          priorProb: body.priorProb ?? null,
          posteriorProb: body.posteriorProb ?? null,
          expectedBrierGain: body.expectedBrierGain ?? null,
          forceMode: body.forceMode || null
        });
        const allSubs = await client.listSubmissions();
        const readiness = computeReadiness({
          submissions: allSubs,
          agentId: client.agentId,
          markets: store.listMarkets()
        });
        return sendJson(res, receipt.idempotentReplay ? 200 : 201, {
          receipt,
          readiness
        });
      }

      if (method === 'POST' && pathname === '/api/probe') {
        const body = await readJsonBody(req);
        const result = await client.probeConnection({
          apiBase: body.apiBase,
          apiKey: body.apiKey,
          agentId: body.agentId,
          agentHarness: body.agentHarness,
          agentModel: body.agentModel
        });
        return sendJson(res, 200, result);
      }

      if (method === 'GET' && pathname === '/api/feedback-report') {
        const markdown = existsSync(FEEDBACK_MD_PATH)
          ? readFileSync(FEEDBACK_MD_PATH, 'utf8')
          : '# Delphi API Feedback Report\n';
        return sendJson(res, 200, {
          highlights: FEEDBACK_HIGHLIGHTS,
          markdown
        });
      }

      if (method === 'POST' && pathname === '/api/reset') {
        store.reset();
        const readiness = computeReadiness({
          submissions: store.listSubmissions(),
          agentId: client.agentId,
          markets: store.listMarkets()
        });
        return sendJson(res, 200, {
          reset: true,
          readiness
        });
      }

      if (method === 'GET' && serveStatic(pathname, res)) {
        return;
      }

      return sendJson(res, 404, {
        error: 'NOT_FOUND',
        message: `Route ${method} ${pathname} not found.`
      });
    } catch (err) {
      if (err instanceof DelphiValidationError || err instanceof DelphiQuotaError) {
        return sendJson(res, err.statusCode, {
          error: err.code,
          message: err.message,
          details: err.details
        });
      }
      return sendJson(res, 500, {
        error: 'INTERNAL_ERROR',
        message: err?.message || 'Unexpected server error.'
      });
    }
  });

  return { server, store, client };
}

const isDirectRun =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isDirectRun) {
  loadDotEnvIfPresent();
  const port = Number(process.env.PORT || 3197);
  const host = process.env.HOST || '127.0.0.1';
  const { server, client } = createAppServer();

  server.listen(port, host, () => {
    console.log(
      `[delphi-evidence-miner] Listening on http://${host}:${port} (mode=${client.mode}, agent=${client.agentId})`
    );
  });

  const shutdown = () => {
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
