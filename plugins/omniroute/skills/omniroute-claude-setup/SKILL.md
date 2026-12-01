---
name: omniroute-claude-setup
description: Point Claude Code at a local or remote OmniRoute server so its requests go through OmniRoute's providers and fallback chains. Use when the user wants to run Claude Code through OmniRoute, create Claude Code profiles per OmniRoute model, or undo that setup.
---

# Claude Code through OmniRoute

Prerequisite: an OmniRoute server running and with at least one working provider
(see the `omniroute` skill; check `curl -s localhost:20128/api/health`).

Claude Code talks to OmniRoute through two environment variables:

- `ANTHROPIC_BASE_URL` = the server **root**, e.g. `http://localhost:20128`
  (no `/v1`: Claude Code appends `/v1/messages` itself)
- `ANTHROPIC_AUTH_TOKEN` = an OmniRoute API key, or any placeholder such as
  `omniroute-no-auth` when the server runs with `REQUIRE_API_KEY=false`

Pick one of three ways, from least to most permanent.

## A. One session (recommended to try it)

```bash
omniroute launch                         # local server on port 20128
omniroute launch --remote http://192.168.0.15:20128 --token "$OMNIROUTE_API_KEY"
omniroute launch -- --model groq/llama-3.3-70b-versatile   # extra args go to `claude`
```

`launch` strips any inherited `ANTHROPIC_*` variables, sets the two above and starts
`claude`. Nothing is written to disk.

## B. One profile per model

```bash
omniroute setup-claude --dry-run         # show what would be written
omniroute setup-claude --only glm,kimi   # only models whose id contains these
omniroute launch --profile <name>
```

Profiles go to `~/.claude/profiles/<name>/` and are selected via `CLAUDE_CONFIG_DIR`,
so the user's normal `~/.claude` setup is left untouched. Inside a container the
command refuses to write unless given `--allow-container-write`; only pass it when the
user wants profiles in that container.

## C. Manual / project-wide

Shell only:

```bash
export ANTHROPIC_BASE_URL=http://localhost:20128
export ANTHROPIC_AUTH_TOKEN=omniroute-no-auth
claude
```

Or in a project's `.claude/settings.local.json` (not committed; keep keys out of
`settings.json`):

```json
{ "env": { "ANTHROPIC_BASE_URL": "http://localhost:20128", "ANTHROPIC_AUTH_TOKEN": "omniroute-no-auth" } }
```

Ask the user before editing their global `~/.claude/settings.json`: it would send every
Claude Code session, in every project, through OmniRoute.

## Check and undo

- In Claude Code, `/status` shows the base URL in use.
- Undo: exit the `launch` session, `unset ANTHROPIC_BASE_URL ANTHROPIC_AUTH_TOKEN`,
  remove the `env` block, or delete `~/.claude/profiles/<name>`.

## Caveats to tell the user

- Quality and tool-use support depend on the model OmniRoute routes to; small free
  models often handle Claude Code's tool calls poorly.
- Routing Claude Code through a provider that reuses a Claude.ai subscription or web
  cookies may violate that service's terms. Prefer official API keys.
- Do not change `ANTHROPIC_BASE_URL` inside a managed cloud Claude Code session:
  it controls the session's own model connection.
