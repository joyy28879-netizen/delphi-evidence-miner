import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { ArenaStore } from '../lib/store.mjs';
import {
  DelphiClient,
  DelphiQuotaError,
  DelphiValidationError,
  computeIdempotencyKey,
  validateAttachments,
  checkMarketQuota,
  computeReadiness,
  redactSecret
} from '../lib/delphi.mjs';
import {
  extractClaims,
  detectContradictions,
  calibratePosterior,
  computeRecencyWeight,
  mineMarketEvidence
} from '../lib/miner.mjs';
import { createAppServer } from '../server.mjs';

describe('Delphi Protocol & Validation Guardrails', () => {
  it('computes deterministic SHA-256 Idempotency-Key invariant to URL & attachment order', () => {
    const base = {
      agentId: 'delphi-evidence-miner-v1',
      marketId: 'mkt-frontier-swe-bench-85',
      evidenceNote: 'Verified SWE-bench harness rules and arXiv test-time compute findings.',
      citedUrls: ['https://arxiv.org/abs/2611.18422', 'https://www.swebench.com/verified'],
      attachments: [
        { filename: 'matrix.csv', content: 'a,b\n1,2\n' },
        { filename: 'dossier.txt', content: 'Bayesian calibration report' }
      ],
      posteriorProb: 0.425
    };

    const reordered = {
      ...base,
      citedUrls: [...base.citedUrls].reverse(),
      attachments: [...base.attachments].reverse()
    };

    const keyA = computeIdempotencyKey(base);
    const keyB = computeIdempotencyKey(reordered);
    const keyChanged = computeIdempotencyKey({ ...base, posteriorProb: 0.51 });

    assert.match(keyA, /^[a-f0-9]{64}$/);
    assert.equal(keyA, keyB, 'Reordered arrays must produce identical SHA-256 key');
    assert.notEqual(keyA, keyChanged, 'Changed posterior must produce distinct SHA-256 key');
  });

  it('builds mandatory Delphi telemetry headers and redacts Authorization tokens', () => {
    const client = new DelphiClient({
      apiKey: 'delphi_live_secret_token_9876',
      agentId: 'agent-alpha',
      agentHarness: 'harness-v2',
      agentModel: 'bayes-v2'
    });

    const liveHeaders = client.buildHeaders({ idempotencyKey: 'abc123' });
    assert.equal(liveHeaders['X-Agent-Id'], 'agent-alpha');
    assert.equal(liveHeaders['X-Agent-Harness'], 'harness-v2');
    assert.equal(liveHeaders['X-Agent-Model'], 'bayes-v2');
    assert.equal(liveHeaders['Idempotency-Key'], 'abc123');
    assert.equal(liveHeaders.Authorization, 'Bearer delphi_live_secret_token_9876');

    const redacted = client.buildHeaders({ idempotencyKey: 'abc123', redactAuth: true });
    assert.equal(redacted.Authorization.includes('secret_token'), false);
    assert.match(redactSecret('delphi_live_secret_token_9876'), /^del••••9876$/);
  });

  it('accepts up to 3 valid attachments (pdf/png/jpg/csv/txt) and rejects > 3', () => {
    const valid = validateAttachments([
      { filename: 'evidence.csv', content: 'col1,col2\n1,2' },
      { filename: 'summary.txt', content: 'summary' },
      { filename: 'chart.png', content: 'PNGDATA' }
    ]);
    assert.equal(valid.length, 3);
    assert.equal(valid[0].contentType, 'text/csv');
    assert.match(valid[0].sha256, /^[a-f0-9]{64}$/);

    assert.throws(
      () =>
        validateAttachments([
          { filename: 'a.pdf', content: '1' },
          { filename: 'b.png', content: '2' },
          { filename: 'c.jpg', content: '3' },
          { filename: 'd.txt', content: '4' }
        ]),
      (err) => err instanceof DelphiValidationError && err.code === 'ATTACHMENT_LIMIT_EXCEEDED'
    );
  });

  it('rejects unsupported attachment extensions and path-traversal filenames', () => {
    assert.throws(
      () => validateAttachments([{ filename: 'payload.exe', content: 'MZ' }]),
      (err) => err instanceof DelphiValidationError && err.code === 'UNSUPPORTED_ATTACHMENT_FORMAT'
    );
    assert.throws(
      () => validateAttachments([{ filename: 'data.json', content: '{}' }]),
      (err) => err instanceof DelphiValidationError && err.code === 'UNSUPPORTED_ATTACHMENT_FORMAT'
    );
    assert.throws(
      () => validateAttachments([{ filename: '../etc/passwd.txt', content: 'x' }]),
      (err) => err instanceof DelphiValidationError && err.code === 'ATTACHMENT_INVALID_PATH'
    );
  });

  it('enforces hard max-3 submissions per agent per market quota', async () => {
    const store = new ArenaStore({ seeded: false });
    const client = new DelphiClient({ store, mode: 'dry-run' });

    for (let i = 1; i <= 3; i += 1) {
      const receipt = await client.submitEvidence({
        marketId: 'mkt-us-cpi-yoy-below-25',
        evidenceNote: `Distinct macro evidence dossier revision #${i} citing BLS and Cleveland Fed nowcasts.`,
        citedUrls: ['https://www.bls.gov/cpi/'],
        attachments: [{ filename: `note-${i}.txt`, content: `Revision ${i}` }],
        posteriorProb: 0.5 + i * 0.02
      });
      assert.equal(receipt.status, 'COMMITTED');
      assert.equal(receipt.idempotentReplay, false);
    }

    const quota = checkMarketQuota({
      submissions: store.listSubmissions(),
      agentId: client.agentId,
      marketId: 'mkt-us-cpi-yoy-below-25'
    });
    assert.equal(quota.used, 3);
    assert.equal(quota.allowed, false);

    await assert.rejects(
      () =>
        client.submitEvidence({
          marketId: 'mkt-us-cpi-yoy-below-25',
          evidenceNote: 'Fourth distinct dossier that must be rejected by the 3-per-market quota guard.',
          citedUrls: ['https://www.bls.gov/cpi/'],
          attachments: [{ filename: 'note-4.txt', content: 'Revision 4' }],
          posteriorProb: 0.6
        }),
      (err) => err instanceof DelphiQuotaError && err.code === 'MARKET_QUOTA_EXCEEDED'
    );
  });

  it('replays identical Idempotency-Key without consuming extra quota even on a 3/3 locked market', async () => {
    const store = new ArenaStore({ seeded: false });
    const client = new DelphiClient({ store, mode: 'dry-run' });
    const payload = {
      marketId: 'mkt-eth-pectra-blob-target',
      evidenceNote: 'Ethereum AllCoreDevs BPO blob parameter update confirmed for Dec 10 activation.',
      citedUrls: ['https://github.com/ethereum/pm/issues/1290'],
      attachments: [{ filename: 'blob-audit.csv', content: 'metric,val\nblobs,9.2\n' }],
      posteriorProb: 0.52
    };

    const first = await client.submitEvidence(payload);
    // Fill remaining 2 slots with different submissions
    await client.submitEvidence({ ...payload, evidenceNote: 'Second distinct update on L2 blob compression metrics.' });
    await client.submitEvidence({ ...payload, evidenceNote: 'Third distinct update on sequencer batch cadence post EIP-7691.' });

    assert.equal(store.listSubmissions().length, 3);

    // Retry first payload — must replay cleanly without quota error or incrementing count
    const replayed = await client.submitEvidence(payload);
    assert.equal(replayed.idempotentReplay, true);
    assert.equal(replayed.status, 'REPLAY_CACHED');
    assert.equal(replayed.submissionId, first.submissionId);
    assert.equal(store.listSubmissions().length, 3);
  });

  it('tracks >= 10 submissions across >= 3 distinct markets eligibility accurately', () => {
    const markets = [
      { id: 'm1' },
      { id: 'm2' },
      { id: 'm3' },
      { id: 'm4' }
    ];

    // 9 submissions across 3 markets -> NOT eligible yet
    const nineSubs = [
      ...Array(3).fill({ agentId: 'a1', marketId: 'm1' }),
      ...Array(3).fill({ agentId: 'a1', marketId: 'm2' }),
      ...Array(3).fill({ agentId: 'a1', marketId: 'm3' })
    ];
    const r9 = computeReadiness({ submissions: nineSubs, agentId: 'a1', markets });
    assert.equal(r9.eligible, false);
    assert.equal(r9.remainingSubmissionsNeeded, 1);
    assert.equal(r9.distinctMarkets, 3);

    // 10 submissions across only 2 markets -> NOT eligible
    const twoMarketSubs = [
      ...Array(5).fill({ agentId: 'a1', marketId: 'm1' }),
      ...Array(5).fill({ agentId: 'a1', marketId: 'm2' })
    ];
    const r2m = computeReadiness({ submissions: twoMarketSubs, agentId: 'a1', markets });
    assert.equal(r2m.eligible, false);
    assert.equal(r2m.remainingMarketsNeeded, 1);

    // 10 submissions across 4 markets -> ELIGIBLE
    const tenSubs = [...nineSubs, { agentId: 'a1', marketId: 'm4' }];
    const r10 = computeReadiness({ submissions: tenSubs, agentId: 'a1', markets });
    assert.equal(r10.eligible, true);
    assert.equal(r10.totalSubmissions, 10);
    assert.equal(r10.distinctMarkets, 4);
    assert.equal(r10.overallProgressPct, 100);
  });
});

