#!/usr/bin/env node
import { ArenaStore } from '../lib/store.mjs';
import {
  DelphiClient,
  computeIdempotencyKey,
  computeReadiness
} from '../lib/delphi.mjs';
import { mineMarketEvidence } from '../lib/miner.mjs';

function parseArgs(argv) {
  const args = { _: [] };
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i += 1;
      }
    } else {
      args._.push(token);
    }
  }
  return args;
}

function printUsage() {
  console.log(`Delphi Evidence Miner CLI (Zero-Dep Node.js 22)

Usage:
  node bin/miner.mjs status
  node bin/miner.mjs mine --market <marketId> [--half-life 14]
  node bin/miner.mjs submit --market <marketId> [--dry-run] [--note "..."]
  node bin/miner.mjs verify-idempotency --market <marketId>
`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const cmd = args._[0] || 'status';

  const store = new ArenaStore({ seeded: true });
  const client = new DelphiClient({
    store,
    mode: args['dry-run'] ? 'dry-run' : undefined
  });

  if (cmd === 'help' || args.help) {
    printUsage();
    return;
  }

  if (cmd === 'status') {
    const markets = store.listMarkets();
    const submissions = await client.listSubmissions();
    const readiness = computeReadiness({
      submissions,
      agentId: client.agentId,
      markets
    });

    console.log(`\nDELPHI EVIDENCE MINER — ARENA READINESS (${client.mode.toUpperCase()})`);
    console.log(`Agent ID        : ${client.agentId}`);
    console.log(`Eligibility     : ${readiness.eligible ? 'ELIGIBLE' : 'IN PROGRESS'} (${readiness.overallProgressPct}%)`);
    console.log(`Submissions     : ${readiness.totalSubmissions} / ${readiness.minTotalSubmissions} minimum`);
    console.log(`Distinct Markets: ${readiness.distinctMarkets} / ${readiness.minDistinctMarkets} minimum\n`);
    console.log('Market Quotas (max 3 per agent per market):');
    for (const q of readiness.perMarketQuota) {
      const bar = '■'.repeat(q.used) + '□'.repeat(q.remaining);
      const tag = q.locked ? 'LOCKED (3/3)' : `${q.used}/${q.limit} OPEN`;
      console.log(`  [${bar}] ${q.marketId.padEnd(28)} ${tag}`);
    }
    console.log('');
    return;
  }

  const marketId = args.market || 'mkt-frontier-swe-bench-85';
  const market = store.getMarket(marketId);
  if (!market) {
    console.error(`ERROR: Unknown market "${marketId}". Available: ${store.listMarkets().map((m) => m.id).join(', ')}`);
    process.exit(1);
  }

  if (cmd === 'mine') {
    const mined = mineMarketEvidence({
      market,
      extraRawNotes: args.note || '',
      halfLifeDays: Number(args['half-life'] || 14)
    });
    const key = computeIdempotencyKey({
      agentId: client.agentId,
      marketId: market.id,
      evidenceNote: mined.evidenceNote,
      citedUrls: mined.citedUrls,
      attachments: mined.attachments,
      posteriorProb: mined.calibration.posteriorProb
    });

    console.log(`\nMARKET: ${market.id}`);
    console.log(`QUESTION: ${market.title}`);
    console.log(`Prior -> Posterior : ${(mined.calibration.priorProb * 100).toFixed(2)}% -> ${(mined.calibration.posteriorProb * 100).toFixed(2)}% (LLR ${mined.calibration.totalLogOddsShift >= 0 ? '+' : ''}${mined.calibration.totalLogOddsShift})`);
    console.log(`90% Credible Band  : [${(mined.calibration.credibleInterval90[0] * 100).toFixed(1)}%, ${(mined.calibration.credibleInterval90[1] * 100).toFixed(1)}%]`);
    console.log(`Exp. Brier / KL    : +${mined.calibration.scoring.expectedBrierGain.toFixed(5)} Brier | +${mined.calibration.scoring.expectedLogLossGain.toFixed(5)} nats`);
    console.log(`Contradictions     : tension=${mined.contradictions.tensionIndex} (${mined.contradictions.level})`);
    console.log(`Idempotency-Key    : ${key}`);
    console.log(`Attachments (${mined.attachments.length}/3)  : ${mined.attachments.map((a) => `${a.filename} (${a.sizeBytes}B)`).join(', ')}\n`);
    return;
  }

  if (cmd === 'verify-idempotency') {
    const run1 = mineMarketEvidence({ market });
    const run2 = mineMarketEvidence({ market });
    const key1 = computeIdempotencyKey({
      agentId: client.agentId,
      marketId: market.id,
      evidenceNote: run1.evidenceNote,
      citedUrls: run1.citedUrls,
      attachments: run1.attachments,
      posteriorProb: run1.calibration.posteriorProb
    });
    const key2 = computeIdempotencyKey({
      agentId: client.agentId,
      marketId: market.id,
      evidenceNote: run2.evidenceNote,
      citedUrls: [...run2.citedUrls].reverse(),
      attachments: [...run2.attachments].reverse(),
      posteriorProb: run2.calibration.posteriorProb
    });
    console.log(`Key #1 (natural order) : ${key1}`);
    console.log(`Key #2 (reversed lists): ${key2}`);
    console.log(`Deterministic Match    : ${key1 === key2 ? 'PASS' : 'FAIL'}`);
    if (key1 !== key2) process.exit(1);
    return;
  }

  if (cmd === 'submit') {
    const mined = mineMarketEvidence({
      market,
      extraRawNotes: args.note || '',
      halfLifeDays: Number(args['half-life'] || 14)
    });
    const receipt = await client.submitEvidence({
      marketId: market.id,
      evidenceNote: mined.evidenceNote,
      citedUrls: mined.citedUrls,
      attachments: mined.attachments,
      priorProb: mined.calibration.priorProb,
      posteriorProb: mined.calibration.posteriorProb,
      expectedBrierGain: mined.calibration.scoring.expectedBrierGain,
      forceMode: args['dry-run'] ? 'dry-run' : null
    });
    console.log(JSON.stringify(receipt, null, 2));
    return;
  }

  printUsage();
  process.exit(1);
}

main().catch((err) => {
  console.error(`ERROR [${err.code || 'CLI_ERROR'}]: ${err.message}`);
  process.exit(1);
});
