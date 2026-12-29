# MindOS agent workflow

For this project, the user explicitly authorizes a multi-agent workflow with these model assignments:

- Orchestrator (main agent): `gpt-6.1-sol`, reasoning effort `high`.
- Planner: `gpt-6.1-sol`, reasoning effort `high`.
- Reviewer: `gpt-6.1-sol`, reasoning effort `high`.
- Worker agents: `gpt-6-luna`, reasoning effort `max`.

Use the project agent definitions in `.codex/agents/` for planning, review, and implementation. The main agent coordinates the work and delivers the result. This project-specific authorization overrides the default single-agent workflow for MindOS.

When subagent tools are unavailable, report the limitation honestly; do not claim that delegated work ran or that the active chat's model changed.
