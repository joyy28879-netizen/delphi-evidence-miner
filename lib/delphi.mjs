import { createHash, randomBytes } from 'node:crypto';

export const ALLOWED_ATTACHMENT_EXTENSIONS = Object.freeze(['pdf', 'png', 'jpg', 'csv', 'txt']);
export const MAX_ATTACHMENTS_PER_SUBMISSION = 3;
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_SUBMISSIONS_PER_MARKET = 3;
export const MIN_TOTAL_SUBMISSIONS = 10;
export const MIN_DISTINCT_MARKETS = 3;

export class DelphiValidationError extends Error {
  constructor(code, message, details = {}) {
    super(message);
    this.name = 'DelphiValidationError';
    this.code = code;
    this.statusCode = 400;
    this.details = details;
  }
}

export class DelphiQuotaError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = 'DelphiQuotaError';
    this.code = 'MARKET_QUOTA_EXCEEDED';
    this.statusCode = 429;
    this.details = details;
  }
}

export function redactSecret(secret) {
  if (!secret || typeof secret !== 'string') return '(unset — dry-run mode)';
  const trimmed = secret.trim();
  if (trimmed.length <= 6) return '****';
  return `${trimmed.slice(0, 3)}••••${trimmed.slice(-4)}`;
}

export function canonicalizeForHash(value) {
  if (Array.isArray(value)) {
    return `[${value.map((v) => canonicalizeForHash(v)).join(',')}]`;
  }
  if (value && typeof value === 'object') {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalizeForHash(value[k])}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

/**
 * Computes a deterministic SHA-256 Idempotency-Key for safe POST /v1/submissions retries.
 * Identical logical submissions always yield the exact same 64-char hex digest.
 */
export function computeIdempotencyKey({
  agentId,
  marketId,
  evidenceNote,
  citedUrls = [],
  attachments = [],
  posteriorProb = null
}) {
  const normalizedUrls = [...new Set((citedUrls || []).map((u) => String(u).trim()).filter(Boolean))].sort();
  const normalizedAttachments = (attachments || [])
    .map((att) => {
      const contentHash =
        att.sha256 ||
        createHash('sha256')
          .update(String(att.content ?? ''))
          .digest('hex');
      return {
        filename: String(att.filename || '').trim().toLowerCase(),
        sha256: contentHash
      };
    })
    .sort((a, b) => a.filename.localeCompare(b.filename));

  const canonical = canonicalizeForHash({
    agentId: String(agentId || '').trim(),
    marketId: String(marketId || '').trim(),
    evidenceNote: String(evidenceNote || '').trim(),
    citedUrls: normalizedUrls,
    attachments: normalizedAttachments,
    posteriorProb: posteriorProb == null ? null : Number(Number(posteriorProb).toFixed(4))
  });

  return createHash('sha256').update(canonical).digest('hex');
}

export function validateAttachments(attachments = []) {
  if (!Array.isArray(attachments)) {
    throw new DelphiValidationError('INVALID_ATTACHMENTS', 'Attachments must be an array.');
  }
  if (attachments.length > MAX_ATTACHMENTS_PER_SUBMISSION) {
    throw new DelphiValidationError(
      'ATTACHMENT_LIMIT_EXCEEDED',
      `Delphi Arena allows at most ${MAX_ATTACHMENTS_PER_SUBMISSION} attachments per submission (received ${attachments.length}).`,
      { max: MAX_ATTACHMENTS_PER_SUBMISSION, received: attachments.length }
    );
  }

  return attachments.map((att, idx) => {
    const filename = String(att?.filename || '').trim();
    if (!filename) {
      throw new DelphiValidationError(
        'ATTACHMENT_MISSING_NAME',
        `Attachment #${idx + 1} is missing a filename.`
      );
    }
    if (filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
      throw new DelphiValidationError(
        'ATTACHMENT_INVALID_PATH',
        `Attachment "${filename}" must be a single-segment filename without path separators.`
      );
    }
    const dotIdx = filename.lastIndexOf('.');
    const ext = dotIdx > 0 ? filename.slice(dotIdx + 1).toLowerCase() : '';
    if (!ALLOWED_ATTACHMENT_EXTENSIONS.includes(ext)) {
      throw new DelphiValidationError(
        'UNSUPPORTED_ATTACHMENT_FORMAT',
        `Attachment "${filename}" has unsupported extension ".${ext || 'none'}". Allowed formats: ${ALLOWED_ATTACHMENT_EXTENSIONS.join(', ')}.`,
        { filename, extension: ext, allowed: ALLOWED_ATTACHMENT_EXTENSIONS }
      );
    }

    const content = att.content != null ? String(att.content) : '';
    const sizeBytes = Number(att.sizeBytes ?? Buffer.byteLength(content, 'utf8'));
    if (sizeBytes > MAX_ATTACHMENT_BYTES) {
      throw new DelphiValidationError(
        'ATTACHMENT_TOO_LARGE',
        `Attachment "${filename}" exceeds 10 MB limit (${sizeBytes} bytes).`,
        { filename, sizeBytes, maxBytes: MAX_ATTACHMENT_BYTES }
      );
    }

    const sha256 = att.sha256 || createHash('sha256').update(content).digest('hex');
    return {
      filename,
      extension: ext,
      contentType: att.contentType || extensionToMime(ext),
      sizeBytes,
      sha256,
      content
    };
  });
}

export function extensionToMime(ext) {
  switch (String(ext).toLowerCase()) {
    case 'pdf':
      return 'application/pdf';
    case 'png':
      return 'image/png';
    case 'jpg':
      return 'image/jpeg';
    case 'csv':
      return 'text/csv';
    case 'txt':
      return 'text/plain';
    default:
      return 'application/octet-stream';
  }
}

export function checkMarketQuota({ submissions = [], agentId, marketId }) {
  const matching = submissions.filter(
    (s) => s.marketId === marketId && (!agentId || s.agentId === agentId)
  );
  const used = matching.length;
  const remaining = Math.max(0, MAX_SUBMISSIONS_PER_MARKET - used);
  return {
    marketId,
    used,
    limit: MAX_SUBMISSIONS_PER_MARKET,
    remaining,
    allowed: used < MAX_SUBMISSIONS_PER_MARKET
  };
}

export function computeReadiness({ submissions = [], agentId = null, markets = [] }) {
  const scoped = agentId ? submissions.filter((s) => s.agentId === agentId) : submissions;
  const byMarket = new Map();
  for (const m of markets) {
    byMarket.set(m.id, 0);
  }
  for (const sub of scoped) {
    byMarket.set(sub.marketId, (byMarket.get(sub.marketId) || 0) + 1);
  }

  const totalSubmissions = scoped.length;
  const activeMarkets = [...byMarket.entries()].filter(([, count]) => count > 0).map(([id]) => id);
  const distinctMarkets = activeMarkets.length;

  const submissionProgress = Math.min(1, totalSubmissions / MIN_TOTAL_SUBMISSIONS);
  const marketProgress = Math.min(1, distinctMarkets / MIN_DISTINCT_MARKETS);
  const overallProgress = Number((((submissionProgress * 0.65) + (marketProgress * 0.35)) * 100).toFixed(1));

  const perMarketQuota = [...byMarket.entries()].map(([marketId, used]) => ({
    marketId,
    used,
    limit: MAX_SUBMISSIONS_PER_MARKET,
    remaining: Math.max(0, MAX_SUBMISSIONS_PER_MARKET - used),
    locked: used >= MAX_SUBMISSIONS_PER_MARKET
  }));

  return {
    eligible: totalSubmissions >= MIN_TOTAL_SUBMISSIONS && distinctMarkets >= MIN_DISTINCT_MARKETS,
    totalSubmissions,
    minTotalSubmissions: MIN_TOTAL_SUBMISSIONS,
    remainingSubmissionsNeeded: Math.max(0, MIN_TOTAL_SUBMISSIONS - totalSubmissions),
    distinctMarkets,
    minDistinctMarkets: MIN_DISTINCT_MARKETS,
    remainingMarketsNeeded: Math.max(0, MIN_DISTINCT_MARKETS - distinctMarkets),
    overallProgressPct: overallProgress,
    perMarketQuota
  };
}

export class DelphiClient {
  constructor(options = {}) {
    this.apiBase = (options.apiBase || process.env.DELPHI_API_BASE || 'https://api.delphi.gensyn.ai').replace(/\/+$/, '');
    this.apiKey = options.apiKey ?? process.env.DELPHI_API_KEY ?? '';
    this.agentId = options.agentId || process.env.DELPHI_AGENT_ID || 'delphi-evidence-miner-v1';
    this.agentHarness =
      options.agentHarness || process.env.DELPHI_AGENT_HARNESS || 'delphi-evidence-miner/1.0.0-node22';
    this.agentModel =
      options.agentModel || process.env.DELPHI_AGENT_MODEL || 'bayesian-logodds-miner-v1';
    this.mode = options.mode || process.env.DELPHI_MODE || (this.apiKey ? 'live' : 'dry-run');
    this.store = options.store;
    this.fetchImpl = options.fetchImpl || globalThis.fetch;
  }

  buildHeaders({ idempotencyKey = null, apiKeyOverride = null, redactAuth = false } = {}) {
    const token = apiKeyOverride ?? this.apiKey;
    const headers = {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'X-Agent-Id': this.agentId,
      'X-Agent-Harness': this.agentHarness,
      'X-Agent-Model': this.agentModel,
      Authorization: redactAuth
        ? `Bearer ${redactSecret(token)}`
        : `Bearer ${token || 'dry-run-simulated-token'}`
    };
    if (idempotencyKey) {
      headers['Idempotency-Key'] = idempotencyKey;
    }
    return headers;
  }

  async listSubmissions({ marketId = null } = {}) {
    if (this.mode === 'live' && this.apiKey) {
      const qs = marketId ? `?market_id=${encodeURIComponent(marketId)}` : '';
      const res = await this.fetchImpl(`${this.apiBase}/v1/submissions${qs}`, {
        method: 'GET',
        headers: this.buildHeaders()
      });
      if (!res.ok) {
        const text = await res.text().catch(() => '');
        throw new Error(`Delphi GET /v1/submissions failed (${res.status}): ${text.slice(0, 240)}`);
      }
      const data = await res.json();
      return Array.isArray(data) ? data : data.submissions || [];
    }

    const all = this.store ? this.store.listSubmissions() : [];
    return marketId ? all.filter((s) => s.marketId === marketId) : all;
  }

  async submitEvidence({
    marketId,
    evidenceNote,
    citedUrls = [],
    attachments = [],
    priorProb = null,
    posteriorProb = null,
    expectedBrierGain = null,
    forceMode = null
  }) {
    if (!marketId || typeof marketId !== 'string') {
      throw new DelphiValidationError('MISSING_MARKET_ID', 'A valid marketId is required.');
    }
    const cleanNote = String(evidenceNote || '').trim();
    if (cleanNote.length < 20) {
      throw new DelphiValidationError(
        'EVIDENCE_NOTE_TOO_SHORT',
        'Evidence note must contain at least 20 characters of substantive analysis.'
      );
    }

    const cleanUrls = [...new Set((citedUrls || []).map((u) => String(u).trim()).filter(Boolean))];
    for (const u of cleanUrls) {
      if (!/^https?:\/\/.+/i.test(u)) {
        throw new DelphiValidationError('INVALID_CITED_URL', `Invalid cited URL: "${u}". Must start with http:// or https://.`);
      }
    }

    const validatedAttachments = validateAttachments(attachments);

    const idempotencyKey = computeIdempotencyKey({
      agentId: this.agentId,
      marketId,
      evidenceNote: cleanNote,
      citedUrls: cleanUrls,
      attachments: validatedAttachments,
      posteriorProb
    });

    const activeMode = forceMode || this.mode;

    // 1. Check idempotent replay first — retrying the same payload must NEVER consume extra quota!
    if (activeMode !== 'live' && this.store) {
      const existing = this.store.getByIdempotencyKey(idempotencyKey);
      if (existing) {
        return {
          ...existing,
          idempotentReplay: true,
          status: 'REPLAY_CACHED',
          requestHeaders: this.buildHeaders({ idempotencyKey, redactAuth: true })
        };
      }
    }

    // 2. Enforce max 3 submissions per agent per market quota strictly
    const currentSubmissions = await this.listSubmissions({ marketId });
    const quota = checkMarketQuota({
      submissions: currentSubmissions,
      agentId: this.agentId,
      marketId
    });
    if (!quota.allowed) {
      throw new DelphiQuotaError(
        `Market "${marketId}" has reached the hard Delphi Arena limit of ${quota.limit} submissions per agent (${quota.used}/${quota.limit}). Choose another market or replay an existing Idempotency-Key.`,
        quota
      );
    }

    const wirePayload = {
      market_id: marketId,
      evidence_note: cleanNote,
      cited_urls: cleanUrls,
      predicted_probability: posteriorProb,
      attachments: validatedAttachments.map((a) => ({
        filename: a.filename,
        content_type: a.contentType,
        size_bytes: a.sizeBytes,
        sha256: a.sha256,
        content_base64: Buffer.from(a.content || '', 'utf8').toString('base64')
      }))
    };

    if (activeMode === 'live' && this.apiKey) {
      const res = await this.fetchImpl(`${this.apiBase}/v1/submissions`, {
        method: 'POST',
        headers: this.buildHeaders({ idempotencyKey }),
        body: JSON.stringify(wirePayload)
      });
      const bodyText = await res.text().catch(() => '');
      let parsed = {};
      try {
        parsed = bodyText ? JSON.parse(bodyText) : {};
      } catch {
        parsed = { raw: bodyText };
      }
      if (!res.ok) {
        throw new Error(`Delphi POST /v1/submissions failed (${res.status}): ${bodyText.slice(0, 260)}`);
      }
      return {
        submissionId: parsed.id || parsed.submission_id || `sub_live_${randomBytes(4).toString('hex')}`,
        marketId,
        agentId: this.agentId,
        createdAt: parsed.created_at || new Date().toISOString(),
        priorProb,
        posteriorProb,
        expectedBrierGain,
        evidenceNote: cleanNote,
        citedUrls: cleanUrls,
        attachments: validatedAttachments.map(({ filename, extension, sizeBytes, sha256 }) => ({
          filename,
          extension,
          sizeBytes,
          sha256
        })),
        idempotencyKey,
        idempotentReplay: res.headers.get('idempotency-replayed') === 'true',
        status: 'COMMITTED_LIVE',
        mode: 'live',
        requestHeaders: this.buildHeaders({ idempotencyKey, redactAuth: true }),
        remoteResponse: parsed
      };
    }

    // Dry-run / local simulator commit
    const record = {
      submissionId: `sub_sim_${randomBytes(4).toString('hex')}`,
      marketId,
      agentId: this.agentId,
      createdAt: new Date().toISOString(),
      priorProb,
      posteriorProb,
      expectedBrierGain,
      evidenceNote: cleanNote,
      citedUrls: cleanUrls,
      attachments: validatedAttachments.map(({ filename, extension, sizeBytes, sha256 }) => ({
        filename,
        extension,
        sizeBytes,
        sha256
      })),
      idempotencyKey,
      idempotentReplay: false,
      status: 'COMMITTED',
      mode: 'dry-run'
    };

    if (this.store) {
      this.store.addSubmission(record);
    }

    return {
      ...record,
      requestHeaders: this.buildHeaders({ idempotencyKey, redactAuth: true }),
      wirePayloadPreview: {
        ...wirePayload,
        attachments: wirePayload.attachments.map((a) => ({
          filename: a.filename,
          content_type: a.content_type,
          size_bytes: a.size_bytes,
          sha256: a.sha256,
          content_base64: `${a.content_base64.slice(0, 32)}…`
        }))
      }
    };
  }

  /**
   * RAM-only live API Key probe: validates endpoint reachability & header acceptance
   * without ever persisting the supplied key to disk, process.env, or logs.
   */
  async probeConnection({ apiBase, apiKey, agentId, agentHarness, agentModel } = {}) {
    const targetBase = String(apiBase || this.apiBase).trim().replace(/\/+$/, '');
    if (!/^https?:\/\/.+/i.test(targetBase)) {
      throw new DelphiValidationError('INVALID_API_BASE', 'API Base URL must start with http:// or https://.');
    }

    const tempHeaders = {
      Accept: 'application/json',
      'X-Agent-Id': String(agentId || this.agentId).trim(),
      'X-Agent-Harness': String(agentHarness || this.agentHarness).trim(),
      'X-Agent-Model': String(agentModel || this.agentModel).trim(),
      Authorization: `Bearer ${String(apiKey || '').trim()}`
    };

    const redactedHeaders = {
      ...tempHeaders,
      Authorization: `Bearer ${redactSecret(apiKey)}`
    };

    if (!apiKey || !String(apiKey).trim()) {
      return {
        ok: false,
        mode: 'ram-only-probe',
        persisted: false,
        target: `${targetBase}/v1/submissions`,
        statusCode: 0,
        latencyMs: 0,
        message: 'No API key provided. Enter a Delphi Arena Bearer token to test live auth, or continue using Dry-Run Simulator mode.',
        sentHeaders: redactedHeaders
      };
    }

    const started = Date.now();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    try {
      const res = await this.fetchImpl(`${targetBase}/v1/submissions?limit=1`, {
        method: 'GET',
        headers: tempHeaders,
        signal: controller.signal
      });
      const latencyMs = Date.now() - started;
      const snippet = (await res.text().catch(() => '')).slice(0, 180);
      return {
        ok: res.ok,
        mode: 'ram-only-probe',
        persisted: false,
        target: `${targetBase}/v1/submissions?limit=1`,
        statusCode: res.status,
        latencyMs,
        message: res.ok
          ? `Authenticated successfully (HTTP ${res.status}) in ${latencyMs}ms.`
          : `Endpoint reachable but returned HTTP ${res.status}. Check token scope or Arena registration.`,
        responseSnippet: snippet,
        sentHeaders: redactedHeaders
      };
    } catch (err) {
      const latencyMs = Date.now() - started;
      return {
        ok: false,
        mode: 'ram-only-probe',
        persisted: false,
        target: `${targetBase}/v1/submissions?limit=1`,
        statusCode: 0,
        latencyMs,
        message: `Network probe did not reach live host (${err.name === 'AbortError' ? 'timeout after 6s' : err.message}). Safe to keep testing in Dry-Run Simulator mode.`,
        sentHeaders: redactedHeaders
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}
