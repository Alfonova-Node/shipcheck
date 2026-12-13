/**
 * ShipCheck core scoring engine.
 *
 * This module is deliberately pure: it receives already-normalized Jira issues
 * and returns a transparent, reproducible readiness report. Every point that is
 * deducted can be traced back to a Jira issue, which is what makes the report
 * explainable to a release manager (and to a Rovo agent).
 */

const DAY_MS = 24 * 60 * 60 * 1000;

const PRIORITY_RANK = {
  Blocker: 5,
  Highest: 5,
  Critical: 4,
  High: 4,
  Medium: 3,
  Low: 2,
  Lowest: 1,
  Trivial: 1,
};

const DONE_STATUSES = new Set([
  'done',
  'closed',
  'resolved',
  'completed',
  'cancelled',
  'canceled',
  'won\'t do',
  'wont do',
]);

export const BANDS = [
  { min: 85, id: 'READY', label: 'Ready to ship', tone: 'success' },
  { min: 70, id: 'CAUTION', label: 'Ship with caution', tone: 'warning' },
  { min: 50, id: 'AT_RISK', label: 'At risk', tone: 'warning' },
  { min: 0, id: 'BLOCKED', label: 'Blocked', tone: 'danger' },
];

export function bandForScore(score) {
  if (score === null || score === undefined) {
    return { id: 'UNKNOWN', label: 'No data', tone: 'neutral' };
  }
  return BANDS.find((band) => score >= band.min) ?? BANDS[BANDS.length - 1];
}

