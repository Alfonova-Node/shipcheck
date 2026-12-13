import { invoke, router, view } from '@forge/bridge';

const BAND_COLORS = {
  READY: '#22a06b',
  CAUTION: '#e2b203',
  AT_RISK: '#f18d13',
  BLOCKED: '#e2483d',
  UNKNOWN: '#8590a2',
};

const TONE_CLASS = {
  success: 'pill--success',
  warning: 'pill--warning',
  danger: 'pill--danger',
  neutral: '',
};

const state = {
  context: null,
  issueKey: null,
  issue: null,
  versions: [],
  selectedVersion: null,
  report: null,
  loading: true,
  error: null,
  toast: null,
};

const app = document.getElementById('app');

function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char];
  });
}

function siteUrl() {
  const context = state.context || {};
  return (
    context.siteUrl ||
    context.extension?.siteUrl ||
    context.jira?.siteUrl ||
    null
  );
}

async function openIssue(key) {
  const base = siteUrl();
  if (base) {
    try {
      await router.open(`${base.replace(/\/$/, '')}/browse/${key}`);
      return;
    } catch (error) {
      console.warn('router.open failed', error);
    }
  }
  await copyText(key, `Copied ${key}`);
}

async function copyText(text, message) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(message || 'Copied');
  } catch (error) {
    console.warn('clipboard failed', error);
    showToast(text);
  }
}

function showToast(message) {
  state.toast = message;
  render();
  window.clearTimeout(showToast.timer);
  showToast.timer = window.setTimeout(() => {
    state.toast = null;
    render();
  }, 2200);
}

async function init() {
  try {
    state.context = await view.getContext();
    state.issueKey =
      state.context?.extension?.issue?.key || state.context?.issueKey || null;
    if (!state.issueKey) throw new Error('Could not find the current issue in this context.');
    await loadIssue();
  } catch (error) {
    state.loading = false;
    state.error = error.message || String(error);
    render();
  }
}

async function loadIssue() {
  state.loading = true;
  state.error = null;
  render();
  try {
    const issue = await invoke('getIssueContext', { issueKey: state.issueKey });
    state.issue = issue;
    state.versions = issue.versions || [];
    const unreleased = state.versions.find((version) => !version.released);
    state.selectedVersion = unreleased?.name || state.versions[0]?.name || null;
    if (state.selectedVersion) {
      await loadReport();
    } else {
      state.loading = false;
      render();
    }
  } catch (error) {
    state.loading = false;
    state.error = error.message || String(error);
    render();
  }
}

async function loadReport() {
  if (!state.issue?.projectKey || !state.selectedVersion) return;
  state.loading = true;
  state.error = null;
  render();
  try {
    state.report = await invoke('getReadiness', {
      projectKey: state.issue.projectKey,
      versionName: state.selectedVersion,
    });
  } catch (error) {
    state.report = null;
    state.error = error.message || String(error);
  } finally {
    state.loading = false;
    render();
  }
}

function reportToMarkdown(report) {
  const lines = [
    `## ShipCheck - ${state.issue?.projectKey || ''} ${report.versionName}`,
    '',
    `**Score: ${report.score}/100 (${report.band} - ${report.bandLabel})**`,
    '',
    `${report.totals.open} open / ${report.totals.issues} total issues.`,
  ];
  if (report.factors.length) {
    lines.push('', '### Risk factors');
    for (const factor of report.factors) {
      lines.push(
        `- **${factor.label}** (-${factor.impact}): ${factor.evidence.map((issue) => issue.key).join(', ')}`,
      );
    }
  }
  lines.push('', `_Generated ${new Date(report.generatedAt).toLocaleString()}_`);
  return lines.join('\n');
}

function header() {
  return `
    <div class="header">
      <div class="logo" aria-hidden="true">S</div>
      <div>
        <h1 class="header__title">ShipCheck</h1>
        <p class="header__subtitle">Release readiness, with evidence</p>
      </div>
    </div>
  `;
}

function skeleton() {
  return `
    <div class="skeleton" role="status" aria-label="Loading release readiness">
      <div class="skeleton__line skeleton__line--short"></div>
      <div class="skeleton__ring"></div>
      <div class="skeleton__line"></div>
      <div class="skeleton__line"></div>
    </div>
  `;
}

function emptyState(title, text) {
  return `
    <div class="card empty">
      <div class="empty__icon" aria-hidden="true">&#128230;</div>
      <p class="empty__title">${esc(title)}</p>
      <p class="empty__text">${esc(text)}</p>
    </div>
  `;
}

function versionBar() {
  if (!state.versions.length) return '';
  const options = state.versions
    .map(
      (version) =>
        `<option value="${esc(version.name)}" ${
          version.name === state.selectedVersion ? 'selected' : ''
        }>${esc(version.name)}${version.released ? ' (released)' : ''}</option>`,
    )
    .join('');
  return `
    <div class="version-bar">
      <select class="select" id="version-select" aria-label="Fix version">
        ${options}
      </select>
      <button class="button" id="refresh" title="Reload from Jira" ${
        state.loading ? 'disabled' : ''
      }>Refresh</button>
    </div>
  `;
}

