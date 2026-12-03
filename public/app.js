const state = {
  arena: null,
  selectedMarketId: 'mkt-frontier-swe-bench-85',
  mined: null,
  activeAttachmentTab: 'csv',
  feedback: null
};

const $ = (sel) => document.querySelector(sel);

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function pct(val, digits = 1) {
  return `${(Number(val) * 100).toFixed(digits)}%`;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `HTTP ${res.status}`);
    err.code = data.error;
    err.status = res.status;
    err.details = data.details;
    throw err;
  }
  return data;
}

function switchTab(tabName) {
  const valid = ['arena', 'dossier', 'calibration'].includes(tabName) ? tabName : 'arena';
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    const isActive = btn.dataset.tab === valid;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-selected', String(isActive));
  });
  document.querySelectorAll('.view-pane').forEach((pane) => {
    pane.hidden = pane.dataset.view !== valid;
  });
  const url = new URL(window.location.href);
  url.searchParams.set('tab', valid);
  window.history.replaceState({}, '', url.toString());
}

function showBanner(type, message) {
  const banner = $('#dossierFeedbackBanner');
  banner.className = `status-banner ${type}`;
  banner.textContent = message;
  banner.hidden = false;
}

function hideBanner() {
  $('#dossierFeedbackBanner').hidden = true;
}

function renderArena() {
  const { arena } = state;
  if (!arena) return;
  const { readiness, markets, submissions, mode, headersPreview } = arena;

  $('#modeBadge').textContent = mode === 'live' ? 'LIVE DELPHI API' : 'DRY-RUN SIMULATOR';
  $('#modeBadge').className = `pill ${mode === 'live' ? 'pill-emerald' : 'pill-cyan'}`;

  $('#eligibilityBadge').textContent = readiness.eligible ? 'ELIGIBLE' : 'IN PROGRESS';
  $('#eligibilityBadge').className = `pill ${readiness.eligible ? 'pill-emerald' : 'pill-amber'}`;

  const circumference = 2 * Math.PI * 56;
  const offset = circumference * (1 - readiness.overallProgressPct / 100);
  $('#ringProgress').setAttribute('stroke-dashoffset', offset.toFixed(2));
  $('#ringPct').textContent = `${Math.round(readiness.overallProgressPct)}%`;

  $('#subCountVal').textContent = `${readiness.totalSubmissions} / ${readiness.minTotalSubmissions}`;
  $('#marketCountVal').textContent = `${readiness.distinctMarkets} / ${readiness.minDistinctMarkets}`;
  $('#agentIdVal').textContent = headersPreview?.['X-Agent-Id'] || 'delphi-evidence-miner-v1';

  const marketHtml = markets
    .map((m) => {
      const shiftSign = m.preview.probShift >= 0 ? '+' : '';
      const shiftClass = m.preview.probShift >= 0 ? 'accent-emerald' : 'accent-rose';
      const tensionPill =
        m.preview.tensionLevel === 'HIGH'
          ? 'pill-rose'
          : m.preview.tensionLevel === 'MODERATE'
            ? 'pill-amber'
            : 'pill-emerald';

      const pips = Array.from({ length: m.quota.limit }, (_, i) => {
        const cls = i < m.quota.used ? (m.quota.locked ? 'slot-pip locked' : 'slot-pip used') : 'slot-pip';
        return `<span class="${cls}"></span>`;
      }).join('');

      const quotaLabel = m.quota.locked
        ? `<span class="pill pill-rose">3/3 LOCKED</span>`
        : `<span class="mono tiny muted">${m.quota.used}/${m.quota.limit}</span>`;

      return `
        <tr>
          <td>
            <div class="mkt-title">${esc(m.title)}</div>
            <div class="mkt-meta mono">${esc(m.id)} · ${esc(m.category)} · ${m.preview.claimCount} sources</div>
          </td>
          <td class="mono">
            ${pct(m.priorProb, 0)} → <strong>${pct(m.preview.posteriorProb, 1)}</strong>
            <div class="tiny ${shiftClass}">${shiftSign}${(m.preview.probShift * 100).toFixed(1)}pp</div>
          </td>
          <td class="mono accent-emerald">+${m.preview.expectedBrierGain.toFixed(4)}</td>
          <td><span class="pill ${tensionPill}">${m.preview.tensionIndex.toFixed(2)} ${m.preview.tensionLevel}</span></td>
          <td>
            <div class="quota-slots">${pips} ${quotaLabel}</div>
          </td>
          <td class="right">
            <button class="btn btn-xs btn-secondary" data-open-market="${esc(m.id)}" type="button">Mine →</button>
          </td>
        </tr>
      `;
    })
    .join('');
  $('#marketTableBody').innerHTML = marketHtml;

  $('#ledgerCount').textContent = `${submissions.length} receipts`;
  const ledgerHtml = submissions
    .slice(0, 12)
    .map((s) => {
      const attChips = (s.attachments || [])
        .map((a) => `<span class="pill pill-slate mono">.${esc(a.extension)}</span>`)
        .join(' ');
      const statusClass = s.status === 'REPLAY_CACHED' ? 'pill-amber' : 'pill-emerald';
      return `
        <tr>
          <td class="mono">${esc(s.submissionId)}</td>
          <td class="mono">${esc(s.marketId)}</td>
          <td class="mono">${s.posteriorProb != null ? pct(s.posteriorProb, 1) : '—'}</td>
          <td class="mono muted">${esc((s.idempotencyKey || '').slice(0, 18))}…</td>
          <td>${attChips || '—'}</td>
          <td><span class="pill ${statusClass}">${esc(s.status)}</span></td>
        </tr>
      `;
    })
    .join('');
  $('#ledgerTableBody').innerHTML = ledgerHtml;

  // Populate market selects in Tab 2 and Tab 3
  const optionsHtml = markets
    .map(
      (m) =>
        `<option value="${esc(m.id)}" ${m.id === state.selectedMarketId ? 'selected' : ''}>${esc(m.id)} (${m.quota.used}/${m.quota.limit}) — ${esc(m.category)}</option>`
    )
    .join('');
  $('#marketSelect').innerHTML = optionsHtml;
  $('#calMarketSelect').innerHTML = optionsHtml;
}

