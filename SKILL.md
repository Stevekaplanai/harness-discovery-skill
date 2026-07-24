---
name: harness-discovery
description: Find every MCP server, skill, plugin, slash command, subagent, and instruction file (CLAUDE.md / AGENTS.md / .cursorrules) sprawled across a machine's AI tools — Claude Code, Claude Desktop, Codex, Cursor, Windsurf, Continue, Gemini CLI, Cline/Roo, Hermes, OpenClaw — plus per-project configs. Use when a user asks where their MCPs / skills / agent configs live, wants to consolidate or migrate their AI tooling between machines or tools, lost configs after a reinstall or fresh machine, or asks "what agent stuff do I have installed?".
---

# Harness Discovery

A developer's real AI-agent harness is never one folder. Every tool invents its
own config home, so MCP servers, skills, plugins, and instruction files end up
sprawled across a dozen locations — and anything a migration or audit doesn't
know about is silently lost. This skill produces **one consolidated, deduped
inventory** of all of it.

## Run the scanner

```
node scripts/discover-harness.mjs
```

Options:

| Flag | Effect |
|---|---|
| `--root <dir>` | Add another home root (repeatable). Use for a second user profile, a mounted backup, or the *other* side of a Windows/WSL split. |
| `--scan <dir>` | Also walk a projects tree (bounded depth) for per-repo configs: `.mcp.json`, `.cursor/mcp.json`, project `CLAUDE.md`/`AGENTS.md`/`.cursorrules`, project skills. |
| `--json` | Machine-readable inventory (for migration tools, dashboards, diffing two machines). |

Cross-environment sprawl is handled automatically: on Linux/WSL the scanner also
checks mounted Windows homes under `/mnt/c/Users/<user>` when they contain agent
tooling. When the user has a WSL distro *and* a Windows home, run once and read
the `Scanned homes:` line to confirm both were seen; add `--root` if one wasn't.

## What it finds, and where

- **MCP servers** — `~/.claude.json` (user scope + per-project entries), `~/.claude/mcp.json`, `~/.codex/config.toml`, `~/.cursor/mcp.json`, Claude Desktop's `claude_desktop_config.json`, Windsurf (`~/.codeium/windsurf/mcp_config.json`), Continue (`~/.continue/config.json`), Gemini CLI (`~/.gemini/settings.json`), Cline/Roo (VS Code `globalStorage`), and per-repo `.mcp.json`.
- **Skills** — `~/.claude/skills/*`, `~/.hermes/skills/*`, project `.claude/skills/*`.
- **Plugins** — `~/.claude/plugins/*` plus `enabledPlugins` in `~/.claude/settings.json`.
- **Slash commands / prompts** — `~/.claude/commands/*`, `~/.codex/prompts/*`.
- **Subagents** — `~/.claude/agents/*`.
- **Instruction files** — `CLAUDE.md`, `AGENTS.md`, `GEMINI.md`, `.cursorrules` in tool homes, the current directory's ancestors, and scanned projects.

## Safety contract (do not weaken)

The scanner prints **names and paths only — never a token, key, header, or any
config value**. It reads configs to list what exists, not to reveal secrets.
The test suite includes leak-canary assertions across every output mode; keep
them green if you modify the script.

## Interpreting results for the user

1. Lead with the totals line, then the surprises — MCPs in tools they forgot
   (Claude Desktop, an old Cursor install), duplicate definitions of the same
   server in multiple tools, project-level configs they thought were global.
2. When the goal is **consolidation**, explain the scope difference for Claude
   Code specifically: servers in `~/.claude.json` were added with
   `claude mcp add` (user scope, machine-local, holds credentials); definitions
   in `~/.claude/mcp.json` or a project `.mcp.json` are portable files.
   Moving a definition is safe; **credential values should never be copied into
   portable files** — re-supply them as environment variables or secrets at the
   destination.
3. When the goal is **migration to a new machine**, run with `--json` on the old
   machine, install tools on the new one, and use the inventory as the checklist;
   re-authenticate each MCP rather than copying token material.
4. A tool listed under `Tools detected` with zero artifacts is normal — it means
   the tool is installed but nothing user-authored was found in it.
