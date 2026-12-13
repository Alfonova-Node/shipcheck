import api, { route } from '@forge/api';

const ISSUE_FIELDS = [
  'summary',
  'status',
  'priority',
  'issuetype',
  'assignee',
  'updated',
  'duedate',
  'created',
  'labels',
  'issuelinks',
];

function escapeJql(value) {
  return String(value).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

async function readJson(response, what) {
  if (!response.ok) {
    const body = await response.text();
    throw new Error(`${what} failed with HTTP ${response.status}: ${body.slice(0, 300)}`);
  }
  return response.json();
}

/**
 * Fetch every issue of a fix version (paginated). Capped at 500 issues so a
 * huge version cannot blow the Forge function memory or timeout budget.
 */
export async function fetchVersionIssues(projectKey, versionName) {
  const jql = `project = "${escapeJql(projectKey)}" AND fixVersion = "${escapeJql(
    versionName,
  )}" ORDER BY priority DESC, updated ASC`;
  const issues = [];
  let nextPageToken;

  do {
    const body = {
      jql,
      maxResults: 100,
      fields: ISSUE_FIELDS,
      ...(nextPageToken ? { nextPageToken } : {}),
    };
    const response = await api.asApp().requestJira(route`/rest/api/3/search/jql`, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const data = await readJson(response, 'Jira search');
    issues.push(...(data.issues || []));
    nextPageToken = data.isLast ? undefined : data.nextPageToken;
  } while (nextPageToken && issues.length < 500);

  return issues;
}

export async function fetchIssueContext(issueKey) {
  const response = await api
    .asApp()
    .requestJira(
      route`/rest/api/3/issue/${issueKey}?fields=summary,status,fixVersions,project,issuetype`,
    );
  const data = await readJson(response, 'Jira issue');
  return {
    key: data.key,
    summary: data.fields?.summary || '',
    status: data.fields?.status?.name || '',
    projectKey: data.fields?.project?.key || null,
    projectName: data.fields?.project?.name || null,
    versions: (data.fields?.fixVersions || []).map((version) => ({
      id: version.id,
      name: version.name,
      released: Boolean(version.released),
      releaseDate: version.releaseDate || null,
    })),
  };
}

export async function fetchProjectVersions(projectKey) {
  const response = await api
    .asApp()
    .requestJira(route`/rest/api/3/project/${projectKey}/versions`);
  const data = await readJson(response, 'Jira versions');
  return data
    .map((version) => ({
      id: version.id,
      name: version.name,
      released: Boolean(version.released),
      releaseDate: version.releaseDate || null,
    }))
    .sort((a, b) => String(b.name).localeCompare(String(a.name), undefined, { numeric: true }));
}