describe('Evidence Mining & Bayesian Calibration Engine', () => {
  it('computes exact Bayesian log-odds shift and proper Brier/KL scoring identities', () => {
    const claims = extractClaims({
      sources: [
        {
          id: 'c1',
          title: 'Primary SEC Filing Confirms Milestone',
          url: 'https://www.sec.gov/filing-1',
          sourceType: 'primary_filing',
          publishedDaysAgo: 1,
          direction: 1,
          strength: 0.85,
          excerpt: 'Official filing confirms 100% completion.'
        }
      ]
    });

    const cal = calibratePosterior({ priorProb: 0.5, claims, tensionIndex: 0 });
    assert.ok(cal.posteriorProb > 0.5, 'Supporting claim must raise posterior above prior');
    assert.ok(cal.totalLogOddsShift > 0);

    // Exact strict proper scoring rule identity: E_p1[BS(p0) - BS(p1)] === (p1 - p0)^2
    const expectedIdentity = Number(((cal.posteriorProb - cal.priorProb) ** 2).toFixed(5));
    assert.equal(cal.scoring.expectedBrierGain, expectedIdentity);
    assert.ok(cal.scoring.expectedLogLossGain > 0, 'KL divergence must be positive for non-zero shift');
    assert.ok(cal.credibleInterval90[0] < cal.posteriorProb && cal.posteriorProb < cal.credibleInterval90[1]);
  });

  it('weights fresh primary filings higher than stale social posts and dampens echo-chamber hosts', () => {
    assert.ok(computeRecencyWeight(1, 14) > computeRecencyWeight(28, 14));
    assert.equal(computeRecencyWeight(365, 14), 0.2, 'Recency weight should clamp at 0.2 floor');

    const claims = extractClaims({
      sources: [
        {
          id: 'primary-fresh',
          title: 'BLS Release',
          url: 'https://www.bls.gov/cpi/release',
          publishedDaysAgo: 1,
          direction: 1,
          strength: 0.75
        },
        {
          id: 'social-stale',
          title: 'Old Tweet',
          url: 'https://x.com/user/status/1',
          publishedDaysAgo: 25,
          direction: 1,
          strength: 0.75
        },
        {
          id: 'dup-1',
          title: 'Same Host Post 1',
          url: 'https://reuters.com/article-1',
          publishedDaysAgo: 2,
          direction: 1,
          strength: 0.7
        },
        {
          id: 'dup-2',
          title: 'Same Host Post 2',
          url: 'https://reuters.com/article-2',
          publishedDaysAgo: 2,
          direction: 1,
          strength: 0.7
        }
      ]
    });

    const primary = claims.find((c) => c.id === 'primary-fresh');
    const social = claims.find((c) => c.id === 'social-stale');
    const dup = claims.find((c) => c.id === 'dup-1');

    assert.equal(primary.sourceType, 'primary_filing');
    assert.equal(social.sourceType, 'social_signal');
    assert.ok(primary.effectiveWeight > social.effectiveWeight * 3);
    assert.ok(dup.hostDampening < 0.75, 'Duplicate host claims must apply 1/sqrt(k) dampening');
  });

  it('detects opposing evidence contradictions and dampens posterior shift', () => {
    const opposingClaims = extractClaims({
      sources: [
        {
          id: 'pos',
          title: 'Benchmark Leaderboard Hits 85% Open Weights Score',
          url: 'https://www.swebench.com/a',
          sourceType: 'benchmark_leaderboard',
          publishedDaysAgo: 1,
          direction: 1,
          strength: 0.8,
          excerpt: 'Open weights model scored 85% on benchmark leaderboard.'
        },
        {
          id: 'neg',
          title: 'Benchmark Leaderboard Maintainers Disqualify Score',
          url: 'https://github.com/princeton-nlp/SWE-bench/issues/1',
          sourceType: 'official_telemetry',
          publishedDaysAgo: 1,
          direction: -1,
          strength: 0.78,
          excerpt: 'Maintainers audit disqualifies unconstrained benchmark score.'
        }
      ]
    });

    const contradictions = detectContradictions(opposingClaims);
    assert.equal(contradictions.level, 'HIGH');
    assert.ok(contradictions.tensionIndex >= 0.8);
    assert.ok(contradictions.conflictPairs.length >= 1);

    const undampened = calibratePosterior({ priorProb: 0.5, claims: [opposingClaims[0]], tensionIndex: 0 });
    const dampened = calibratePosterior({ priorProb: 0.5, claims: [opposingClaims[0]], tensionIndex: contradictions.tensionIndex });
    assert.ok(dampened.totalLogOddsShift < undampened.totalLogOddsShift);
  });

  it('mines full market evidence, parses freeform notes, and generates valid CSV + TXT attachments', () => {
    const store = new ArenaStore({ seeded: true });
    const market = store.getMarket('mkt-frontier-swe-bench-85');
    const mined = mineMarketEvidence({
      market,
      extraRawNotes: '[+] Official leaderboard update confirms 85.4% open-weights pass https://www.swebench.com/live-dec',
      halfLifeDays: 10
    });

    assert.equal(mined.claims.length, market.rawSources.length + 1);
    assert.equal(mined.attachments.length, 2);
    assert.equal(mined.attachments[0].extension, 'csv');
    assert.equal(mined.attachments[1].extension, 'txt');
    assert.ok(mined.attachments[0].content.includes('claim_id,polarity,source_type'));
    assert.ok(mined.attachments[1].content.includes('BAYESIAN PROBABILITY CALIBRATION'));

    const validated = validateAttachments(mined.attachments);
    assert.equal(validated.length, 2);
  });
});

