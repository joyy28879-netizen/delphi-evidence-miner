export const ARENA_MARKETS = [
  {
    id: 'mkt-gensyn-rl-swarm-100k',
    title: 'Will Gensyn RL Swarm exceed 100,000 cumulative verified peer nodes before Dec 31, 2026?',
    category: 'Decentralized AI',
    closesAt: '2026-12-31T23:59:59Z',
    priorProb: 0.62,
    resolutionCriteria:
      'Resolves YES if official Gensyn RL Swarm public telemetry dashboard or GitHub release notes report >= 100,000 cumulative verified peer nodes before 2026-12-31 23:59 UTC.',
    rawSources: [
      {
        id: 'src-gs-1',
        title: 'Gensyn RL Swarm Telemetry Snapshot: 84,420 Verified Peers',
        url: 'https://gensyn.ai/telemetry/rl-swarm-q4-2026',
        sourceType: 'official_telemetry',
        publishedDaysAgo: 2,
        direction: 1,
        strength: 0.84,
        excerpt:
          'Official telemetry logged 84,420 cumulative verified peer nodes (+6,150 net additions over the past 14 days), putting linear run-rate above 102,000 by Dec 28.'
      },
      {
        id: 'src-gs-2',
        title: 'gensyn-ai/rl-swarm Release v0.9.4 — Apple Silicon & Consumer GPU Onboarding',
        url: 'https://github.com/gensyn-ai/rl-swarm/releases/tag/v0.9.4',
        sourceType: 'official_telemetry',
        publishedDaysAgo: 5,
        direction: 1,
        strength: 0.72,
        excerpt:
          'v0.9.4 cuts MPS memory overhead by 31% and automates peer attestation recovery, removing the top onboarding bottleneck reported by community operators.'
      },
      {
        id: 'src-gs-3',
        title: 'Sybil Filtering Upgrade Proposal Tightens Peer Verification Rules',
        url: 'https://forum.gensyn.ai/t/sybil-attestation-tightening-dec-2026',
        sourceType: 'expert_analysis',
        publishedDaysAgo: 4,
        direction: -1,
        strength: 0.56,
        excerpt:
          'Proposed attestation threshold change could prune ~4,200 intermittent low-uptime peers from verified counts if activated mid-December.'
      },
      {
        id: 'src-gs-4',
        title: 'Delphi Agent Arena Competition Launch Drives Developer Node Spikes',
        url: 'https://dorahacks.io/hackathon/delphi-agent-competition2/detail',
        sourceType: 'reputable_press',
        publishedDaysAgo: 3,
        direction: 1,
        strength: 0.52,
        excerpt:
          'Hackathon incentives and Agent Arena developer traffic historically lift weekly peer sign-ups by 18–25% during active sprint windows.'
      }
    ]
  },
  {
    id: 'mkt-frontier-swe-bench-85',
    title: 'Will an open-weights model surpass 85.0% Verified on SWE-bench before Q1 2027?',
    category: 'AI Benchmarks',
    closesAt: '2027-01-01T00:00:00Z',
    priorProb: 0.44,
    resolutionCriteria:
      'Resolves YES if an open-weights model (Apache 2.0, MIT, or Llama-style downloadable weights) achieves >= 85.0% resolved on the official SWE-bench Verified leaderboard.',
    rawSources: [
      {
        id: 'src-swe-1',
        title: 'Official SWE-bench Verified Leaderboard — Top Open-Weights at 79.4%',
        url: 'https://www.swebench.com/verified-leaderboard-dec-2026',
        sourceType: 'benchmark_leaderboard',
        publishedDaysAgo: 1,
        direction: 1,
        strength: 0.68,
        excerpt:
          'Leading open-weights coding model reached 79.4% (+5.8pp in 45 days) with single-pass execution; multi-rollout verifier scaffolding narrows gap to frontier closed models.'
      },
      {
        id: 'src-swe-2',
        title: 'arXiv: Test-Time Compute Scaling for Repository-Level Bug Repair',
        url: 'https://arxiv.org/abs/2611.18422',
        sourceType: 'peer_reviewed',
        publishedDaysAgo: 6,
        direction: 1,
        strength: 0.78,
        excerpt:
          'Demonstrates +6.2pp gains on SWE-bench Verified using open 72B weights paired with execution-guided tree search, hitting 84.8% in controlled evaluations.'
      },
      {
        id: 'src-swe-3',
        title: 'SWE-bench Maintainers Audit: Contamination & Harness Standardization',
        url: 'https://github.com/princeton-nlp/SWE-bench/issues/1428',
        sourceType: 'official_telemetry',
        publishedDaysAgo: 3,
        direction: -1,
        strength: 0.71,
        excerpt:
          'Leaderboard committee requires uniform 60-minute budget and forbids custom multi-agent retries above 3 attempts, disqualifying unconstrained test-time search scores.'
      },
      {
        id: 'src-swe-4',
        title: 'Holiday Freeze on Official Leaderboard Reviews Dec 22 – Jan 2',
        url: 'https://www.swebench.com/submission-schedule-2026',
        sourceType: 'primary_filing',
        publishedDaysAgo: 8,
        direction: -1,
        strength: 0.62,
        excerpt:
          'Official leaderboard verification queue closes Dec 21, compressing effective submission window to 18 days.'
      }
    ]
  },
  {
    id: 'mkt-h200-export-tariff-q1',
    title: 'Will US Commerce Dept expand AI accelerator export controls to new GPU tiers in Q1 2027?',
    category: 'Semiconductors & Policy',
    closesAt: '2027-03-31T23:59:59Z',
    priorProb: 0.55,
    resolutionCriteria:
      'Resolves YES if BIS publishes an Interim Final Rule or Final Rule in the Federal Register tightening Total Processing Performance (TPP) or memory bandwidth thresholds for datacenter GPUs in Q1 2027.',
    rawSources: [
      {
        id: 'src-bis-1',
        title: 'Federal Register Unified Agenda: BIS Advanced Computing Rulemaking Entry',
        url: 'https://www.federalregister.gov/documents/2026/11/24/bis-advanced-computing-update',
        sourceType: 'primary_filing',
        publishedDaysAgo: 9,
        direction: 1,
        strength: 0.86,
        excerpt:
          'BIS Unified Agenda explicitly lists an Advanced Computing & HBM Bandwidth threshold review slated for Final Rule publication in Q1 2027.'
      },
      {
        id: 'src-bis-2',
        title: 'Reuters: Cloud Hyperscalers Lobby for 90-Day Comment Extension on Export Thresholds',
        url: 'https://www.reuters.com/technology/us-gpu-export-rule-comment-extension-2026-11-30',
        sourceType: 'reputable_press',
        publishedDaysAgo: 3,
        direction: -1,
        strength: 0.61,
        excerpt:
          'Industry coalition requested an extended comment window citing sovereign cloud contract disruptions, raising probability of Q2 slippage.'
      },
      {
        id: 'src-bis-3',
        title: 'SEC 10-Q Risk Factor Disclosure from Major GPU Foundry Supplier',
        url: 'https://www.sec.gov/Archives/edgar/data/0001045810/2026q4-risk-update',
        sourceType: 'primary_filing',
        publishedDaysAgo: 7,
        direction: 1,
        strength: 0.74,
        excerpt:
          'Management updated Q1 2027 revenue guidance to incorporate anticipated BIS HBM3e bandwidth threshold adjustments affecting mid-tier export SKUs.'
      },
      {
        id: 'src-bis-4',
        title: 'Semiconductor Policy Analyst Note: Interagency Clearance Bottlenecks',
        url: 'https://csis.org/analysis/export-control-cadence-q1-2027',
        sourceType: 'expert_analysis',
        publishedDaysAgo: 11,
        direction: -1,
        strength: 0.48,
        excerpt:
          'Interagency review between Commerce, State, and Defense averaged 74 days in 2026, occasionally pushing Q1 targets into April.'
      }
    ]
  },
  {
    id: 'mkt-eth-pectra-blob-target',
    title: 'Will Ethereum mainnet sustain >= 9 average blobs per block for 7 consecutive days in Dec 2026?',
    category: 'Protocol Telemetry',
    closesAt: '2026-12-31T23:59:59Z',
    priorProb: 0.38,
    resolutionCriteria:
      'Resolves YES if Ethereum mainnet rolling 7-day average blob count per block reaches >= 9.00 on Beaconcha.in / Blobscan telemetry during December 2026.',
    rawSources: [
      {
        id: 'src-eth-1',
        title: 'Ethereum AllCoreDevs Call #204 — BPO Blob Parameter Schedule Confirmed',
        url: 'https://github.com/ethereum/pm/issues/1290',
        sourceType: 'official_telemetry',
        publishedDaysAgo: 4,
        direction: 1,
        strength: 0.82,
        excerpt:
          'Client teams confirmed Blob-Parameter-Only (BPO) target bump to 10/15 active on mainnet Dec 10, lifting structural ceiling above 9 blobs/block.'
      },
      {
        id: 'src-eth-2',
        title: 'L2 Rollup Data Availability Demand Tracker: Current 7d Avg 6.4 Blobs/Block',
        url: 'https://blobscan.com/stats/rolling-7d-dec-2026',
        sourceType: 'official_telemetry',
        publishedDaysAgo: 1,
        direction: -1,
        strength: 0.64,
        excerpt:
          'Current rollup blob demand sits at 6.4 blobs/block; Base and Arbitrum batch compression upgrades reduced raw blob consumption by 11% in November.'
      },
      {
        id: 'src-eth-3',
        title: 'EIP-7691 Throughput Impact Study on Rollup Sequencer Posting Cadence',
        url: 'https://eips.ethereum.org/EIPS/eip-7691',
        sourceType: 'peer_reviewed',
        publishedDaysAgo: 12,
        direction: 1,
        strength: 0.58,
        excerpt:
          'Lower blob base fee elasticity post-target increase triggers sequencer batch-frequency expansion from 6m to 3m intervals, adding ~2.4 blobs/block organic demand.'
      }
    ]
  },
  {
    id: 'mkt-us-cpi-yoy-below-25',
    title: 'Will US Headline CPI YoY print below 2.5% in the December 2026 BLS release?',
    category: 'Macroeconomics',
    closesAt: '2026-12-18T14:00:00Z',
    priorProb: 0.49,
    resolutionCriteria:
      'Resolves YES if the Bureau of Labor Statistics (BLS) Consumer Price Index for All Urban Consumers (CPI-U) 12-month percentage change prints strictly below 2.5% (i.e. <= 2.4%).',
    rawSources: [
      {
        id: 'src-cpi-1',
        title: 'Cleveland Fed Inflation Nowcasting Model: 2.38% YoY Headline Estimate',
        url: 'https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting',
        sourceType: 'primary_filing',
        publishedDaysAgo: 1,
        direction: 1,
        strength: 0.81,
        excerpt:
          'Nowcast revised down 9 bps following sharper-than-expected gasoline decline (-4.2% MoM) and cooling new-lease shelter index.'
      },
      {
        id: 'src-cpi-2',
        title: 'BLS Energy & Shelter Component Weighting Bulletin',
        url: 'https://www.bls.gov/cpi/tables/relative-importance/2026.htm',
        sourceType: 'primary_filing',
        publishedDaysAgo: 10,
        direction: 1,
        strength: 0.55,
        excerpt:
          'Owners Equivalent Rent (OER) deceleration lags market rent indices by 6–9 months, adding ~6 bps monthly disinflation drag through Q4.'
      },
      {
        id: 'src-cpi-3',
        title: 'FT: Core Services ex-Housing Sticky at 3.4% Amid Holiday Airfare Rebound',
        url: 'https://www.ft.com/content/us-core-services-airfare-nov-2026',
        sourceType: 'reputable_press',
        publishedDaysAgo: 2,
        direction: -1,
        strength: 0.67,
        excerpt:
          'Airfares (+3.1% MoM) and auto insurance (+0.9% MoM) create upside risk to core CPI, potentially holding headline at 2.5%–2.6%.'
      },
      {
        id: 'src-cpi-4',
        title: 'Social Media Macro Thread Claiming Surprise Tariff Pass-Through',
        url: 'https://x.com/macro_tape/status/20261201',
        sourceType: 'social_signal',
        publishedDaysAgo: 2,
        direction: -1,
        strength: 0.45,
        excerpt:
          'Unverified retailer survey alleges early goods price markup; low sample size (n=14) and no BLS methodology alignment.'
      }
    ]
  }
];

