<div align="center">

# 🔎 harness-discovery

**Find every piece of your AI-agent harness. Everywhere. In one command.**

MCP servers, skills, plugins, slash commands, subagents, and instruction files —
sprawled across a dozen tools and two homes on the same machine —
inventoried in seconds, with zero secrets read.

[![Claude Code Skill](https://img.shields.io/badge/Claude%20Code-Skill-FF6A3D)](https://code.claude.com/docs/en/skills)
[![License: MIT](https://img.shields.io/badge/License-MIT-lightgrey.svg)](LICENSE)
[![Extracted from](https://img.shields.io/badge/extracted%20from-AgentHost-0B0D10)](https://agenthost.space)

*Built by [Steve Kaplan](https://github.com/Stevekaplanai) (SteveKaplan.AI) and **Claude** (Anthropic) ·
extracted from [AgentHost](https://agenthost.space) — your whole multi-agent workspace, running 24/7 in your own cloud.*

</div>

---

## Why

Your harness is not one folder. Every AI tool invents its own config home:

- MCP servers hide in `~/.claude.json`, `~/.claude/mcp.json`, `~/.codex/config.toml`, `~/.cursor/mcp.json`, Claude Desktop's `claude_desktop_config.json`, Windsurf, Continue, Gemini CLI, Cline's VS Code globalStorage, and per-repo `.mcp.json`
- Skills, plugins, slash commands, and subagents scatter across `~/.claude/*`, `~/.hermes/*`, and project trees
- Instruction files (`CLAUDE.md`, `AGENTS.md`, `.cursorrules`, `GEMINI.md`) multiply per repo
- A Windows + WSL machine has **two homes**, and your tools disagree about which one is real

**Anything an audit, a migration, or a new laptop doesn't know about is silently lost.**
We learned this the hard way — a fresh volume, a bare box, and a "where did all my
MCPs go?" at 2 a.m. This scanner is the answer, promoted to a tool so it never
happens to anyone twice.

## What it does

```bash
node scripts/discover-harness.mjs
```

```
# Harness discovery inventory
Scanned homes: ~, /mnt/c/Users/you
Tools detected: Claude Code, Claude Desktop, Codex, Cursor

## MCP servers (9)
  - github      [npx]   <- ~/.claude.json (user scope)
  - linear      [http]  <- ~/.claude.json (user scope)
  - playwright  [codex-toml] <- ~/.codex/config.toml
  - figma       [http]  <- ~/.cursor/mcp.json
  - slack       [npx]   <- ~/AppData/Roaming/Claude/claude_desktop_config.json
  ...

## Skills (12) · Plugins (3) · Slash commands (7) · Subagents (2)
## Instruction files (5): CLAUDE.md, AGENTS.md, .cursorrules ...
---
Totals: 9 MCP, 12 skills, 3 plugins, 7 commands, 2 agents, 5 instruction files.
```

| Flag | What it adds |
|---|---|
| `--root <dir>` | Another home to scan — a second profile, a mounted backup, the other side of a Windows/WSL split (auto-detected when visible) |
| `--scan <dir>` | Walk a projects tree for per-repo configs: `.mcp.json`, project `CLAUDE.md`/`AGENTS.md`, project skills |
| `--json` | Machine-readable inventory — diff two machines, feed a migration, build a dashboard |

## The safety contract

**Names and paths only — never a token, key, header, or any config value.**
The scanner reads configs to list what *exists*, not to reveal secrets. The test
suite enforces this with leak-canary assertions across every output mode; if you
extend the scanner, keep them green.

## Use as a Claude Code skill

```bash
git clone https://github.com/Stevekaplanai/harness-discovery-skill.git ~/.claude/skills/harness-discovery
```

Start a new session and ask, in plain words:

> *"Where are all my MCPs?"*
> *"What agent stuff do I have installed on this machine?"*
> *"Help me consolidate my AI tool configs."*
> *"I'm moving to a new laptop — what do I need to bring?"*

The `SKILL.md` teaches Claude to run the scanner, interpret the sprawl, and walk you
through consolidation or migration — including the scope subtlety that bites everyone:
servers added with `claude mcp add` live in credential-bearing `~/.claude.json` and
should be *re-authenticated* at the destination, never copied.

## Layout

```
harness-discovery-skill/
├── SKILL.md                        # what Claude does with it
├── scripts/
│   └── discover-harness.mjs        # the scanner (zero deps, Node 18+)
├── test/
│   └── discover-harness.test.js    # incl. the leak-canary safety tests
├── package.json                    # npm test
└── LICENSE                         # MIT
```

## Provenance

Extracted from **[AgentHost](https://agenthost.space)** — one command moves your whole
multi-agent workspace (Claude Code, Codex, Hermes, OpenClaw) to a 24/7 box in your own
cloud, phone included. Inside AgentHost, this same discovery powers the migration
report's *"also on this machine"* section, so nothing you own gets left behind.
The canonical copy lives in the AgentHost codebase; this repo is synced deliberately.

MIT · © 2026 Steve Kaplan (SteveKaplan.AI) and Claude (Anthropic)
