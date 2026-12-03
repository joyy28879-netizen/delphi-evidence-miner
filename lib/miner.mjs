import { createHash } from 'node:crypto';

export const SOURCE_CREDIBILITY = Object.freeze({
  primary_filing: 0.95,
  peer_reviewed: 0.90,
  official_telemetry: 0.88,
  benchmark_leaderboard: 0.85,
  reputable_press: 0.72,
  expert_analysis: 0.65,
  social_signal: 0.40
});

const SUPPORT_KEYWORDS = [
  'exceed', 'exceeds', 'surpass', 'confirmed', 'confirms', 'approved',
  'accelerating', 'lifts', 'cuts', 'below', 'revised down', 'gains', 'scheduled',
  'active', 'on track', 'bullish', 'passes', 'verified'
];

const CONTRADICT_KEYWORDS = [
  'delay', 'delays', 'prune', 'tighten', 'forbids', 'disqualifying',
  'freeze', 'slippage', 'bottleneck', 'sticky', 'upside risk', 'declined',
  'rejected', 'reduced', 'lobby', 'unverified', 'blocks', 'misses', 'halts'
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'over',
  'under', 'will', 'have', 'been', 'were', 'their', 'about', 'after',
  'before', 'during', 'using', 'more', 'less', 'than', 'only', 'also'
]);

export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

export function sigmoid(x) {
  return 1 / (1 + Math.exp(-x));
}

export function logit(p) {
  const safe = clamp(p, 1e-4, 1 - 1e-4);
  return Math.log(safe / (1 - safe));
}

export function extractHost(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return 'unattributed';
  try {
    return new URL(rawUrl).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return 'unattributed';
  }
}

export function inferSourceType(rawUrl) {
  const host = extractHost(rawUrl);
  if (/(sec\.gov|federalregister\.gov|bls\.gov|clevelandfed\.org|federalreserve\.gov|gov\.uk|europa\.eu)$/.test(host)) {
    return 'primary_filing';
  }
  if (/(arxiv\.org|nature\.com|science\.org|openreview\.net|eips\.ethereum\.org)$/.test(host)) {
    return 'peer_reviewed';
  }
  if (/(github\.com|gensyn\.ai|blobscan\.com|beaconcha\.in|ethereum\.org)$/.test(host)) {
    return 'official_telemetry';
  }
  if (/(swebench\.com|huggingface\.co|lmsys\.org)$/.test(host)) {
    return 'benchmark_leaderboard';
  }
  if (/(reuters\.com|ft\.com|bloomberg\.com|wsj\.com|dorahacks\.io)$/.test(host)) {
    return 'reputable_press';
  }
  if (/(x\.com|twitter\.com|reddit\.com|t\.me)$/.test(host)) {
    return 'social_signal';
  }
  return 'expert_analysis';
}

export function computeRecencyWeight(publishedDaysAgo = 0, halfLifeDays = 14) {
  const days = Math.max(0, Number(publishedDaysAgo) || 0);
  const halfLife = Math.max(1, Number(halfLifeDays) || 14);
  const decay = Math.exp((-Math.LN2 * days) / halfLife);
  return Number(clamp(decay, 0.2, 1.0).toFixed(4));
}

export function parseFreeformNotes(rawNotes = '') {
  if (!rawNotes || typeof rawNotes !== 'string') return [];
  const lines = rawNotes
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length >= 12);

  return lines.map((line, index) => {
    const urlMatch = line.match(/https?:\/\/[^\s)\]]+/i);
    const url = urlMatch ? urlMatch[0].replace(/[.,;]+$/, '') : '';
    const cleaned = line
      .replace(/^[-*•\d.)\s]+/, '')
      .replace(/^\[([+\-~])\]\s*/, '')
      .trim();

    let direction = 0;
    if (/^\[\+\]/.test(line)) direction = 1;
    else if (/^\[-\]/.test(line)) direction = -1;
    else if (/^\[~\]/.test(line)) direction = 0;
    else {
      const lower = cleaned.toLowerCase();
      const posHits = SUPPORT_KEYWORDS.filter((kw) => lower.includes(kw)).length;
      const negHits = CONTRADICT_KEYWORDS.filter((kw) => lower.includes(kw)).length;
      if (posHits > negHits) direction = 1;
      else if (negHits > posHits) direction = -1;
      else direction = 0;
    }

    const quantMatches = cleaned.match(/\b\d+(?:\.\d+)?(?:%|pp|bps|k|m|b)?\b/gi) || [];
    const strength = clamp(0.48 + Math.min(quantMatches.length, 3) * 0.1 + (url ? 0.08 : 0), 0.35, 0.88);
    const sourceType = url ? inferSourceType(url) : 'expert_analysis';

    return {
      id: `custom-${index + 1}`,
      title: cleaned.slice(0, 78) + (cleaned.length > 78 ? '…' : ''),
      url: url || 'https://delphi.gensyn.ai/analyst-note',
      sourceType,
      publishedDaysAgo: 0,
      direction,
      strength: Number(strength.toFixed(2)),
      excerpt: cleaned
    };
  });
}

