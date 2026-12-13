# ShipCheck

**Release readiness, with evidence.**

ShipCheck is an Atlassian Forge app that answers the question every release manager asks:
_"Can we ship this version?"_ - and then shows exactly which Jira issues are holding it back.

It ships three surfaces from one scoring engine:

| Surface | What it does |
| --- | --- |
| **Jira issue panel** | Shows the readiness score for the issue's fix version, with a factor breakdown and clickable evidence. |
| **Rovo agent - Release Captain** | Answers "can we ship 2.4.0?" in natural language, citing the blocking issue keys. |
| **Rovo MCP tool** | Exposes `get-release-readiness` to any MCP-compatible client, so external agents can ask the same question. |

One engine, three ways to ask. No dashboards to maintain, no status meeting required.

## Demo

- 95-second narrated demo: https://alfonova-node.github.io/shipcheck/demo/demo.mp4
- Support: https://alfonova-node.github.io/shipcheck/support.html
- Privacy policy: https://alfonova-node.github.io/shipcheck/privacy.html
- Terms of service: https://alfonova-node.github.io/shipcheck/terms.html

---

## Why

Release decisions are usually made from vibes and a green Jira board. But a version can be
"90% done" and still contain one unresolved blocker, an open incident, and three bugs blocked
by an unfinished migration. ShipCheck turns that hidden context into a number you can defend,
with a link to every issue behind it.

## How the score works

Start at 100 and deduct for each risk factor. Every deducted issue is claimed by exactly one
factor (the most severe match), so nothing is double counted.

| Factor | Deduction | Cap |
| --- | --- | --- |
| Unresolved release blockers (Blocker/Highest or `blocker` label) | -18 each | -45 |
| Open incidents | -12 each | -24 |
| Open high-priority bugs | -10 each | -30 |
| Issues blocked by unfinished work | -6 each | -18 |
| Overdue open issues | -3 each | -9 |
| In progress, no update for 14+ days | -2 each | -8 |
| Unassigned high-priority issues | -3 each | -6 |

Bands: **READY** (85-100), **CAUTION** (70-84), **AT RISK** (50-69), **BLOCKED** (0-49).
An empty version returns **UNKNOWN** rather than a fake 100 - a wrong version name should
never look like a green light.

## Architecture

```
Jira REST API (search/jql, issue, project versions)
        |
        v
src/jira.js  --->  src/readiness.js  (pure scoring engine, 10 unit tests)
                        |
        +---------------+----------------+
        |               |                |
  Jira issue panel   Rovo action     Rovo MCP tool
  (Custom UI)        (Release        (same action,
                     Captain)        external clients)
```

- `src/readiness.js` - pure, deterministic scoring + normalization. No Forge imports, fully unit tested.
- `src/jira.js` - paginated Jira REST access through `@forge/api`.
- `src/index.js` - resolver for the panel, plus the Rovo action/MCP handler.
- `static/panel/` - vanilla JS Custom UI, bundled with esbuild. No framework, no runtime deps.

## Local development

```bash
npm install
npm test        # 10 unit tests for the scoring engine
npm run build   # bundle the Custom UI
```

## Deploy

The app is registered as `ari:cloud:ecosystem::app/f4487975-56ad-4c9c-bdcf-8241619c7de2`.

```bash
# 1. Log in (email + API token from https://id.atlassian.com/manage-profile/security/api-tokens)
forge login

# 2. Deploy to the development environment, then install on a Jira site
forge deploy
forge install --site your-site.atlassian.net --product Jira

# 3. Promote to production when ready
forge deploy -e production
```

## Validate against real Jira data

`scripts/live-report.mjs` calls the same Search API and the same scoring engine without
the Forge runtime, so you can check a report on a real version before deploying:

```bash
JIRA_SITE=your-site.atlassian.net \
ATLASSIAN_EMAIL=you@example.com ATLASSIAN_API_TOKEN=... \
node scripts/live-report.mjs MOBL "Version 1.0"
```

Example output from a real Jira Cloud site:

```
MOBL / Version 1.0 - CAUTION (83/100)
...
PLAT / Alpha - READY (100/100)
```

Requires `read:jira-work` and `read:jira-user` scopes. ShipCheck only reads Jira data;
it stores nothing and sends nothing to third parties.

## Using it

1. Open any Jira issue that has a **fix version**.
2. The ShipCheck panel scores that version.
3. In Rovo, ask the **Release Captain** agent: _"Can we ship 2.4.0?"_
4. Or connect the **ShipCheck MCP** tool to your own agent.

## Roadmap

- Confluence release-notes coverage as a scoring factor
- Per-project weight settings
- Slack/Teams digest of the daily readiness delta