function scoreCard(report) {
  const pct = report.score === null ? 0 : report.score;
  const color = BAND_COLORS[report.band] || BAND_COLORS.UNKNOWN;
  const pillClass = TONE_CLASS[report.tone] || '';
  return `
    <section class="card" aria-label="Readiness score">
      <div class="score">
        <div class="score-ring" style="--pct:${pct};--ring:${color}" role="img" aria-label="Score ${pct} out of 100">
          <div class="score-ring__inner">
            <div class="score-ring__value">${report.score === null ? '–' : report.score}</div>
            <div class="score-ring__max">/ 100</div>
          </div>
        </div>
        <div class="score-meta">
          <span class="pill ${pillClass}">${esc(report.bandLabel)}</span>
          <p class="score-summary">${esc(report.summary)}</p>
          <div class="totals">
            <div class="total"><div class="total__value">${report.totals.open}</div><div class="total__label">Open</div></div>
            <div class="total"><div class="total__value">${report.totals.done}</div><div class="total__label">Done</div></div>
            <div class="total"><div class="total__value">${report.totals.blocking}</div><div class="total__label">Blocking</div></div>
          </div>
        </div>
      </div>
    </section>
  `;
}

function factorsCard(report) {
  if (!report.factors.length) {
    return `
      <section class="card">
        <h2 class="section-title">Risk factors</h2>
        <p class="score-summary">No risk factors detected. Keep the release notes honest.</p>
      </section>
    `;
  }
  const rows = report.factors
    .map(
      (factor) => `
        <div class="factor">
          <div class="factor__head">
            <span class="factor__dot factor__dot--${esc(factor.severity)}" aria-hidden="true"></span>
            <span class="factor__label">${esc(factor.label)}</span>
            <span class="factor__impact">-${factor.impact}</span>
          </div>
          <div class="factor__count">${factor.count} issue${factor.count === 1 ? '' : 's'}</div>
          <div class="evidence">
            ${factor.evidence
              .map(
                (issue) =>
                  `<button class="issue-chip" data-issue="${esc(issue.key)}" title="${esc(
                    `${issue.key} - ${issue.summary} (${issue.status})`,
                  )}">${esc(issue.key)}</button>`,
              )
              .join('')}
          </div>
        </div>
      `,
    )
    .join('');
  return `
    <section class="card">
      <h2 class="section-title"><span>Risk factors</span><span>${report.factors.length}</span></h2>
      ${rows}
    </section>
  `;
}

function footer(report) {
  return `
    <div class="footer">
      <span>${report ? `Updated ${esc(new Date(report.generatedAt).toLocaleString())}` : ''}</span>
      <span class="footer__actions">
        ${
          report
            ? '<button class="link-button" id="copy-report">Copy report</button>'
            : ''
        }
      </span>
    </div>
  `;
}

function toast() {
  if (!state.toast) return '';
  return `<div class="pill pill--success" role="status" style="position:fixed;bottom:12px;left:50%;transform:translateX(-50%);box-shadow:var(--shadow);z-index:10">${esc(
    state.toast,
  )}</div>`;
}

function render() {
  let body = '';

  if (!state.issue && state.loading) {
    body = skeleton();
  } else if (!state.issue) {
    body = state.error
      ? `<div class="error" role="alert">${esc(state.error)}</div>
         <button class="button button--primary" id="retry">Retry</button>`
      : emptyState('Nothing to check yet', 'Open this panel from a Jira issue.');
  } else {
    body += versionBar();

    if (state.error) {
      body += `<div class="error" role="alert">${esc(state.error)}</div>`;
    }

    if (state.loading) {
      body += skeleton();
    } else if (!state.versions.length) {
      body += emptyState(
        'No fix version on this issue',
        'Add a fix version in Jira, then refresh. ShipCheck scores the whole version, not a single issue.',
      );
    } else if (state.report) {
      body += scoreCard(state.report);
      body += factorsCard(state.report);
      body += footer(state.report);
    } else if (!state.error) {
      body += emptyState('No report yet', 'Pick a version and refresh.');
    }

    if (!state.versions.length && !state.loading) {
      body += `<button class="button" id="refresh" style="margin-top:10px">Refresh</button>`;
    }
  }

  app.innerHTML = `${header()}${body}${toast()}`;

  const select = document.getElementById('version-select');
  if (select) {
    select.addEventListener('change', (event) => {
      state.selectedVersion = event.target.value;
      loadReport();
    });
  }

  const refresh = document.getElementById('refresh');
  if (refresh) {
    refresh.addEventListener('click', () => {
      state.report = null;
      loadIssue();
    });
  }

  const retry = document.getElementById('retry');
  if (retry) {
    retry.addEventListener('click', init);
  }

  const copy = document.getElementById('copy-report');
  if (copy) {
    copy.addEventListener('click', () => {
      copyText(reportToMarkdown(state.report), 'Report copied');
    });
  }

  for (const chip of app.querySelectorAll('.issue-chip')) {
    chip.addEventListener('click', () => openIssue(chip.dataset.issue));
  }
}

init();