function tokenize(text) {
  return new Set(
    String(text || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 4 && !STOP_WORDS.has(w))
  );
}

export function extractClaims({ sources = [], rawNotes = '', halfLifeDays = 14 } = {}) {
  const combined = [...sources, ...parseFreeformNotes(rawNotes)];
  const hostCounts = new Map();
  for (const item of combined) {
    const host = extractHost(item.url);
    hostCounts.set(host, (hostCounts.get(host) || 0) + 1);
  }

  return combined.map((item, idx) => {
    const host = extractHost(item.url);
    const sourceType = SOURCE_CREDIBILITY[item.sourceType] ? item.sourceType : inferSourceType(item.url);
    const credibility = SOURCE_CREDIBILITY[sourceType] ?? 0.65;
    const recencyWeight = computeRecencyWeight(item.publishedDaysAgo ?? 0, halfLifeDays);
    const strength = clamp(Number(item.strength ?? 0.6), 0.05, 0.95);
    const direction = item.direction > 0 ? 1 : item.direction < 0 ? -1 : 0;
    const hostCount = hostCounts.get(host) || 1;
    const hostDampening = Number((1 / Math.sqrt(hostCount)).toFixed(4));
    const effectiveWeight = Number((credibility * recencyWeight * strength * hostDampening).toFixed(4));
    const quantSignals = String(item.excerpt || item.title || '').match(/\b\d+(?:\.\d+)?(?:%|pp|bps|k|m|b)?\b/gi) || [];

    return {
      id: item.id || `claim-${idx + 1}`,
      title: String(item.title || `Evidence Claim #${idx + 1}`).trim(),
      url: String(item.url || '').trim(),
      host,
      sourceType,
      publishedDaysAgo: Math.max(0, Number(item.publishedDaysAgo) || 0),
      direction,
      polarity: direction > 0 ? 'SUPPORTING' : direction < 0 ? 'CONTRADICTING' : 'NEUTRAL',
      credibility,
      recencyWeight,
      strength,
      hostDampening,
      effectiveWeight,
      quantSignals,
      excerpt: String(item.excerpt || '').trim()
    };
  });
}

export function detectContradictions(claims = []) {
  const supporting = claims.filter((c) => c.direction > 0);
  const contradicting = claims.filter((c) => c.direction < 0);

  const supportingMass = Number(
    supporting.reduce((acc, c) => acc + c.effectiveWeight, 0).toFixed(4)
  );
  const contradictingMass = Number(
    contradicting.reduce((acc, c) => acc + c.effectiveWeight, 0).toFixed(4)
  );
  const totalMass = supportingMass + contradictingMass;
  const tensionIndex = totalMass > 0
    ? Number(((2 * Math.min(supportingMass, contradictingMass)) / totalMass).toFixed(4))
    : 0;

  const conflictPairs = [];
  for (const pos of supporting) {
    const posTokens = tokenize(`${pos.title} ${pos.excerpt}`);
    for (const neg of contradicting) {
      const negTokens = tokenize(`${neg.title} ${neg.excerpt}`);
      const overlap = [...posTokens].filter((t) => negTokens.has(t));
      const severity = Number(
        clamp(pos.effectiveWeight * neg.effectiveWeight * 3.5 + overlap.length * 0.08, 0, 1).toFixed(3)
      );
      if (severity >= 0.12) {
        conflictPairs.push({
          supportingId: pos.id,
          supportingTitle: pos.title,
          contradictingId: neg.id,
          contradictingTitle: neg.title,
          sharedTerms: overlap.slice(0, 5),
          severity
        });
      }
    }
  }
  conflictPairs.sort((a, b) => b.severity - a.severity);

  let level = 'LOW';
  let advisory = 'Evidence signals align cleanly; full Bayesian log-odds weight applied.';
  if (tensionIndex >= 0.65) {
    level = 'HIGH';
    advisory =
      'Material opposing evidence detected. Posterior shift dampened (-16% to -25%) and credible band widened to protect Brier/log-loss score.';
  } else if (tensionIndex >= 0.35) {
    level = 'MODERATE';
    advisory =
      'Balanced counter-evidence present. Partial contradiction dampening applied to avoid extreme overconfidence.';
  }

  return {
    tensionIndex,
    level,
    supportingCount: supporting.length,
    contradictingCount: contradicting.length,
    supportingMass,
    contradictingMass,
    conflictPairs: conflictPairs.slice(0, 4),
    advisory
  };
}