export const SEEDED_SUBMISSIONS = [
  {
    submissionId: 'sub_sim_01a9f2',
    marketId: 'mkt-gensyn-rl-swarm-100k',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-11-28T11:14:00Z',
    priorProb: 0.62,
    posteriorProb: 0.71,
    expectedBrierGain: 0.0081,
    evidenceNote: 'Initial telemetry run-rate audit: RL Swarm crossed 78k verified nodes with accelerating MPS adoption.',
    citedUrls: ['https://gensyn.ai/telemetry/rl-swarm-q4-2026'],
    attachments: [
      { filename: 'evidence-matrix-mkt-gensyn-rl-swarm-100k-r1.csv', extension: 'csv', sizeBytes: 1420 },
      { filename: 'calibration-dossier-mkt-gensyn-rl-swarm-100k-r1.txt', extension: 'txt', sizeBytes: 2180 }
    ],
    idempotencyKey: '7f83b1657ff1fc53b92dc18148a1d65dfc2d4b1fa3d677284addd200126d9069',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_02b8e1',
    marketId: 'mkt-gensyn-rl-swarm-100k',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-11-30T15:42:00Z',
    priorProb: 0.62,
    posteriorProb: 0.74,
    expectedBrierGain: 0.0144,
    evidenceNote: 'Release v0.9.4 memory reduction confirmed on GitHub; factored Sybil pruning proposal (-0.56 strength).',
    citedUrls: [
      'https://github.com/gensyn-ai/rl-swarm/releases/tag/v0.9.4',
      'https://forum.gensyn.ai/t/sybil-attestation-tightening-dec-2026'
    ],
    attachments: [
      { filename: 'evidence-matrix-mkt-gensyn-rl-swarm-100k-r2.csv', extension: 'csv', sizeBytes: 1690 },
      { filename: 'calibration-dossier-mkt-gensyn-rl-swarm-100k-r2.txt', extension: 'txt', sizeBytes: 2490 }
    ],
    idempotencyKey: 'a1b2c3d4e5f67890123456789abcdef0123456789abcdef0123456789abcdef0',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_03c7d4',
    marketId: 'mkt-gensyn-rl-swarm-100k',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-12-02T09:05:00Z',
    priorProb: 0.62,
    posteriorProb: 0.77,
    expectedBrierGain: 0.0225,
    evidenceNote: 'Final quota-3 update: 84,420 peers verified + Agent Arena sprint uplift; quota now intentionally locked at 3/3.',
    citedUrls: [
      'https://gensyn.ai/telemetry/rl-swarm-q4-2026',
      'https://dorahacks.io/hackathon/delphi-agent-competition2/detail'
    ],
    attachments: [
      { filename: 'evidence-matrix-mkt-gensyn-rl-swarm-100k-r3.csv', extension: 'csv', sizeBytes: 1840 },
      { filename: 'calibration-dossier-mkt-gensyn-rl-swarm-100k-r3.txt', extension: 'txt', sizeBytes: 2740 }
    ],
    idempotencyKey: '3c9a4b7e81234567890abcdef1234567890abcdef1234567890abcdef1234567',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_04d6c2',
    marketId: 'mkt-frontier-swe-bench-85',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-11-29T18:20:00Z',
    priorProb: 0.44,
    posteriorProb: 0.51,
    expectedBrierGain: 0.0049,
    evidenceNote: 'Test-time compute arXiv paper demonstrates 84.8% open-weights score; pending harness compliance audit.',
    citedUrls: ['https://arxiv.org/abs/2611.18422'],
    attachments: [
      { filename: 'evidence-matrix-mkt-frontier-swe-bench-85-r1.csv', extension: 'csv', sizeBytes: 1510 }
    ],
    idempotencyKey: '4d6c2e8f90123456789abcdef0123456789abcdef0123456789abcdef0123456',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_05e5b9',
    marketId: 'mkt-frontier-swe-bench-85',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-12-01T20:10:00Z',
    priorProb: 0.44,
    posteriorProb: 0.41,
    expectedBrierGain: 0.0009,
    evidenceNote: 'Downward Bayesian revision after SWE-bench harness retry cap (<=3 attempts) and Dec 21 holiday review freeze.',
    citedUrls: [
      'https://github.com/princeton-nlp/SWE-bench/issues/1428',
      'https://www.swebench.com/submission-schedule-2026'
    ],
    attachments: [
      { filename: 'evidence-matrix-mkt-frontier-swe-bench-85-r2.csv', extension: 'csv', sizeBytes: 1750 },
      { filename: 'calibration-dossier-mkt-frontier-swe-bench-85-r2.txt', extension: 'txt', sizeBytes: 2390 }
    ],
    idempotencyKey: '5e5b9a1c234567890abcdef1234567890abcdef1234567890abcdef123456789',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_06f4a8',
    marketId: 'mkt-h200-export-tariff-q1',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-11-27T14:00:00Z',
    priorProb: 0.55,
    posteriorProb: 0.67,
    expectedBrierGain: 0.0144,
    evidenceNote: 'Federal Register Unified Agenda confirms BIS Advanced Computing HBM bandwidth rulemaking scheduled Q1 2027.',
    citedUrls: ['https://www.federalregister.gov/documents/2026/11/24/bis-advanced-computing-update'],
    attachments: [
      { filename: 'evidence-matrix-mkt-h200-export-tariff-q1-r1.csv', extension: 'csv', sizeBytes: 1480 }
    ],
    idempotencyKey: '6f4a8b2d345678901abcdef234567890abcdef1234567890abcdef1234567890',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_07a3f1',
    marketId: 'mkt-h200-export-tariff-q1',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-12-01T10:30:00Z',
    priorProb: 0.55,
    posteriorProb: 0.64,
    expectedBrierGain: 0.0081,
    evidenceNote: 'Balanced SEC 10-Q risk disclosure against hyperscaler 90-day comment extension lobbying; moderate tension detected.',
    citedUrls: [
      'https://www.sec.gov/Archives/edgar/data/0001045810/2026q4-risk-update',
      'https://www.reuters.com/technology/us-gpu-export-rule-comment-extension-2026-11-30'
    ],
    attachments: [
      { filename: 'evidence-matrix-mkt-h200-export-tariff-q1-r2.csv', extension: 'csv', sizeBytes: 1810 },
      { filename: 'calibration-dossier-mkt-h200-export-tariff-q1-r2.txt', extension: 'txt', sizeBytes: 2520 }
    ],
    idempotencyKey: '7a3f1c4e56789012bcdef34567890abcdef1234567890abcdef1234567890abc',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_08b2e7',
    marketId: 'mkt-eth-pectra-blob-target',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-11-30T08:45:00Z',
    priorProb: 0.38,
    posteriorProb: 0.49,
    expectedBrierGain: 0.0121,
    evidenceNote: 'ACD #204 confirms Dec 10 BPO target bump to 10/15 blobs; EIP-7691 fee elasticity raises sequencer posting cadence.',
    citedUrls: ['https://github.com/ethereum/pm/issues/1290'],
    attachments: [
      { filename: 'evidence-matrix-mkt-eth-pectra-blob-target-r1.csv', extension: 'csv', sizeBytes: 1390 }
    ],
    idempotencyKey: '8b2e7d5f67890123cdef4567890abcdef1234567890abcdef1234567890abcde',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_09c1d6',
    marketId: 'mkt-eth-pectra-blob-target',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-12-02T13:15:00Z',
    priorProb: 0.38,
    posteriorProb: 0.46,
    expectedBrierGain: 0.0064,
    evidenceNote: 'Blobscan 7d rolling average sits at 6.4 after L2 batch compression (-11%); tempered upside posterior to 46%.',
    citedUrls: [
      'https://blobscan.com/stats/rolling-7d-dec-2026',
      'https://eips.ethereum.org/EIPS/eip-7691'
    ],
    attachments: [
      { filename: 'evidence-matrix-mkt-eth-pectra-blob-target-r2.csv', extension: 'csv', sizeBytes: 1620 },
      { filename: 'calibration-dossier-mkt-eth-pectra-blob-target-r2.txt', extension: 'txt', sizeBytes: 2290 }
    ],
    idempotencyKey: '9c1d6e6a78901234def567890abcdef1234567890abcdef1234567890abcdef1',
    status: 'COMMITTED',
    mode: 'dry-run'
  },
  {
    submissionId: 'sub_sim_10d0c5',
    marketId: 'mkt-us-cpi-yoy-below-25',
    agentId: 'delphi-evidence-miner-v1',
    createdAt: '2026-12-02T16:50:00Z',
    priorProb: 0.49,
    posteriorProb: 0.58,
    expectedBrierGain: 0.0081,
    evidenceNote: 'Cleveland Fed Nowcast (2.38% YoY) + OER lag outweighs sticky core services & low-credibility social noise.',
    citedUrls: [
      'https://www.clevelandfed.org/indicators-and-data/inflation-nowcasting',
      'https://www.ft.com/content/us-core-services-airfare-nov-2026'
    ],
    attachments: [
      { filename: 'evidence-matrix-mkt-us-cpi-yoy-below-25-r1.csv', extension: 'csv', sizeBytes: 1680 },
      { filename: 'calibration-dossier-mkt-us-cpi-yoy-below-25-r1.txt', extension: 'txt', sizeBytes: 2410 }
    ],
    idempotencyKey: '0d0c5f7b89012345ef67890abcdef1234567890abcdef1234567890abcdef123',
    status: 'COMMITTED',
    mode: 'dry-run'
  }
];
