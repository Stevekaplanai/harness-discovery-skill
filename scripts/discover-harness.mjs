#!/usr/bin/env node
// harness-discovery: find every piece of your AI-agent harness, everywhere.
// Extracted from AgentHost (https://agenthost.space) and open-sourced under MIT.
// Built by Steve Kaplan (SteveKaplan.AI) and Claude (Anthropic).
//
// The problem: an agent developer's real harness is NOT one folder. MCP servers,
// skills, plugins, and instruction files sprawl across a dozen tools (Claude Code,
// Claude Desktop, Codex, Cursor, Windsurf, Continue, Cline, Gemini CLI, Hermes,
// OpenClaw) and across BOTH a Windows home and a WSL home on the same machine.
// "If the migration doesn't know a location exists, it silently drops it." This
// scanner enumerates every known location, reads what's there, and prints ONE
// consolidated, deduped inventory so nothing is invisible.
//
// SAFETY: prints NAMES and PATHS only -- never a token, key, header, or any config
// VALUE. It reads configs to list what exists, not to reveal secrets.
//
// Usage:
//   node scripts/discover-harness.mjs                 # scan default homes + CWD tree
//   node scripts/discover-harness.mjs --root <dir>    # add another home root (repeatable; e.g. a WSL or Windows home)
//   node scripts/discover-harness.mjs --scan <dir>    # also scan a projects tree for per-repo configs (bounded depth)
//   node scripts/discover-harness.mjs --json          # machine-readable inventory for tooling

import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Exported API for programmatic use (migration tools, dashboards):
//   discoverHarness({ roots?, scanDirs?, cwdWalk? }) -> inventory object
// CLI flags map onto the same options; see the usage banner above.

export function discoverHarness(opts = {}) {
  const extraRoots = opts.roots || [];
  const scanDirs = opts.scanDirs || [];
  const cwdWalk = opts.cwdWalk !== false;
// ---- helpers (all fail-soft; a missing/unreadable/unparseable file is just absent) ----
const readJson = (p) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; } };
const readText = (p) => { try { return fs.readFileSync(p, "utf8"); } catch { return null; } };
const isFile = (p) => { try { return fs.statSync(p).isFile(); } catch { return false; } };
const isDir = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const subdirs = (p) => { try { return fs.readdirSync(p, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name); } catch { return []; } };
// short display path: collapse a home prefix to ~ so the report is readable + not machine-specific
const disp = (p) => {
  for (const r of allRoots) if (p.startsWith(r + path.sep) || p === r) return "~" + p.slice(r.length);
  return p;
};
// MCP servers can be keyed under mcpServers (Claude/Cursor/Continue) or servers/mcp.servers (VS Code) -- normalize.
function extractMcp(obj) {
  if (!obj || typeof obj !== "object") return [];
  const map = obj.mcpServers || obj.servers || (obj.mcp && obj.mcp.servers) || null;
  if (!map || typeof map !== "object") return [];
  return Object.keys(map).map((name) => {
    const s = map[name] || {};
    const transport = s.url ? "http" : s.type === "sse" ? "sse" : s.command || (s.type || "?");
    return { name, transport };
  });
}

// ---- roots: every home we should look under ----
const home = os.homedir();
const roots = [home, ...extraRoots];
// Cross-environment: a Windows user running under WSL (or vice-versa) has TWO homes.
// Auto-add the mounted Windows Users dir when we're on Linux/WSL, and the WSL distro
// homes when we can see them -- best-effort, silently skipped if absent.
try {
  if (process.platform === "linux") {
    for (const u of subdirs("/mnt/c/Users")) {
      const p = `/mnt/c/Users/${u}`;
      if (isDir(path.join(p, ".claude")) || isDir(path.join(p, ".codex")) || isDir(path.join(p, ".cursor"))) roots.push(p);
    }
  }
} catch {}
const allRoots = [...new Set(roots)];