function toDate(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function priorityOf(issue) {
  return issue.priority || 'Medium';
}

function priorityRank(issue) {
  return PRIORITY_RANK[priorityOf(issue)] ?? 3;
}

function isDone(issue) {
  if (issue.done === true) return true;
  if (issue.statusCategory && String(issue.statusCategory).toLowerCase() === 'done') return true;
  return DONE_STATUSES.has(String(issue.status || '').toLowerCase());
}

function hasLabel(issue, ...labels) {
  const owned = new Set((issue.labels || []).map((label) => String(label).toLowerCase()));
  return labels.some((label) => owned.has(label));
}

function isHighPriority(issue) {
  return priorityRank(issue) >= 4;
}

/**
 * Normalize a raw Jira issue (REST v3 shape) into the small shape the engine
 * needs. Kept separate so it can be unit tested with fixtures.
 */
export function normalizeIssue(raw) {
  const fields = raw.fields || raw;
  const links = fields.issuelinks || [];

  const blockedBy = [];
  for (const link of links) {
    const type = link.type?.name || '';
    if (!['Blocks', 'Dependency', 'Depends'].includes(type)) continue;
    const linked = link.inwardIssue || link.outwardIssue;
    if (!linked) continue;
    const linkedFields = linked.fields || {};
    const status = linkedFields.status?.name || linked.status || 'Unknown';
    const category = linkedFields.status?.statusCategory?.key || linked.statusCategory || '';
    blockedBy.push({
      key: linked.key,
      summary: linkedFields.summary || linked.summary || '',
      status,
      done: category === 'done' || DONE_STATUSES.has(String(status).toLowerCase()),
    });
  }

  return {
    key: raw.key,
    summary: fields.summary || '',
    status: fields.status?.name || 'Unknown',
    statusCategory: fields.status?.statusCategory?.key || fields.statusCategory || '',
    issueType: fields.issuetype?.name || 'Task',
    priority: fields.priority?.name || 'Medium',
    labels: fields.labels || [],
    assignee: fields.assignee?.displayName || fields.assignee?.accountId || null,
    updated: fields.updated || null,
    duedate: fields.duedate || null,
    created: fields.created || null,
    blockedBy,
  };
}

function factorDefinitions() {
  return [
    {
      id: 'blockers',
      label: 'Unresolved release blockers',
      weight: 18,
      cap: 45,
      severity: 'critical',
      match: (issue) =>
        !isDone(issue) &&
        (priorityOf(issue) === 'Blocker' ||
          priorityOf(issue) === 'Highest' ||
          hasLabel(issue, 'blocker', 'release-blocker', 'release_blocker')),
    },
    {
      id: 'incidents',
      label: 'Open incidents in this release',
      weight: 12,
      cap: 24,
      severity: 'critical',
      match: (issue) =>
        !isDone(issue) &&
        (issue.issueType === 'Incident' || hasLabel(issue, 'incident', 'sev1', 'sev-1')),
    },
    {
      id: 'critical_bugs',
      label: 'Open high-priority bugs',
      weight: 10,
      cap: 30,
      severity: 'high',
      match: (issue) =>
        !isDone(issue) &&
        issue.issueType === 'Bug' &&
        isHighPriority(issue),
    },
    {
      id: 'blocked_links',
      label: 'Issues blocked by unfinished work',
      weight: 6,
      cap: 18,
      severity: 'high',
      match: (issue) => !isDone(issue) && issue.blockedBy.some((linked) => !linked.done),
    },
    {
      id: 'overdue',
      label: 'Overdue open issues',
      weight: 3,
      cap: 9,
      severity: 'medium',
      match: (issue, today) => {
        if (isDone(issue)) return false;
        const due = toDate(issue.duedate);
        return Boolean(due && due < today);
      },
    },
    {
      id: 'stale',
      label: 'In progress with no update for 14+ days',
      weight: 2,
      cap: 8,
      severity: 'medium',
      match: (issue, today) => {
        if (isDone(issue)) return false;
        if (String(issue.statusCategory).toLowerCase() !== 'indeterminate') return false;
        const updated = toDate(issue.updated);
        return Boolean(updated && today.getTime() - updated.getTime() > 14 * DAY_MS);
      },
    },
    {
      id: 'unassigned',
      label: 'Unassigned high-priority issues',
      weight: 3,
      cap: 6,
      severity: 'medium',
      match: (issue) => !isDone(issue) && !issue.assignee && isHighPriority(issue),
    },
  ];
}

function evidenceFor(issue) {
  return {
    key: issue.key,
    summary: issue.summary,
    status: issue.status,
    priority: priorityOf(issue),
    issueType: issue.issueType,
    assignee: issue.assignee,
    path: `/browse/${issue.key}`,
  };
}

/**
 * Compute a readiness report.
 *
 * @param {object} input
 * @param {string} input.versionName
 * @param {string} [input.projectKey]
 * @param {Array} input.issues normalized issues (see normalizeIssue)
 * @param {Date} [input.today]
 */
export function computeReadiness({ versionName, projectKey, issues = [], today = new Date() }) {
  const normalized = issues.map((issue) => (issue.fields ? normalizeIssue(issue) : issue));
  const open = normalized.filter((issue) => !isDone(issue));
  const factors = [];
  const claimed = new Set();

  for (const definition of factorDefinitions()) {
    const matches = [];
    for (const issue of normalized) {
      if (claimed.has(issue.key)) continue;
      if (definition.match(issue, today)) matches.push(issue);
    }
    for (const issue of matches) claimed.add(issue.key);

    const count = matches.length;
    const impact = Math.min(count * definition.weight, definition.cap);
    if (count > 0) {
      factors.push({
        id: definition.id,
        label: definition.label,
        severity: definition.severity,
        weight: definition.weight,
        count,
        impact,
        evidence: matches.slice(0, 8).map(evidenceFor),
      });
    }
  }

  factors.sort((a, b) => b.impact - a.impact);
  const totalImpact = factors.reduce((sum, factor) => sum + factor.impact, 0);
  const hasIssues = normalized.length > 0;
  const score = hasIssues ? Math.max(0, Math.min(100, 100 - totalImpact)) : null;
  const band = bandForScore(score);

  const missingPriority = normalized.filter((issue) => !issue.priority).length;
  const confidence =
    !hasIssues || missingPriority / Math.max(normalized.length, 1) > 0.3
      ? 'low'
      : open.length > 50
        ? 'medium'
        : 'high';

  const summary = !hasIssues
    ? `No issues found in version ${versionName}. Check the version name.`
    : score >= 85
      ? `${open.length} open issue(s), no major risk factors. ${band.label}.`
      : `${open.length} open issue(s) and ${factors.length} risk factor(s). ${band.label}.`;

  return {
    projectKey: projectKey || null,
    versionName,
    generatedAt: new Date().toISOString(),
    score,
    band: band.id,
    bandLabel: band.label,
    tone: band.tone,
    summary,
    confidence,
    totals: {
      issues: normalized.length,
      done: normalized.length - open.length,
      open: open.length,
      blocking: factors.filter((factor) => factor.severity === 'critical').reduce((sum, f) => sum + f.count, 0),
    },
    factors,
    topRisks: factors.slice(0, 3),
  };
}

/** Plain-text rendering used by the Rovo action / MCP tool response. */
export function formatReadinessForAgent(report) {
  if (!report || report.score === null) {
    return `No issues found for version ${report?.versionName ?? 'unknown'}. Ask the user to confirm the version name.`;
  }
  const lines = [
    `ShipCheck - ${report.projectKey ? `${report.projectKey} ` : ''}${report.versionName}`,
    `Score: ${report.score}/100 (${report.band} - ${report.bandLabel})`,
    `Issues: ${report.totals.issues} total, ${report.totals.open} open, ${report.totals.done} done`,
    '',
    'Risk factors:',
  ];
  if (report.factors.length === 0) lines.push('- none');
  for (const factor of report.factors) {
    lines.push(
      `- ${factor.label}: -${factor.impact} points (${factor.count} issue(s)) -> ${factor.evidence
        .map((issue) => issue.key)
        .join(', ')}`,
    );
  }
  lines.push('', 'Use the issue keys above as evidence. Never claim the release is ready when the score is below 70.');
  return lines.join('\n');
}
