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

https://developer.atlassian.com/console/install/f4487975-56ad-4c9c-bdcf-8241619c7de2?signature=AYABeC5eOvioCKLS6G763NsW7IwAAAADAAdhd3Mta21zAEthcm46YXdzOmttczp1cy13ZXN0LTI6NzA5NTg3ODM1MjQzOmtleS83MDVlZDY3MC1mNTdjLTQxYjUtOWY5Yi1lM2YyZGNjMTQ2ZTcAuAECAQB4CxqLTo9l4lqXuFjNim1xJM%2Bp%2F3TVP9xHS2BrU5DRRucBBaZ1KgneOnkKkN%2BpI52lawAAAH4wfAYJKoZIhvcNAQcGoG8wbQIBADBoBgkqhkiG9w0BBwEwHgYJYIZIAWUDBAEuMBEEDKnxlYMZucottjWOuwIBEIA71Zx61qbwH7%2Fv%2FlKQMOi3HJoL2pWEtG6TN%2BFLqYsCLJc8lXkRSVOMcd4f9wb7PberxCibEk2Z8%2FDxu0UAB2F3cy1rbXMAS2Fybjphd3M6a21zOmV1LXdlc3QtMTo3MDk1ODc4MzUyNDM6a2V5LzQ2MzBjZTZiLTAwYzMtNGRlMi04NzdiLTYyN2UyMDYwZTVjYwC4AQICAHi9bVMAkme4qVQX1fQHo6ePw3H40A7cGfz7yrmSfBWMXgEe0cXV2AE3fkV8FWLIjEd9AAAAfjB8BgkqhkiG9w0BBwagbzBtAgEAMGgGCSqGSIb3DQEHATAeBglghkgBZQMEAS4wEQQMrToctnR98a3exxjMAgEQgDt%2FC3pdxFqoQ0YJ%2B51m8dWuao5G%2FEXZ71aVGJRTO1w89dE%2B2SGRMQmUpiEg8GJt5RVaFxKQhwPSFC%2F0wgAHYXdzLWttcwBLYXJuOmF3czprbXM6dXMtZWFzdC0xOjcwOTU4NzgzNTI0MzprZXkvNmMxMjBiYTAtNGNkNS00OTg1LWI4MmUtNDBhMDQ5NTJjYzU3ALgBAgIAeDYASx0XCjkny4iLV6vz%2BKtEGSGT6kdt0QRpkn6D%2FlVEAYC6%2Fn5QitL1NWs6LtuAyM0AAAB%2BMHwGCSqGSIb3DQEHBqBvMG0CAQAwaAYJKoZIhvcNAQcBMB4GCWCGSAFlAwQBLjARBAwUuWOPT999XkaHViUCARCAO7Vv4wgbTYdvb8f9YPkvA1fNHMtCn55P3364yTWjP1kp2qCX8V59zTPPEJ9Lo79oXl7IS6eU1a28v8jAAgAAAAAMAAAQAAAAAAAAAAAAAAAAAIhkSIwYu2TPFdOXmZQyYYD%2F%2F%2F%2F%2FAAAAAQAAAAAAAAAAAAAAAQAAADKNokiXwAJSS9MwC2V6H38haK83pDy20qRmkLBXsdfLZImmM%2B88Mu9Flbgkar3lCicKnJ1XVqlIkGAXn2oODD8r0vs%3D&product=jira

## Live validation

The scoring engine was run against a real Jira Cloud site through the same Search API the
app uses:

- `MOBL / Version 1.0` - **83/100, CAUTION** (9 issues, 7 open): 3 overdue issues and 4
  stale in-progress issues.
- `PLAT / Alpha` - **100/100, READY**.

## Demo video

https://alfonova-node.github.io/shipcheck/demo/demo.mp4 (95 seconds, narrated). The slide
deck is at `docs/demo/slides.html`; the script is in `docs/demo-script.md`.

## Repo

https://github.com/Alfonova-Node/shipcheck