export function calibratePosterior({ priorProb = 0.5, claims = [], tensionIndex = 0 } = {}) {
  const p0 = Number(clamp(Number(priorProb) || 0.5, 0.01, 0.99).toFixed(4));
  const priorLogOdds = logit(p0);
  const tensionFactor = 1 - 0.25 * clamp(tensionIndex, 0, 1);
  const scaleKappa = 1.65;

  let runningLogOdds = priorLogOdds;
  const trajectory = [
    {
      step: 0,
      claimId: 'prior',
      label: 'Market Prior',
      polarity: 'PRIOR',
      deltaLLR: 0,
      logOdds: Number(runningLogOdds.toFixed(4)),
      prob: Number(p0.toFixed(4))
    }
  ];

  const enrichedClaims = claims.map((claim, idx) => {
    const rawDelta = claim.direction * scaleKappa * claim.effectiveWeight * tensionFactor;
    const deltaLLR = Number(clamp(rawDelta, -1.25, 1.25).toFixed(4));
    runningLogOdds = clamp(runningLogOdds + deltaLLR, -4.5, 4.5);
    const stepProb = Number(sigmoid(runningLogOdds).toFixed(4));
    trajectory.push({
      step: idx + 1,
      claimId: claim.id,
      label: claim.title.length > 42 ? `${claim.title.slice(0, 39)}…` : claim.title,
      polarity: claim.polarity,
      deltaLLR,
      logOdds: Number(runningLogOdds.toFixed(4)),
      prob: stepProb
    });
    return { ...claim, deltaLLR };
  });

  const posteriorLogOdds = Number(runningLogOdds.toFixed(4));
  const posteriorProb = Number(clamp(sigmoid(runningLogOdds), 0.01, 0.99).toFixed(4));
  if (trajectory.length > 0) {
    trajectory[trajectory.length - 1].prob = posteriorProb;
    trajectory[trajectory.length - 1].logOdds = posteriorLogOdds;
  }
  const totalLogOddsShift = Number((posteriorLogOdds - priorLogOdds).toFixed(4));
  const probShift = Number((posteriorProb - p0).toFixed(4));

  const sigma = Math.max(0.18, (0.85 / Math.sqrt(claims.length + 1)) * (1 + 0.65 * clamp(tensionIndex, 0, 1)));
  const ciLow = Number(clamp(sigmoid(posteriorLogOdds - 1.645 * sigma), 0.01, posteriorProb).toFixed(4));
  const ciHigh = Number(clamp(sigmoid(posteriorLogOdds + 1.645 * sigma), posteriorProb, 0.99).toFixed(4));

  // Proper scoring rule metrics under posterior belief p1
  const p1 = posteriorProb;
  const priorExpectedBrier = Number((p1 * (1 - p0) ** 2 + (1 - p1) * p0 ** 2).toFixed(5));
  const posteriorExpectedBrier = Number((p1 * (1 - p1)).toFixed(5));
  const expectedBrierGain = Number(((p1 - p0) ** 2).toFixed(5));
  const expectedLogLossGain = Number(
    (p1 * Math.log(p1 / p0) + (1 - p1) * Math.log((1 - p1) / (1 - p0))).toFixed(5)
  );

  const ifYes = {
    priorBrier: Number(((1 - p0) ** 2).toFixed(4)),
    posteriorBrier: Number(((1 - p1) ** 2).toFixed(4)),
    brierImprovement: Number((((1 - p0) ** 2) - ((1 - p1) ** 2)).toFixed(4)),
    priorLogLoss: Number((-Math.log(p0)).toFixed(4)),
    posteriorLogLoss: Number((-Math.log(p1)).toFixed(4))
  };

  const ifNo = {
    priorBrier: Number((p0 ** 2).toFixed(4)),
    posteriorBrier: Number((p1 ** 2).toFixed(4)),
    brierImprovement: Number(((p0 ** 2) - (p1 ** 2)).toFixed(4)),
    priorLogLoss: Number((-Math.log(1 - p0)).toFixed(4)),
    posteriorLogLoss: Number((-Math.log(1 - p1)).toFixed(4))
  };

  return {
    priorProb: p0,
    posteriorProb: p1,
    priorLogOdds: Number(priorLogOdds.toFixed(4)),
    posteriorLogOdds,
    totalLogOddsShift,
    probShift,
    credibleInterval90: [ciLow, ciHigh],
    tensionFactor: Number(tensionFactor.toFixed(4)),
    trajectory,
    claims: enrichedClaims,
    scoring: {
      priorExpectedBrier,
      posteriorExpectedBrier,
      expectedBrierGain,
      expectedLogLossGain,
      ifYes,
      ifNo
    }
  };
}