// Platform app-data dirs (Claude Desktop, VS Code, etc. don't live under ~/.<tool>).
function appDataDirs(root) {
  const out = [];
  if (process.platform === "win32") {
    out.push(process.env.APPDATA || path.join(root, "AppData", "Roaming"));
  } else if (process.platform === "darwin") {
    out.push(path.join(root, "Library", "Application Support"));
  } else {
    out.push(process.env.XDG_CONFIG_HOME || path.join(root, ".config"));
    // WSL reading a Windows home: its Roaming AppData
    if (isDir(path.join(root, "AppData", "Roaming"))) out.push(path.join(root, "AppData", "Roaming"));
  }
  return out;
}

// ---- the location catalog: where each tool stores what ----
// Each collector pushes into the shared inventory. name is the tool label.
const inv = { mcpServers: [], skills: [], plugins: [], commands: [], agents: [], instructions: [], scannedRoots: allRoots.map(disp), tools: [] };
const seen = (kind, key) => { const s = (seen[kind] = seen[kind] || new Set()); if (s.has(key)) return true; s.add(key); return false; };
function addMcp(list, source) { for (const m of list) { if (seen("mcp", m.name + "|" + m.transport + "|" + source)) continue; inv.mcpServers.push({ ...m, source }); } }
function addNames(kind, names, source) { for (const n of names) { if (seen(kind, n + "|" + source)) continue; inv[kind].push({ name: n, source }); } }
function addFile(kind, p) { const d = disp(p); if (seen(kind, d)) return; inv[kind].push({ path: d }); }
function noteTool(label, where) { inv.tools.push({ tool: label, at: disp(where) }); }

