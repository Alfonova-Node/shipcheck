#!/usr/bin/env node
/**
 * Live smoke test against a real Jira site, without the Forge runtime.
 *
 * Usage:
 *   ATLASSIAN_EMAIL=you@example.com ATLASSIAN_API_TOKEN=... \
 *   JIRA_SITE=your-site.atlassian.net node scripts/live-report.mjs PAY 2.4.0
 *
 * This calls the same Jira Search API the Forge app uses, then runs the exact
 * same scoring engine, so you can validate the report on real data before
 * deploying.
 */
import { computeReadiness, formatReadinessForAgent } from '../src/readiness.js';

const [projectKey, versionName] = process.argv.slice(2);
const site = process.env.JIRA_SITE;
const email = process.env.ATLASSIAN_EMAIL;
const token = process.env.ATLASSIAN_API_TOKEN;

if (!projectKey || !versionName || !site || !email || !token) {
  console.error('Usage: JIRA_SITE=... ATLASSIAN_EMAIL=... ATLASSIAN_API_TOKEN=... node scripts/live-report.mjs <PROJECT> <VERSION>');
  process.exit(2);
}

const auth = `Basic ${Buffer.from(`${email}:${token}`).toString('base64')}`;
const jql = `project = "${projectKey}" AND fixVersion = "${versionName}" ORDER BY priority DESC, updated ASC`;

const response = await fetch(`https://${site}/rest/api/3/search/jql`, {
  method: 'POST',
  headers: {
    Authorization: auth,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({
    jql,
    maxResults: 100,
    fields: ['summary', 'status', 'priority', 'issuetype', 'assignee', 'updated', 'duedate', 'created', 'labels', 'issuelinks'],
  }),
});

if (!response.ok) {
  console.error(`Jira search failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
  process.exit(1);
}

const data = await response.json();
const report = computeReadiness({ projectKey, versionName, issues: data.issues || [] });
console.log(formatReadinessForAgent(report));
console.error(`\n(${data.issues?.length || 0} issues fetched from ${site})`);