describe('Zero-Dep HTTP Mission-Control Server Endpoints', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = createAppServer({ seeded: true, mode: 'dry-run' });
    server = app.server;
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
  });

  it('serves /api/health, /api/arena, /api/feedback-report, and static UI HTML', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, 'ok');
    assert.equal(health.protocol.maxSubmissionsPerMarket, 3);
    assert.equal(health.protocol.minTotalSubmissions, 10);

    const arenaRes = await fetch(`${baseUrl}/api/arena`);
    assert.equal(arenaRes.status, 200);
    const arena = await arenaRes.json();
    assert.equal(arena.markets.length, 5);
    assert.equal(arena.readiness.eligible, true);
    assert.equal(arena.readiness.totalSubmissions, 10);

    const fbRes = await fetch(`${baseUrl}/api/feedback-report`);
    assert.equal(fbRes.status, 200);
    const fb = await fbRes.json();
    assert.equal(fb.highlights.length, 6);

    const uiRes = await fetch(`${baseUrl}/`);
    assert.equal(uiRes.status, 200);
    const html = await uiRes.text();
    assert.ok(html.includes('DELPHI EVIDENCE MINER'));
  });

  it('mines evidence via POST /api/mine and commits + replays via POST /api/submissions', async () => {
    const mineRes = await fetch(`${baseUrl}/api/mine`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marketId: 'mkt-us-cpi-yoy-below-25', halfLifeDays: 14 })
    });
    assert.equal(mineRes.status, 200);
    const mined = await mineRes.json();
    assert.match(mined.idempotencyKey, /^[a-f0-9]{64}$/);
    assert.equal(mined.attachments.length, 2);

    const submitBody = JSON.stringify({
      marketId: mined.marketId,
      evidenceNote: mined.evidenceNote,
      citedUrls: mined.citedUrls,
      attachments: mined.attachments,
      priorProb: mined.calibration.priorProb,
      posteriorProb: mined.calibration.posteriorProb,
      expectedBrierGain: mined.calibration.scoring.expectedBrierGain
    });

    const commitRes = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: submitBody
    });
    assert.equal(commitRes.status, 201);
    const committed = await commitRes.json();
    assert.equal(committed.receipt.status, 'COMMITTED');
    assert.equal(committed.readiness.totalSubmissions, 11);

    // Exact replay -> HTTP 200 & zero quota increase
    const replayRes = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: submitBody
    });
    assert.equal(replayRes.status, 200);
    const replayed = await replayRes.json();
    assert.equal(replayed.receipt.idempotentReplay, true);
    assert.equal(replayed.readiness.totalSubmissions, 11);
  });

  it('blocks locked 3/3 markets (429), invalid attachment formats (400), and supports RAM-only /api/probe', async () => {
    // Market 1 is seeded at 3/3 quota full
    const lockedRes = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        marketId: 'mkt-gensyn-rl-swarm-100k',
        evidenceNote: 'Attempting a 4th distinct submission on a 3/3 quota-locked market.',
        citedUrls: ['https://gensyn.ai/telemetry'],
        attachments: [{ filename: 'extra.txt', content: 'test' }]
      })
    });
    assert.equal(lockedRes.status, 429);
    const lockedBody = await lockedRes.json();
    assert.equal(lockedBody.error, 'MARKET_QUOTA_EXCEEDED');

    // Invalid attachment extension
    const badAttRes = await fetch(`${baseUrl}/api/submissions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        marketId: 'mkt-us-cpi-yoy-below-25',
        evidenceNote: 'Valid note text with disallowed binary attachment extension.',
        citedUrls: ['https://www.bls.gov/cpi/'],
        attachments: [{ filename: 'malware.exe', content: 'MZ' }]
      })
    });
    assert.equal(badAttRes.status, 400);
    const badAttBody = await badAttRes.json();
    assert.equal(badAttBody.error, 'UNSUPPORTED_ATTACHMENT_FORMAT');

    // RAM-only probe without key returns clean non-persisted diagnostics
    const probeRes = await fetch(`${baseUrl}/api/probe`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        apiBase: 'https://api.delphi.gensyn.ai',
        apiKey: ''
      })
    });
    assert.equal(probeRes.status, 200);
    const probe = await probeRes.json();
    assert.equal(probe.persisted, false);
    assert.equal(probe.mode, 'ram-only-probe');

    // Reset works cleanly
    const resetRes = await fetch(`${baseUrl}/api/reset`, { method: 'POST' });
    assert.equal(resetRes.status, 200);
    const reset = await resetRes.json();
    assert.equal(reset.readiness.totalSubmissions, 10);
  });
});
