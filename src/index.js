import Resolver from '@forge/resolver';
import { computeReadiness, formatReadinessForAgent } from './readiness.js';
import { fetchIssueContext, fetchProjectVersions, fetchVersionIssues } from './jira.js';

const resolverInstance = new Resolver();

resolverInstance.define('getIssueContext', async (req) => {
  const issueKey = req.payload?.issueKey;
  if (!issueKey) throw new Error('issueKey is required');
  return fetchIssueContext(issueKey);
});

resolverInstance.define('getVersions', async (req) => {
  const projectKey = req.payload?.projectKey;
  if (!projectKey) throw new Error('projectKey is required');
  return fetchProjectVersions(projectKey);
});

resolverInstance.define('getReadiness', async (req) => {
  const { projectKey, versionName } = req.payload || {};
  if (!projectKey || !versionName) throw new Error('projectKey and versionName are required');
  const issues = await fetchVersionIssues(projectKey, versionName);
  return computeReadiness({ projectKey, versionName, issues });
});

export const resolver = resolverInstance.getDefinitions();

function inferProjectKey(payload, context) {
  return (
    payload?.projectKey ||
    context?.jira?.projectKey ||
    context?.projectKey ||
    null
  );
}

/**
 * Rovo action + MCP tool handler. Returns a readable report that an agent can
 * quote, including the issue keys behind every deducted point.
 */
export async function readinessAction(payload = {}, context = {}) {
  const versionName = payload.versionName;
  const projectKey = inferProjectKey(payload, context);

  if (!versionName) {
    return 'ShipCheck needs a version name, for example "2.4.0". Ask the user which version to assess.';
  }
  if (!projectKey) {
    return 'ShipCheck needs a Jira project key. Ask the user which project the version belongs to.';
  }

  const issues = await fetchVersionIssues(projectKey, versionName);
  const report = computeReadiness({ projectKey, versionName, issues });
  return formatReadinessForAgent(report);
}