function escapeCsv(val) {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateEvidenceAttachments({ market, calibration, contradictions }) {
  const safeId = String(market.id || 'market').replace(/[^a-z0-9_-]/gi, '-').toLowerCase();

  const csvHeader = [
    'claim_id',
    'polarity',
    'source_type',
    'host',
    'published_days_ago',
    'credibility',
    'recency_weight',
    'strength',
    'host_dampening',
    'effective_weight',
    'delta_llr',
    'title',
    'url'
  ].join(',');

  const csvRows = calibration.claims.map((c) =>
    [
      c.id,
      c.polarity,
      c.sourceType,
      c.host,
      c.publishedDaysAgo,
      c.credibility,
      c.recencyWeight,
      c.strength,
      c.hostDampening,
      c.effectiveWeight,
      c.deltaLLR,
      c.title,
      c.url
    ]
      .map(escapeCsv)
      .join(',')
  );

  const csvContent = `${csvHeader}\n${csvRows.join('\n')}\n`;
  const csvSha = createHash('sha256').update(csvContent).digest('hex');

  const lines = [
    '====================================================================',
    'DELPHI EVIDENCE MINER — BAYESIAN CALIBRATION DOSSIER',
    '====================================================================',
    `Market ID        : ${market.id}`,
    `Market Question  : ${market.title}`,
    `Category         : ${market.category}`,
    `Closes At        : ${market.closesAt}`,
    '--------------------------------------------------------------------',
    'BAYESIAN PROBABILITY CALIBRATION',
    `Market Prior (p0): ${(calibration.priorProb * 100).toFixed(2)}% (log-odds ${calibration.priorLogOdds})`,
    `Posterior (p1)   : ${(calibration.posteriorProb * 100).toFixed(2)}% (log-odds ${calibration.posteriorLogOdds})`,
    `Delta Prob / LLR : ${(calibration.probShift >= 0 ? '+' : '')}${(calibration.probShift * 100).toFixed(2)}pp / ${(calibration.totalLogOddsShift >= 0 ? '+' : '')}${calibration.totalLogOddsShift}`,
    `90% Credible Int : [${(calibration.credibleInterval90[0] * 100).toFixed(1)}%, ${(calibration.credibleInterval90[1] * 100).toFixed(1)}%]`,
    `Exp. Brier Gain  : +${calibration.scoring.expectedBrierGain.toFixed(5)} (Prior ${calibration.scoring.priorExpectedBrier.toFixed(4)} -> Post ${calibration.scoring.posteriorExpectedBrier.toFixed(4)})`,
    `Exp. KL Gain     : +${calibration.scoring.expectedLogLossGain.toFixed(5)} nats`,
    '--------------------------------------------------------------------',
    'CONTRADICTION & TENSION AUDIT',
    `Tension Index    : ${contradictions.tensionIndex} (${contradictions.level})`,
    `Supporting Mass  : ${contradictions.supportingMass} (${contradictions.supportingCount} claims)`,
    `Contradict Mass  : ${contradictions.contradictingMass} (${contradictions.contradictingCount} claims)`,
    `Advisory         : ${contradictions.advisory}`,
    '--------------------------------------------------------------------',
    'CITED EVIDENCE TRACE',
    ...calibration.claims.map(
      (c, i) =>
        `${i + 1}. [${c.polarity} | LLR ${c.deltaLLR >= 0 ? '+' : ''}${c.deltaLLR}] ${c.title}\n   Source: ${c.url} (${c.sourceType}, cred=${c.credibility}, rec=${c.recencyWeight})\n   Note  : ${c.excerpt}`
    ),
    '===================================================================='
  ];

  const txtContent = `${lines.join('\n')}\n`;
  const txtSha = createHash('sha256').update(txtContent).digest('hex');

  return [
    {
      filename: `evidence-matrix-${safeId}.csv`,
      extension: 'csv',
      contentType: 'text/csv',
      sizeBytes: Buffer.byteLength(csvContent, 'utf8'),
      sha256: csvSha,
      content: csvContent
    },
    {
      filename: `calibration-dossier-${safeId}.txt`,
      extension: 'txt',
      contentType: 'text/plain',
      sizeBytes: Buffer.byteLength(txtContent, 'utf8'),
      sha256: txtSha,
      content: txtContent
    }
  ];
}

export function buildEvidenceNote({ market, calibration, contradictions }) {
  const dirWord = calibration.probShift > 0.005 ? 'upward' : calibration.probShift < -0.005 ? 'downward' : 'neutral';
  const topClaims = [...calibration.claims]
    .sort((a, b) => Math.abs(b.deltaLLR) - Math.abs(a.deltaLLR))
    .slice(0, 3)
    .map((c) => `${c.polarity === 'SUPPORTING' ? '+' : '-'}${Math.abs(c.deltaLLR).toFixed(2)} LLR (${c.host}: ${c.title})`)
    .join('; ');

  return [
    `Bayesian evidence synthesis for ${market.id}: ${dirWord} revision from ${(calibration.priorProb * 100).toFixed(1)}% prior to ${(calibration.posteriorProb * 100).toFixed(1)}% posterior (90% CI ${(calibration.credibleInterval90[0] * 100).toFixed(1)}%–${(calibration.credibleInterval90[1] * 100).toFixed(1)}%).`,
    `Expected proper scoring lift: +${calibration.scoring.expectedBrierGain.toFixed(5)} Brier / +${calibration.scoring.expectedLogLossGain.toFixed(5)} KL nats; contradiction tension ${contradictions.tensionIndex.toFixed(2)} (${contradictions.level}).`,
    `Key drivers: ${topClaims}.`
  ].join(' ');
}

export function mineMarketEvidence({ market, extraRawNotes = '', halfLifeDays = 14 } = {}) {
  if (!market || !market.id) {
    throw new Error('Market object with valid id is required');
  }

  const claims = extractClaims({
    sources: market.rawSources || [],
    rawNotes: extraRawNotes,
    halfLifeDays
  });
  const contradictions = detectContradictions(claims);
  const calibration = calibratePosterior({
    priorProb: market.priorProb,
    claims,
    tensionIndex: contradictions.tensionIndex
  });
  const attachments = generateEvidenceAttachments({
    market,
    calibration,
    contradictions
  });
  const evidenceNote = buildEvidenceNote({
    market,
    calibration,
    contradictions
  });
  const citedUrls = [...new Set(calibration.claims.map((c) => c.url).filter((u) => /^https?:\/\//i.test(u)))];

  return {
    marketId: market.id,
    marketTitle: market.title,
    category: market.category,
    halfLifeDays: Number(halfLifeDays) || 14,
    generatedAt: new Date().toISOString(),
    claims: calibration.claims,
    contradictions,
    calibration,
    evidenceNote,
    citedUrls,
    attachments
  };
}
