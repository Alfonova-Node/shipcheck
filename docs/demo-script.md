# Demo video script (2:30)

The hackathon asks for a demo video. Keep it under three minutes and show the app doing real work.

## 0:00 - 0:20 - The problem

> "Every release manager has asked this question: can we ship? Jira says 90% done.
> But 90% done is not the same as safe to ship."

Show a Jira version with a blocker, an incident, and a bug blocked by a migration.

## 0:20 - 0:50 - The panel

Open an issue with a fix version. The ShipCheck panel shows **83/100 - CAUTION** for
MOBL Version 1.0.

> "ShipCheck scores the whole version, not this one issue. 9 points for three overdue
> issues, 8 for four stale in-progress issues. Every point links back to the issue that
> caused it."

Click one evidence chip - the Jira issue opens.

## 0:50 - 1:30 - Rovo agent

Open Rovo, chat with **Release Captain**:

> "Can we ship MOBL 1.0?"

The agent calls `get-release-readiness` and answers:

> "Ship with caution - 83/100. Three issues are overdue: MOBL-18, MOBL-16, MOBL-14.
> Four are in progress with no update for 14+ days: MOBL-27, MOBL-17, MOBL-15, MOBL-13."

Point out: the agent never guesses; the action returns the evidence.

## 1:30 - 2:05 - MCP

Show the same tool in an external MCP client (Claude/Cursor):

> "get-release-readiness for MOBL Version 1.0"

> "This is the bonus: the same action is an MCP tool, so any agent - inside or outside
> Atlassian - can ask ShipCheck."

## 2:05 - 2:25 - How it is built

Quick cut to code:

> "One pure scoring engine with 10 unit tests, three surfaces. Custom UI, a Rovo action,
> and a Rovo MCP module - all in one Forge app."

## 2:25 - 2:30 - Close

> "ShipCheck: release readiness with evidence. Ship with confidence, not vibes."

## Recording checklist

- 1080p, clear voiceover, no copyrighted music.
- Show real Jira data - judges reward genuine use.
- Keep the score and issue keys readable; zoom the panel.
- Show the Rovo agent and the MCP tool in the same video (two bonus categories).
