// Discovery scanner (scripts/discover-harness.mjs): proves it FINDS harness
// artifacts sprawled across many tools/locations AND -- the security invariant --
// never prints a secret VALUE (it reads configs to list names, not to reveal keys).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SCRIPT = path.join(import.meta.dirname, "..", "scripts", "discover-harness.mjs");

function buildSprawl() {
  const R = fs.mkdtempSync(path.join(import.meta.dirname, ".discover-"));
  const w = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
  const d = (p) => fs.mkdirSync(p, { recursive: true });
  d(path.join(R, ".claude/skills/pdf-tools")); d(path.join(R, ".claude/skills/writer"));
  d(path.join(R, ".claude/commands/deploy")); d(path.join(R, ".claude/agents/reviewer"));
  d(path.join(R, ".claude/plugins/obsidian"));
  w(path.join(R, ".claude/mcp.json"), JSON.stringify({ mcpServers: { filesystem: { command: "npx" } } }));
  w(path.join(R, ".claude/settings.json"), JSON.stringify({ enabledPlugins: { "brand-kit@mp": true, "off@mp": false } }));
  w(path.join(R, ".claude.json"), JSON.stringify({
    mcpServers: { github: { command: "npx", env: { GITHUB_TOKEN: "ghp_LEAKCANARY_A" } },
                  linear: { type: "http", url: "https://mcp.linear.app", headers: { Authorization: "Bearer LEAKCANARY_B" } } },
    projects: { "/home/x/p1": { mcpServers: { sentry: { url: "https://mcp.sentry.dev" } } } } }));
  w(path.join(R, ".codex/AGENTS.md"), "x"); d(path.join(R, ".codex/prompts/review"));
  w(path.join(R, ".codex/config.toml"), "[mcp_servers.playwright]\ncommand=\"npx\"\n[mcp_servers.playwright.env]\nKEY=\"LEAKCANARY_C\"\n");
  w(path.join(R, ".cursor/mcp.json"), JSON.stringify({ mcpServers: { figma: { url: "https://f", headers: { "X-Api-Key": "LEAKCANARY_D" } } } }));
  w(path.join(R, ".config/Claude/claude_desktop_config.json"), JSON.stringify({ mcpServers: { slack: { command: "npx", env: { SLACK_TOKEN: "xoxb-LEAKCANARY_E" } } } }));
  d(path.join(R, "projects/repoA/.claude/skills/localskill"));
  w(path.join(R, "projects/repoA/CLAUDE.md"), "x");
  w(path.join(R, "projects/repoA/.mcp.json"), JSON.stringify({ mcpServers: { postgres: { command: "npx", env: { PG: "LEAKCANARY_F" } } } }));
  return R;
}

function run(R, extra = []) {
  const res = spawnSync("node", [SCRIPT, ...extra], {
    env: { ...process.env, HOME: R, USERPROFILE: R, XDG_CONFIG_HOME: path.join(R, ".config") },
    cwd: R, encoding: "utf8",
  });
  return res.stdout || "";
}

test("discovery finds MCPs/skills/plugins across every tool + location", () => {
  const R = buildSprawl();
  try {
    const out = run(R, ["--scan", path.join(R, "projects")]);
    for (const mcp of ["filesystem", "github", "linear", "sentry", "playwright", "figma", "slack", "postgres"]) {
      assert.ok(out.includes(mcp), `MCP '${mcp}' must be discovered`);
    }
    for (const skill of ["pdf-tools", "writer", "localskill"]) assert.ok(out.includes(skill), `skill '${skill}'`);
    assert.ok(out.includes("brand-kit@mp"), "enabled plugin discovered");
    assert.ok(!out.includes("off@mp"), "disabled plugin not listed as enabled");
    assert.ok(out.includes("Claude Desktop") && out.includes("Cursor") && out.includes("Codex"), "tools detected");
  } finally { fs.rmSync(R, { recursive: true, force: true }); }
});

test("discovery NEVER prints a secret value (reads names, not keys)", () => {
  const R = buildSprawl();
  try {
    for (const flags of [[], ["--json"], ["--scan", path.join(R, "projects")]]) {
      const out = run(R, flags);
      assert.doesNotMatch(out, /LEAKCANARY_[A-F]|ghp_LEAKCANARY|xoxb-LEAKCANARY|Bearer LEAKCANARY/,
        `no secret value may appear (flags: ${flags.join(" ") || "none"})`);
    }
  } finally { fs.rmSync(R, { recursive: true, force: true }); }
});

test("--json emits a machine-readable inventory the packer can consume", () => {
  const R = buildSprawl();
  try {
    const out = run(R, ["--json", "--scan", path.join(R, "projects")]);
    const inv = JSON.parse(out);
    assert.ok(Array.isArray(inv.mcpServers) && inv.mcpServers.length >= 8, "mcpServers array present");
    assert.ok(inv.mcpServers.every((m) => m.name && m.source && !JSON.stringify(m).match(/LEAKCANARY/)), "entries carry name+source, no values");
    assert.ok(Array.isArray(inv.skills) && Array.isArray(inv.instructions), "skills + instructions arrays present");
  } finally { fs.rmSync(R, { recursive: true, force: true }); }
});
