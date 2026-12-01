---
name: omniroute
description: Install, start, configure and use OmniRoute, the open-source AI gateway that exposes one OpenAI-compatible endpoint (http://localhost:20128/v1) in front of ~390 LLM providers with automatic fallback. Use when the user mentions OmniRoute (or "OminiRoute"), wants an AI router/gateway, wants to add LLM provider keys behind one endpoint, or wants to send a prompt through OmniRoute.
---

# OmniRoute

OmniRoute (npm package `omniroute`, MIT, https://github.com/cheaper-inference/OmniRoute)
is a local server that receives OpenAI/Anthropic-format requests and routes them to
configured providers (API keys, free tiers, subscriptions, local models), with
automatic fallback, quotas, cost tracking and a web dashboard.

- Dashboard: `http://localhost:20128`
- OpenAI-compatible API: `http://localhost:20128/v1`
- Data (SQLite, logs, generated secrets): `$DATA_DIR`

## 1. Install

Requires Node `>=22.22.2 <23` or `>=24 <27` (check with `node -v`).

```bash
npm install -g omniroute        # or: npm install omniroute  then use `npx omniroute`
omniroute --version
```

## 2. Start safely

The packaged `.env` ships `INITIAL_PASSWORD=CHANGEME` (publicly known) and listens on
`0.0.0.0` with no API key required. Always override both:

```bash
export DATA_DIR="$HOME/.omniroute"                 # where state lives
export INITIAL_PASSWORD="$(openssl rand -hex 12)"  # dashboard password, shown once — tell the user
export OMNIROUTE_SERVER_HOST=127.0.0.1             # loopback only
mkdir -p "$DATA_DIR"
omniroute serve --no-open --no-tray --daemon
curl -s localhost:20128/api/health                 # expect {"status":"ok",...}
```

Keep the same `DATA_DIR` exported for every later `omniroute` command, or the CLI
will look at a different store. Stop with `omniroute stop`.
If the server must be reachable from other machines, set `REQUIRE_API_KEY=true` instead
of binding loopback.

## 3. Add providers

```bash
omniroute providers available --search groq        # browse the ~390 catalog entries
omniroute providers available --category noauth    # providers that need no key
echo "$KEY" | omniroute providers add groq --credential-stdin --yes
omniroute providers add uncloseai --no-credential --yes   # keyless provider
omniroute providers list
omniroute providers test-all
omniroute providers edit <name> --active           # re-enable one marked inactive after a failed test
```

Never put a key on the command line (`--credential`) or in chat; use
`--credential-stdin` / `--credential-env`, or the dashboard.

Do not set up the `web-cookie` providers (they reuse a logged-in web account or
subscription) without warning the user that this can break the service's terms and
get the account suspended. Official API keys do not have that problem.

## 4. Use it

```bash
curl -s localhost:20128/v1/chat/completions -H 'content-type: application/json' \
  -d '{"model":"<provider>/<model>","messages":[{"role":"user","content":"Bonjour"}]}'
omniroute chat "Bonjour"            # one-shot prompt via the CLI
omniroute simulate "Bonjour"        # dry run: which provider would be picked
omniroute combo --help              # fallback chains across several providers
```

Model ids are `<provider-id-or-alias>/<model>`, e.g. `groq/llama-3.3-70b-versatile`.
`/v1/models` and `omniroute models` need an OmniRoute API key (HTTP 401 otherwise);
chat completions work without one while `REQUIRE_API_KEY=false`.

Other tools: `omniroute setup-cursor|setup-aider|setup-continue|setup-opencode|...`
write config for those clients. For Claude Code, use the `omniroute-claude-setup` skill.

## Troubleshooting

- `fetch failed` / 502 from every provider: OmniRoute cannot reach the internet.
  Behind an HTTPS proxy, Node's built-in fetch ignores `HTTPS_PROXY` unless the server
  is started with `NODE_USE_ENV_PROXY=1` (Node >= 22.21), plus `NODE_EXTRA_CA_CERTS`
  if the proxy re-signs TLS. In a sandbox with an egress allowlist, the provider host
  must be allowed: check with `curl -sI https://<provider-host>`.
- `model_cooldown` / `rate_limit_error`: the provider just failed and is cooling down
  for `reset_seconds`; wait or add another provider/combo.
- `omniroute doctor` and `omniroute logs` for anything else.
