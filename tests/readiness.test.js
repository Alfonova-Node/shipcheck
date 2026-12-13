import assert from 'node:assert/strict';
import test from 'node:test';
import { bandForScore, computeReadiness, formatReadinessForAgent, normalizeIssue } from '../src/readiness.js';

const TODAY = new Date('2026-12-13T00:00:00Z');

function issue(overrides = {}) {
  return {
    key: 'PAY-1',
    summary: 'Sample issue',
    status: 'In Progress',
    statusCategory: 'indeterminate',
    issueType: 'Task',
    priority: 'Medium',
    labels: [],
    assignee: 'Ann',
    updated: '2026-12-10T00:00:00Z',
    duedate: null,
    blockedBy: [],
    ...overrides,
  };
}

function report(issues) {
  return computeReadiness({ projectKey: 'PAY', versionName: '2.4.0', issues, today: TODAY });
}

test('a version with only finished work scores 100 and is READY', () => {
  const result = report([
    issue({ key: 'PAY-1', status: 'Done', statusCategory: 'done' }),
    issue({ key: 'PAY-2', status: 'Done', statusCategory: 'done', issueType: 'Bug', priority: 'Highest' }),
  ]);
  assert.equal(result.score, 100);
  assert.equal(result.band, 'READY');
  assert.equal(result.factors.length, 0);
});

test('an empty version returns no score instead of pretending it is ready', () => {
  const result = report([]);
  assert.equal(result.score, null);
  assert.equal(result.band, 'UNKNOWN');
  assert.match(result.summary, /No issues found/);
  assert.match(formatReadinessForAgent(result), /Ask the user to confirm/);
});

test('a blocker deducts 18 points', () => {
  const result = report([issue({ priority: 'Blocker' })]);
  assert.equal(result.score, 82);
  assert.equal(result.band, 'CAUTION');
  assert.equal(result.factors[0].id, 'blockers');
  assert.equal(result.factors[0].impact, 18);
});

test('a blocker that is also a high bug is only counted once', () => {
  const result = report([issue({ priority: 'Highest', issueType: 'Bug' })]);
  assert.equal(result.factors.length, 1);
  assert.equal(result.factors[0].id, 'blockers');
  assert.equal(result.score, 82);
});

test('several risk factors stack and are sorted by impact', () => {
  const result = report([
    issue({ key: 'PAY-1', priority: 'Blocker' }),
    issue({ key: 'PAY-2', issueType: 'Incident', priority: 'High' }),
    issue({ key: 'PAY-3', issueType: 'Bug', priority: 'High' }),
    issue({ key: 'PAY-4', duedate: '2026-12-01' }),
    issue({ key: 'PAY-5', updated: '2026-11-01T00:00:00Z' }),
    issue({ key: 'PAY-6', assignee: null, priority: 'High' }),
  ]);
  assert.equal(result.factors[0].id, 'blockers');
  const impact = result.factors.reduce((sum, factor) => sum + factor.impact, 0);
  assert.equal(result.score, 100 - impact);
  assert.equal(result.score, 52);
  assert.equal(result.band, 'AT_RISK');
  assert.ok(result.topRisks.length <= 3);
});

test('overdue open issues deduct 3 points each, capped at 9', () => {
  const overdue = ['PAY-1', 'PAY-2', 'PAY-3', 'PAY-4'].map((key) =>
    issue({ key, duedate: '2026-12-01' }),
  );
  const result = report(overdue);
  const factor = result.factors.find((item) => item.id === 'overdue');
  assert.equal(factor.count, 4);
  assert.equal(factor.impact, 9);
});

test('stale in-progress issues are detected after 14 days without updates', () => {
  const result = report([issue({ updated: '2026-11-01T00:00:00Z' })]);
  assert.equal(result.factors.find((item) => item.id === 'stale').impact, 2);
});

test('unfinished blocking links are a risk factor', () => {
  const result = report([
    issue({ blockedBy: [{ key: 'PAY-9', summary: 'Unfinished', status: 'In Progress', done: false }] }),
  ]);
  assert.equal(result.factors.find((item) => item.id === 'blocked_links').impact, 6);
});

test('normalizeIssue extracts fields, links and done state from Jira REST shape', () => {
  const normalized = normalizeIssue({
    key: 'PAY-7',
    fields: {
      summary: 'Payment retry loop',
      status: { name: 'In Progress', statusCategory: { key: 'indeterminate' } },
      issuetype: { name: 'Bug' },
      priority: { name: 'High' },
      labels: ['release-blocker'],
      assignee: { displayName: 'Zacky' },
      updated: '2026-12-01T00:00:00Z',
      issuelinks: [
        {
          type: { name: 'Blocks' },
          inwardIssue: { key: 'PAY-8', fields: { summary: 'DB migration', status: { name: 'Open', statusCategory: { key: 'new' } } } },
        },
      ],
    },
  });
  assert.equal(normalized.key, 'PAY-7');
  assert.equal(normalized.issueType, 'Bug');
  assert.equal(normalized.blockedBy[0].key, 'PAY-8');
  assert.equal(normalized.blockedBy[0].done, false);
});

test('band thresholds are stable', () => {
  assert.equal(bandForScore(85).id, 'READY');
  assert.equal(bandForScore(84).id, 'CAUTION');
  assert.equal(bandForScore(70).id, 'CAUTION');
  assert.equal(bandForScore(69).id, 'AT_RISK');
  assert.equal(bandForScore(49).id, 'BLOCKED');
  assert.equal(bandForScore(null).id, 'UNKNOWN');
});