for (const root of allRoots) {
  // --- Claude Code (~/.claude + ~/.claude.json) ---
  const claudeDir = path.join(root, ".claude");
  if (isDir(claudeDir)) {
    noteTool("Claude Code", claudeDir);
    addNames("skills", subdirs(path.join(claudeDir, "skills")), disp(path.join(claudeDir, "skills")));
    addNames("commands", subdirs(path.join(claudeDir, "commands")), disp(path.join(claudeDir, "commands")));
    addNames("agents", subdirs(path.join(claudeDir, "agents")), disp(path.join(claudeDir, "agents")));
    addNames("plugins", subdirs(path.join(claudeDir, "plugins")).filter((d) => d !== "cache"), disp(path.join(claudeDir, "plugins")));
    addMcp(extractMcp(readJson(path.join(claudeDir, "mcp.json"))), disp(path.join(claudeDir, "mcp.json")));
    if (isFile(path.join(claudeDir, "CLAUDE.md"))) addFile("instructions", path.join(claudeDir, "CLAUDE.md"));
    const st = readJson(path.join(claudeDir, "settings.json"));
    if (st && st.enabledPlugins) addNames("plugins", Object.keys(st.enabledPlugins).filter((k) => st.enabledPlugins[k] === true), disp(path.join(claudeDir, "settings.json")) + " (enabled)");
  }
  const claudeJson = readJson(path.join(root, ".claude.json"));
  if (claudeJson) {
    noteTool("Claude Code (user config)", path.join(root, ".claude.json"));
    addMcp(extractMcp(claudeJson), disp(path.join(root, ".claude.json")) + " (user scope)");
    // Per-project MCP + instruction references live under .projects{}
    const projs = claudeJson.projects && typeof claudeJson.projects === "object" ? claudeJson.projects : {};
    for (const [proj, cfg] of Object.entries(projs)) {
      addMcp(extractMcp(cfg), `~/.claude.json project ${path.basename(proj)}`);
    }
  }

  // --- Codex (~/.codex) ---
  const codexDir = path.join(root, ".codex");
  if (isDir(codexDir)) {
    noteTool("Codex", codexDir);
    if (isFile(path.join(codexDir, "AGENTS.md"))) addFile("instructions", path.join(codexDir, "AGENTS.md"));
    addNames("commands", subdirs(path.join(codexDir, "prompts")), disp(path.join(codexDir, "prompts")) + " (prompts)");
    // config.toml mcp_servers: a light TOML scan for [mcp_servers.<name>] headers (no values read)
    const toml = readText(path.join(codexDir, "config.toml"));
    if (toml) {
      const names = [...toml.matchAll(/^\s*\[\[?mcp_servers\.([A-Za-z0-9_.-]+?)(?:\.[a-z]+)?\]\]?\s*$/gm)].map((m) => m[1]);
      addMcp([...new Set(names)].map((n) => ({ name: n, transport: "codex-toml" })), disp(path.join(codexDir, "config.toml")));
    }
  }

  // --- Hermes / OpenClaw (AgentHost already migrates these; list for completeness) ---
  if (isDir(path.join(root, ".hermes"))) { noteTool("Hermes", path.join(root, ".hermes")); addNames("skills", subdirs(path.join(root, ".hermes", "skills")), "~/.hermes/skills"); }
  if (isDir(path.join(root, ".openclaw"))) noteTool("OpenClaw", path.join(root, ".openclaw"));

  // --- Cursor (~/.cursor) ---
  if (isDir(path.join(root, ".cursor"))) {
    noteTool("Cursor", path.join(root, ".cursor"));
    addMcp(extractMcp(readJson(path.join(root, ".cursor", "mcp.json"))), "~/.cursor/mcp.json");
    addNames("instructions", subdirs(path.join(root, ".cursor", "rules")).length ? ["(cursor rules dir)"] : [], "~/.cursor/rules");
  }
  // --- Windsurf / Codeium (~/.codeium/windsurf) ---
  const wsMcp = path.join(root, ".codeium", "windsurf", "mcp_config.json");
  if (isFile(wsMcp)) { noteTool("Windsurf", path.dirname(wsMcp)); addMcp(extractMcp(readJson(wsMcp)), "~/.codeium/windsurf/mcp_config.json"); }
  // --- Continue (~/.continue) ---
  const contCfg = path.join(root, ".continue", "config.json");
  if (isFile(contCfg)) { noteTool("Continue", path.dirname(contCfg)); addMcp(extractMcp(readJson(contCfg)), "~/.continue/config.json"); }
  // --- Gemini CLI (~/.gemini) ---
  if (isDir(path.join(root, ".gemini"))) {
    noteTool("Gemini CLI", path.join(root, ".gemini"));
    if (isFile(path.join(root, ".gemini", "GEMINI.md"))) addFile("instructions", path.join(root, ".gemini", "GEMINI.md"));
    addMcp(extractMcp(readJson(path.join(root, ".gemini", "settings.json"))), "~/.gemini/settings.json");
  }

  // --- app-data locations (Claude Desktop, VS Code MCP) ---
  for (const ad of appDataDirs(root)) {
    const cd = path.join(ad, "Claude", "claude_desktop_config.json");
    if (isFile(cd)) { noteTool("Claude Desktop", path.dirname(cd)); addMcp(extractMcp(readJson(cd)), disp(cd)); }
    // Cline / Roo Code store MCP settings under VS Code globalStorage
    for (const codeDir of ["Code", "Code - Insiders", "VSCodium"]) {
      const gs = path.join(ad, codeDir, "User", "globalStorage");
      for (const ext of subdirs(gs)) {
        const settings = path.join(gs, ext, "settings", "cline_mcp_settings.json");
        if (isFile(settings)) { noteTool("Cline/Roo (VS Code)", path.dirname(settings)); addMcp(extractMcp(readJson(settings)), disp(settings)); }
      }
    }
  }
}

