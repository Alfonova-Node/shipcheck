# Devpost submission draft

**Project name:** ShipCheck
**Tagline:** Release readiness, with evidence.
**Category:** Apps for Software Teams
**Bonus categories:** Best Agents app (Rovo/Assignable agents), Best app with Atlassian MCP

## Inspiration

Release decisions are still made from vibes and a green Jira board. A version can be
"90% done" and still contain an unresolved blocker, an open incident, and a bug blocked
by an unfinished migration. We wanted a tool that answers "can we ship?" with a number
you can defend - and a link to every issue behind it.

## What it does

ShipCheck is a Forge app with one scoring engine and three surfaces:

- **Jira issue panel** - scores the issue's fix version, shows the band, the factor
  breakdown, and clickable evidence for every deducted point.
- **Release Captain (Rovo agent)** - answers "can we ship 2.4.0?" in natural language,
  calling a Forge action and citing the blocking issue keys.
- **ShipCheck MCP** - the same action exposed as an MCP tool, so external agents can ask
  the same question.

## How we built it

- **Forge** with a Node 24 runtime, a Custom UI panel (vanilla JS + esbuild), a Rovo
  action, a Rovo agent, and a Rovo MCP module - all in one app.
- **Jira REST API** via `@forge/api` (`/rest/api/3/search/jql`, paginated).
- A **pure scoring engine** (`src/readiness.js`) with 10 unit tests: each issue is claimed
  by exactly one risk factor (the most severe match), so nothing is double counted.
- Bands: READY 85+, CAUTION 70+, AT RISK 50+, BLOCKED below 50. An empty version is
  UNKNOWN, never a fake 100.

## Challenges

- Jira's search endpoint paginates with `nextPageToken`; we cap at 500 issues so a huge
  version cannot blow the function memory.
- Avoiding double counting: a blocker that is also a high bug must cost 18, not 28.
- Keeping the panel useful in a narrow issue-panel viewport: a compact score ring,
  factor list, and evidence chips instead of a table.

## Accomplishments

- One engine, three surfaces - the same evidence powers the UI, the agent, and MCP.
- A score that is explainable: every point maps to a Jira issue key.
- Graceful honesty: no fix version, no issues, or a bad version name never looks green.

## What we learned

- Rovo actions are just Forge functions with a typed input schema; exposing the same
  action through `rovo:mcp` is a one-line manifest change.
- Custom UI + `@forge/bridge` is enough for a polished panel without a frontend framework.

## What's next

- Confluence release-notes coverage as a factor
- Per-project weights
- Daily readiness digest to Slack/Teams

## Built with

Atlassian Forge, Jira REST API, Rovo, MCP, Node.js 24, JavaScript, esbuild, Custom UI.

## Installation link

`<FORGE_SHARE_LINK>` - generate from the developer console (Distribution > Sharing) after
`forge deploy -e production`. The app id is
`ari:cloud:ecosystem::app/f4487975-56ad-4c9c-bdcf-8241619c7de2`.

## Live validation

The scoring engine was run against a real Jira Cloud site through the same Search API the
app uses:

- `MOBL / Version 1.0` - **83/100, CAUTION** (9 issues, 7 open): 3 overdue issues and 4
  stale in-progress issues.
- `PLAT / Alpha` - **100/100, READY**.

## Demo video

`<VIDEO_URL>` - script in `docs/demo-script.md`.

## Repo

https://github.com/Alfonova-Node/shipcheck