function renderDossier() {
  const { mined } = state;
  if (!mined) return;

  const q = mined.quota;
  const badge = $('#dossierQuotaBadge');
  badge.textContent = q.locked ? `${q.used} / ${q.limit} QUOTA FULL` : `${q.used} / ${q.limit} OPEN (${q.remaining} left)`;
  badge.className = `pill ${q.locked ? 'pill-rose' : 'pill-emerald'}`;

  $('#claimSummaryBadge').textContent = `${mined.claims.length} claims · half-life ${mined.halfLifeDays}d`;

  $('#claimsList').innerHTML = mined.claims
    .map((c) => {
      const polClass =
        c.polarity === 'SUPPORTING' ? 'pill-emerald' : c.polarity === 'CONTRADICTING' ? 'pill-rose' : 'pill-slate';
      const llrSign = c.deltaLLR >= 0 ? '+' : '';
      return `
        <div class="claim-item">
          <div class="claim-top">
            <span class="claim-title">${esc(c.title)}</span>
            <span class="pill ${polClass} mono">${c.polarity} ${llrSign}${c.deltaLLR.toFixed(2)} LLR</span>
          </div>
          <p class="claim-excerpt">${esc(c.excerpt)}</p>
          <div class="claim-meta mono">
            <span>host: ${esc(c.host)}</span>
            <span>type: ${esc(c.sourceType)}</span>
            <span>cred: ${c.credibility.toFixed(2)}</span>
            <span>rec: ${c.recencyWeight.toFixed(2)} (${c.publishedDaysAgo}d)</span>
            <span>wt: ${c.effectiveWeight.toFixed(3)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  const headersLines = Object.entries(mined.requestHeaders || {})
    .map(([k, v]) => `${k}: ${v}`)
    .join('\n');
  $('#headersBox').textContent = headersLines;
  $('#evidenceNotePreview').textContent = mined.evidenceNote;

  $('#attachCount').textContent = String(mined.attachments.length);
  renderAttachmentPreview();

  const t = mined.contradictions;
  $('#contradictionStrip').innerHTML = `
    <strong>Contradiction Audit (${t.level} · Tension ${t.tensionIndex.toFixed(2)}):</strong>
    ${esc(t.advisory)}
  `;
}

function renderAttachmentPreview() {
  const { mined, activeAttachmentTab } = state;
  if (!mined || !mined.attachments?.length) return;
  const att =
    mined.attachments.find((a) => a.extension === activeAttachmentTab) || mined.attachments[0];
  $('#attTabCsv').classList.toggle('active', att.extension === 'csv');
  $('#attTabTxt').classList.toggle('active', att.extension === 'txt');
  $('#attachMetaBar').textContent = `${att.filename} · ${att.contentType} · ${att.sizeBytes} bytes · sha256=${att.sha256.slice(0, 20)}…`;
  $('#attachContentPreview').textContent = att.content;
}

function renderCalibration() {
  const { mined } = state;
  if (!mined) return;
  const { calibration, contradictions } = mined;

  $('#kpiPrior').textContent = pct(calibration.priorProb, 1);
  $('#kpiPosterior').textContent = pct(calibration.posteriorProb, 1);
  const dL = calibration.totalLogOddsShift;
  $('#kpiDeltaL').textContent = `${dL >= 0 ? '+' : ''}${dL.toFixed(3)}`;
  $('#kpiDeltaL').className = `mono ${dL >= 0 ? 'accent-emerald' : 'accent-rose'}`;
  $('#kpiBrierGain').textContent = `+${calibration.scoring.expectedBrierGain.toFixed(5)}`;
  $('#kpiKlGain').textContent = `+${calibration.scoring.expectedLogLossGain.toFixed(5)}`;
  $('#kpiTension').textContent = `${contradictions.tensionIndex.toFixed(2)} ${contradictions.level}`;
  $('#ciLabel').textContent = `90% CI: [${pct(calibration.credibleInterval90[0], 1)}, ${pct(calibration.credibleInterval90[1], 1)}]`;
  $('#tensionFactorBadge').textContent = `Dampen ×${calibration.tensionFactor.toFixed(2)}`;
  $('#tensionAdvisory').textContent = contradictions.advisory;

  renderTrajectorySvg(calibration);
  renderScoringSvg(calibration);

  if (contradictions.conflictPairs.length === 0) {
    $('#conflictPairsBox').innerHTML = `<div class="conflict-card muted">No material opposing claim pairs detected for this market.</div>`;
  } else {
    $('#conflictPairsBox').innerHTML = contradictions.conflictPairs
      .slice(0, 2)
      .map(
        (pair) => `
        <div class="conflict-card">
          <div><span class="accent-emerald mono">[+]</span> ${esc(pair.supportingTitle)}</div>
          <div><span class="accent-rose mono">[-]</span> ${esc(pair.contradictingTitle)}</div>
          <div class="muted tiny mono" style="margin-top:3px">severity=${pair.severity.toFixed(3)} · overlap: ${esc((pair.sharedTerms || []).join(', ') || 'macro/policy')}</div>
        </div>
      `
      )
      .join('');
  }
}

function renderTrajectorySvg(calibration) {
  const W = 680;
  const H = 240;
  const pad = { top: 22, right: 34, bottom: 42, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const steps = calibration.trajectory;
  const maxStep = Math.max(1, steps.length - 1);
  const xFor = (i) => pad.left + (i / maxStep) * plotW;
  const yFor = (p) => pad.top + (1 - p) * plotH;

  const gridLines = [0, 0.25, 0.5, 0.75, 1]
    .map((p) => {
      const y = yFor(p);
      return `
        <line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="${p === 0.5 ? '4 4' : '2 4'}" />
        <text x="${pad.left - 8}" y="${y + 3}" text-anchor="end" fill="#8ca0bc" font-size="10" font-family="ui-monospace, monospace">${Math.round(p * 100)}%</text>
      `;
    })
    .join('');

  const [ciLow, ciHigh] = calibration.credibleInterval90;
  const ciBandY1 = yFor(ciHigh);
  const ciBandY2 = yFor(ciLow);
  const lastX = xFor(maxStep);

  const linePts = steps.map((s, i) => `${xFor(i).toFixed(1)},${yFor(s.prob).toFixed(1)}`).join(' ');
  const areaPts = `${pad.left},${yFor(steps[0].prob).toFixed(1)} ${linePts} ${lastX.toFixed(1)},${(pad.top + plotH).toFixed(1)} ${pad.left},${(pad.top + plotH).toFixed(1)}`;

  const nodes = steps
    .map((s, i) => {
      const cx = xFor(i);
      const cy = yFor(s.prob);
      const fill =
        s.polarity === 'PRIOR'
          ? '#94a3b8'
          : s.polarity === 'SUPPORTING'
            ? '#10b981'
            : s.polarity === 'CONTRADICTING'
              ? '#f43f5e'
              : '#38bdf8';
      const label = i === 0 ? 'Prior' : `C${i}`;
      const deltaTxt = i === 0 ? pct(s.prob, 0) : `${s.deltaLLR >= 0 ? '+' : ''}${s.deltaLLR.toFixed(2)}`;
      return `
        <circle cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5" fill="${fill}" stroke="#070b12" stroke-width="2" />
        <text x="${cx.toFixed(1)}" y="${(cy - 10).toFixed(1)}" text-anchor="middle" fill="#e2e8f0" font-size="10" font-family="ui-monospace, monospace">${pct(s.prob, 1)}</text>
        <text x="${cx.toFixed(1)}" y="${H - 22}" text-anchor="middle" fill="#cbd5e1" font-size="10" font-family="ui-monospace, monospace">${label}</text>
        <text x="${cx.toFixed(1)}" y="${H - 9}" text-anchor="middle" fill="${fill}" font-size="9.5" font-family="ui-monospace, monospace">${deltaTxt}</text>
      `;
    })
    .join('');

  $('#trajectoryChartWrap').innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Bayesian Probability Trajectory">
      <defs>
        <linearGradient id="trajGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.24" />
          <stop offset="100%" stop-color="#38bdf8" stop-opacity="0.01" />
        </linearGradient>
      </defs>
      ${gridLines}
      <rect x="${(lastX - 24).toFixed(1)}" y="${ciBandY1.toFixed(1)}" width="48" height="${Math.max(4, ciBandY2 - ciBandY1).toFixed(1)}" rx="5" fill="rgba(167,139,250,0.18)" stroke="rgba(167,139,250,0.5)" stroke-dasharray="3 2" />
      <polygon points="${areaPts}" fill="url(#trajGrad)" />
      <polyline points="${linePts}" fill="none" stroke="#38bdf8" stroke-width="2.5" stroke-linejoin="round" />
      ${nodes}
    </svg>
  `;
}

function renderScoringSvg(calibration) {
  const W = 470;
  const H = 240;
  const pad = { top: 28, right: 20, bottom: 42, left: 46 };
  const plotW = W - pad.left - pad.right;
  const plotH = H - pad.top - pad.bottom;

  const sc = calibration.scoring;
  const groups = [
    { label: 'Expected (E[BS])', prior: sc.priorExpectedBrier, post: sc.posteriorExpectedBrier },
    { label: 'If Outcome YES', prior: sc.ifYes.priorBrier, post: sc.ifYes.posteriorBrier },
    { label: 'If Outcome NO', prior: sc.ifNo.priorBrier, post: sc.ifNo.posteriorBrier }
  ];

  const maxVal = Math.max(0.45, ...groups.flatMap((g) => [g.prior, g.post])) * 1.12;
  const yFor = (v) => pad.top + plotH - (v / maxVal) * plotH;

  const grid = [0, 0.25, 0.5, 0.75, 1]
    .map((f) => {
      const val = maxVal * f;
      const y = yFor(val);
      return `
        <line x1="${pad.left}" y1="${y.toFixed(1)}" x2="${W - pad.right}" y2="${y.toFixed(1)}" stroke="rgba(148,163,184,0.14)" stroke-dasharray="2 4" />
        <text x="${pad.left - 8}" y="${(y + 3).toFixed(1)}" text-anchor="end" fill="#8ca0bc" font-size="9.5" font-family="ui-monospace, monospace">${val.toFixed(2)}</text>
      `;
    })
    .join('');

  const groupWidth = plotW / groups.length;
  const barW = 36;

  const bars = groups
    .map((g, idx) => {
      const cx = pad.left + groupWidth * idx + groupWidth / 2;
      const yP = yFor(g.prior);
      const hP = pad.top + plotH - yP;
      const yQ = yFor(g.post);
      const hQ = pad.top + plotH - yQ;
      return `
        <rect x="${(cx - barW - 4).toFixed(1)}" y="${yP.toFixed(1)}" width="${barW}" height="${Math.max(2, hP).toFixed(1)}" rx="4" fill="rgba(148,163,184,0.45)" />
        <text x="${(cx - barW / 2 - 4).toFixed(1)}" y="${(yP - 6).toFixed(1)}" text-anchor="middle" fill="#cbd5e1" font-size="9.5" font-family="ui-monospace, monospace">${g.prior.toFixed(3)}</text>

        <rect x="${(cx + 4).toFixed(1)}" y="${yQ.toFixed(1)}" width="${barW}" height="${Math.max(2, hQ).toFixed(1)}" rx="4" fill="#10b981" />
        <text x="${(cx + barW / 2 + 4).toFixed(1)}" y="${(yQ - 6).toFixed(1)}" text-anchor="middle" fill="#6ee7b7" font-size="9.5" font-family="ui-monospace, monospace">${g.post.toFixed(3)}</text>

        <text x="${cx.toFixed(1)}" y="${H - 16}" text-anchor="middle" fill="#cbd5e1" font-size="10.5">${g.label}</text>
      `;
    })
    .join('');

  $('#scoringChartWrap').innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Brier Score Comparison">
      <rect x="${pad.left}" y="6" width="10" height="10" rx="2" fill="rgba(148,163,184,0.45)" />
      <text x="${pad.left + 15}" y="15" fill="#cbd5e1" font-size="10">Market Prior</text>
      <rect x="${pad.left + 100}" y="6" width="10" height="10" rx="2" fill="#10b981" />
      <text x="${pad.left + 115}" y="15" fill="#6ee7b7" font-size="10">Calibrated Posterior</text>
      ${grid}
      ${bars}
    </svg>
  `;
}

function renderFeedback() {
  if (!state.feedback) return;
  const { highlights } = state.feedback;

  $('#feedbackPreviewList').innerHTML = highlights
    .slice(0, 2)
    .map((item) => {
      const sevClass = item.severity === 'HIGH' ? 'pill-rose' : item.severity === 'MEDIUM' ? 'pill-amber' : 'pill-cyan';
      return `
        <div class="fb-mini-item">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:center;margin-bottom:2px">
            <strong>${esc(item.id)} · ${esc(item.title)}</strong>
            <span class="pill ${sevClass}">${esc(item.severity)}</span>
          </div>
          <div class="muted tiny">${esc(item.summary)}</div>
        </div>
      `;
    })
    .join('');

  $('#feedbackModalBody').innerHTML = highlights
    .map((item) => {
      const sevClass = item.severity === 'HIGH' ? 'pill-rose' : item.severity === 'MEDIUM' ? 'pill-amber' : 'pill-cyan';
      return `
        <article class="fb-card">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px">
            <span class="mono tiny accent-cyan">${esc(item.id)} · ${esc(item.category)}</span>
            <span class="pill ${sevClass}">${esc(item.severity)}</span>
          </div>
          <h3>${esc(item.title)}</h3>
          <p>${esc(item.summary)}</p>
        </article>
      `;
    })
    .join('');
}

async function refreshArena() {
  state.arena = await api('/api/arena');
  renderArena();
}

async function runMine(marketId = state.selectedMarketId) {
  state.selectedMarketId = marketId;
  const halfLifeDays = Number($('#halfLifeRange').value || 14);
  const extraRawNotes = $('#extraNotesInput').value || '';
  state.mined = await api('/api/mine', {
    method: 'POST',
    body: JSON.stringify({ marketId, halfLifeDays, extraRawNotes })
  });
  $('#marketSelect').value = marketId;
  $('#calMarketSelect').value = marketId;
  renderDossier();
  renderCalibration();
}

async function submitCurrentDossier(isReplayTest = false) {
  if (!state.mined) return;
  hideBanner();
  try {
    const res = await api('/api/submissions', {
      method: 'POST',
      body: JSON.stringify({
        marketId: state.mined.marketId,
        evidenceNote: state.mined.evidenceNote,
        citedUrls: state.mined.citedUrls,
        attachments: state.mined.attachments,
        priorProb: state.mined.calibration.priorProb,
        posteriorProb: state.mined.calibration.posteriorProb,
        expectedBrierGain: state.mined.calibration.scoring.expectedBrierGain
      })
    });
    const r = res.receipt;
    if (r.idempotentReplay) {
      showBanner(
        'warn',
        `IDEMPOTENT REPLAY CACHED (${r.submissionId}) — Identical SHA-256 key ${r.idempotencyKey.slice(0, 16)}… returned cached receipt without consuming extra market quota.`
      );
    } else {
      showBanner(
        'ok',
        `COMMITTED (${r.submissionId}) — ${r.attachments.length} attachments validated · SHA-256 key ${r.idempotencyKey.slice(0, 16)}… · Total Arena submissions: ${res.readiness.totalSubmissions}/${res.readiness.minTotalSubmissions}.`
      );
    }
    await refreshArena();
    await runMine(state.selectedMarketId);
    if (isReplayTest && !r.idempotentReplay) {
      // Immediately re-submit exact same payload to demonstrate quota-neutral replay
      await submitCurrentDossier(false);
    }
  } catch (err) {
    showBanner('err', `GUARDRAIL BLOCKED [${err.code || 'ERROR'}]: ${err.message}`);
  }
}

async function testInvalidExtensionGuard() {
  if (!state.mined) return;
  try {
    await api('/api/submissions', {
      method: 'POST',
      body: JSON.stringify({
        marketId: state.mined.marketId,
        evidenceNote: state.mined.evidenceNote,
        citedUrls: state.mined.citedUrls,
        attachments: [
          ...state.mined.attachments,
          { filename: 'malicious-payload.exe', content: 'MZ...' }
        ]
      })
    });
  } catch (err) {
    showBanner('err', `ATTACHMENT GUARDRAIL VERIFIED [${err.code}]: ${err.message}`);
  }
}

function wireEvents() {
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchTab(btn.dataset.tab));
  });

  $('#marketTableBody').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-open-market]');
    if (!btn) return;
    hideBanner();
    await runMine(btn.dataset.openMarket);
    switchTab('dossier');
  });

  $('#marketSelect').addEventListener('change', async (ev) => {
    hideBanner();
    await runMine(ev.target.value);
  });

  $('#calMarketSelect').addEventListener('change', async (ev) => {
    await runMine(ev.target.value);
  });

  $('#halfLifeRange').addEventListener('input', (ev) => {
    $('#halfLifeLabel').textContent = `${ev.target.value}d`;
  });

  $('#mineBtn').addEventListener('click', async () => {
    hideBanner();
    await runMine(state.selectedMarketId);
    showBanner('ok', `Re-mined ${state.mined.claims.length} claims — Posterior calibrated to ${pct(state.mined.calibration.posteriorProb, 1)} (ΔBrier +${state.mined.calibration.scoring.expectedBrierGain.toFixed(5)}).`);
  });

  $('#submitBtn').addEventListener('click', () => submitCurrentDossier(false));
  $('#replayBtn').addEventListener('click', () => submitCurrentDossier(true));
  $('#testInvalidExtBtn').addEventListener('click', testInvalidExtensionGuard);

  $('#attTabCsv').addEventListener('click', () => {
    state.activeAttachmentTab = 'csv';
    renderAttachmentPreview();
  });
  $('#attTabTxt').addEventListener('click', () => {
    state.activeAttachmentTab = 'txt';
    renderAttachmentPreview();
  });

  $('#resetSimBtn').addEventListener('click', async () => {
    await api('/api/reset', { method: 'POST' });
    hideBanner();
    await refreshArena();
    await runMine(state.selectedMarketId);
  });

  // Modals
  $('#openProbeBtn').addEventListener('click', () => {
    $('#probeModal').hidden = false;
  });
  $('#closeProbeBtn').addEventListener('click', () => {
    $('#probeModal').hidden = true;
  });
  $('#clearProbeKeyBtn').addEventListener('click', () => {
    $('#probeApiKey').value = '';
    $('#probeOutput').textContent = 'Form token cleared from memory.';
  });
  $('#probeForm').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    $('#probeOutput').textContent = 'Probing live Delphi endpoint (RAM-only)…';
    try {
      const res = await api('/api/probe', {
        method: 'POST',
        body: JSON.stringify({
          apiBase: $('#probeApiBase').value,
          apiKey: $('#probeApiKey').value,
          agentId: $('#probeAgentId').value,
          agentHarness: $('#probeAgentHarness').value,
          agentModel: $('#probeAgentModel').value
        })
      });
      $('#probeOutput').textContent = JSON.stringify(res, null, 2);
    } catch (err) {
      $('#probeOutput').textContent = `Probe error: ${err.message}`;
    }
  });

  const openFb = () => {
    $('#feedbackModal').hidden = false;
  };
  $('#openFeedbackBtn').addEventListener('click', openFb);
  $('#openFeedbackFromCal').addEventListener('click', openFb);
  $('#closeFeedbackBtn').addEventListener('click', () => {
    $('#feedbackModal').hidden = true;
  });

  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      $('#probeModal').hidden = true;
      $('#feedbackModal').hidden = true;
    }
  });
}

async function boot() {
  wireEvents();
  const params = new URLSearchParams(window.location.search);
  const initialTab = params.get('tab') || 'arena';
  const initialMarket = params.get('market') || 'mkt-frontier-swe-bench-85';
  state.selectedMarketId = initialMarket;

  await refreshArena();
  state.feedback = await api('/api/feedback-report');
  renderFeedback();
  await runMine(state.selectedMarketId);
  switchTab(initialTab);
}

boot().catch((err) => {
  console.error('Boot failed:', err);
});