// ---- project-tree scan: per-repo configs (.mcp.json, .claude/, CLAUDE.md, AGENTS.md, .cursor) ----
function scanProject(dir, depth) {
  if (depth < 0) return;
  const base = path.basename(dir);
  if (["node_modules", ".git", "__pycache__", "dist", "build", ".next", ".venv"].includes(base)) return;
  addMcp(extractMcp(readJson(path.join(dir, ".mcp.json"))), disp(path.join(dir, ".mcp.json")));
  addMcp(extractMcp(readJson(path.join(dir, ".cursor", "mcp.json"))), disp(path.join(dir, ".cursor", "mcp.json")));
  for (const f of ["CLAUDE.md", "AGENTS.md", ".cursorrules"]) if (isFile(path.join(dir, f))) addFile("instructions", path.join(dir, f));
  if (isDir(path.join(dir, ".claude", "skills"))) addNames("skills", subdirs(path.join(dir, ".claude", "skills")), disp(path.join(dir, ".claude", "skills")) + " (project)");
  for (const d of subdirs(dir)) scanProject(path.join(dir, d), depth - 1);
}
// walk UP from CWD for the nearest project configs (common case: you run this inside a repo)
let up = process.cwd();
for (let i = 0; cwdWalk && i < 6; i++) {
  for (const f of ["CLAUDE.md", "AGENTS.md", ".cursorrules", ".mcp.json"]) if (isFile(path.join(up, f))) addFile(f.includes("mcp") ? "instructions" : "instructions", path.join(up, f));
  addMcp(extractMcp(readJson(path.join(up, ".mcp.json"))), disp(path.join(up, ".mcp.json")));
  const parent = path.dirname(up); if (parent === up) break; up = parent;
}
for (const d of scanDirs) if (isDir(d)) scanProject(path.resolve(d), 3);

  return inv;
}

// ---- CLI ----------------------------------------------------------------------
const isMain = import.meta.url === new URL("file://" + process.argv[1]).href
  || (process.argv[1] || "").endsWith("discover-harness.mjs");
if (isMain) {
const args = process.argv.slice(2);
const asJson = args.includes("--json");
const extraRoots = [];
const scanDirs = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === "--root" && args[i + 1]) extraRoots.push(args[i + 1]);
  if (args[i] === "--scan" && args[i + 1]) scanDirs.push(args[i + 1]);
}
const inv = discoverHarness({ roots: extraRoots, scanDirs });
if (asJson) {
  process.stdout.write(JSON.stringify(inv, null, 2) + "\n");
} else {
  const line = (label, arr, fmt) => {
    console.log(`\n## ${label} (${arr.length})`);
    if (!arr.length) { console.log("  (none found)"); return; }
    for (const x of arr) console.log("  - " + fmt(x));
  };
  console.log("# Harness discovery inventory");
  console.log("Names and paths only -- no secret values are read or printed.");
  console.log("\nScanned homes: " + inv.scannedRoots.join(", "));
  console.log("Tools detected: " + (inv.tools.length ? [...new Set(inv.tools.map((t) => t.tool))].join(", ") : "(none)"));
  line("MCP servers", inv.mcpServers, (m) => `${m.name}  [${m.transport}]  <- ${m.source}`);
  line("Skills", inv.skills, (s) => `${s.name}  <- ${s.source}`);
  line("Plugins", inv.plugins, (p) => `${p.name}  <- ${p.source}`);
  line("Slash commands / prompts", inv.commands, (c) => `${c.name}  <- ${c.source}`);
  line("Subagents", inv.agents, (a) => `${a.name}  <- ${a.source}`);
  line("Instruction files (CLAUDE.md / AGENTS.md / rules)", inv.instructions, (f) => f.path);
  console.log("\n---");
  console.log(`Totals: ${inv.mcpServers.length} MCP, ${inv.skills.length} skills, ${inv.plugins.length} plugins, ${inv.commands.length} commands, ${inv.agents.length} agents, ${inv.instructions.length} instruction files.`);
  console.log("Re-run with --json for machine-readable output, or --scan <projects-dir> to include per-repo configs.");
}
}
