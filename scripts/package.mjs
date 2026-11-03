// Builds a self-contained folder (and a zip, if the system can make one) that anyone can run without
// installing anything but Node.js (or Python as a fallback). Ollama is optional and used if present.
//   npm run package
// Output: release/tessera/  and  release/tessera.zip
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";

const out = join("release", "tessera");
try {
  rmSync("release", { recursive: true, force: true });
} catch (e) {
  console.error("\nCould not clear the release folder (" + e.code + "). It is usually in use: close any open Tessera window (a start-*.bat / serve.mjs run from release/tessera), then run this again.");
  process.exit(1);
}
mkdirSync(join(out, "app"), { recursive: true });

console.log("Building...");
execSync("npx vite build", { stdio: "inherit" });
cpSync("dist", join(out, "app"), { recursive: true });
cpSync("documentation", join(out, "documentation"), { recursive: true });
copyFileSync("scripts/serve.mjs", join(out, "serve.mjs"));
copyFileSync("README.md", join(out, "PROJECT-README.md"));

const readme = `TESSERA: calendar agent (class project)
========================================

TO RUN IT

  Windows:      double-click   start-finished.bat   (the completed app)
                or             start-new.bat        (the blank app, for showing setup)
  Mac / Linux:  open a terminal in this folder and run
                  sh start.sh          (completed app)
                  sh start.sh new      (blank app)
  PowerShell:   powershell -ExecutionPolicy Bypass -File .\\Start-Finished.ps1
                powershell -ExecutionPolicy Bypass -File .\\Start-New.ps1

It opens in your browser at http://localhost:5173/. Press Ctrl+C in the terminal window to stop.

You need Node.js (https://nodejs.org) OR Python 3. Nothing else, no pip or npm installs, and no internet.

THE PAGES
  http://localhost:5173/             the completed app
  http://localhost:5173/fresh.html   the same app, starting blank
  http://localhost:5173/demo.html    the step-by-step demo script (copy buttons)
  http://localhost:5173/summary.html the walkthrough and all documentation

A LIVE MODEL IS OPTIONAL
  With Node.js, the launcher looks for Ollama (https://ollama.com):
    - running                -> Tessera uses it
    - installed but stopped  -> the launcher starts it
    - no model downloaded    -> it asks before downloading one (llama3.2, about 2 GB, once)
    - not installed          -> Tessera uses its built-in rules. Everything still works.
  (With the Python fallback, Tessera still uses Ollama if it is already running.)
  Add ?dev=1 to a page address (for example http://localhost:5173/fresh.html?dev=1) to see which one is answering
  and to view the LLM trace.

WHAT TO READ
  documentation/13-planning-chat.md       the earlier planning chat, with my annotations (the chat PDF is in documentation/evidence)
  documentation/11-steering-log.md        how the project was built with an AI, and where it was redirected
  documentation/12-prompt-iterations.md   the prompts, before and after, with real outputs
  documentation/10-demo-script.md         the demo
  PROJECT-README.md                       the project overview
  app/                                    the built web app (this is what gets served)
`;
writeFileSync(join(out, "README.txt"), readme);

// ---- Windows double-click launchers (.bat): no PowerShell execution policy to fight ----
const bat = (page, label) =>
  [
    "@echo off",
    `title Tessera (${label})`,
    'cd /d "%~dp0"',
    `where node >nul 2>nul && (node serve.mjs app 5173 ${page} & goto :eof)`,
    `where python >nul 2>nul && (start "" http://localhost:5173/${page} & python -m http.server 5173 --bind 127.0.0.1 --directory app & goto :eof)`,
    "echo Please install Node.js (https://nodejs.org) or Python 3, then run this again.",
    "pause",
    "",
  ].join("\r\n");
writeFileSync(join(out, "start-finished.bat"), bat("", "completed app"));
writeFileSync(join(out, "start-new.bat"), bat("fresh.html", "blank app"));

// ---- PowerShell versions ----
const ps = (page, label) =>
  [
    `# Tessera: ${label}`,
    "# If Windows says scripts are disabled, run it like this instead:",
    `#   powershell -ExecutionPolicy Bypass -File .\\${page ? "Start-New" : "Start-Finished"}.ps1`,
    "Set-Location -LiteralPath $PSScriptRoot",
    "if (Get-Command node -ErrorAction SilentlyContinue) {",
    `    node serve.mjs app 5173 ${page}`.trimEnd(),
    "} elseif (Get-Command python -ErrorAction SilentlyContinue) {",
    `    Start-Process "http://localhost:5173/${page}"`,
    "    python -m http.server 5173 --bind 127.0.0.1 --directory app",
    "} else {",
    '    Write-Host "Please install Node.js (https://nodejs.org) or Python 3, then run this again."',
    "}",
    "",
  ].join("\r\n");
writeFileSync(join(out, "Start-Finished.ps1"), ps("", "completed app"));
writeFileSync(join(out, "Start-New.ps1"), ps("fresh.html", "blank app"));

// ---- Mac / Linux ----
writeFileSync(
  join(out, "start.sh"),
  [
    "#!/bin/sh",
    "# sh start.sh        completed app",
    "# sh start.sh new    blank app",
    'cd "$(dirname "$0")"',
    'PAGE=""; [ "$1" = "new" ] && PAGE="fresh.html"',
    'if command -v node >/dev/null 2>&1; then exec node serve.mjs app 5173 $PAGE; fi',
    "if command -v python3 >/dev/null 2>&1; then",
    '  (sleep 1; (open "http://localhost:5173/$PAGE" || xdg-open "http://localhost:5173/$PAGE") >/dev/null 2>&1) &',
    "  exec python3 -m http.server 5173 --bind 127.0.0.1 --directory app",
    "fi",
    "echo 'Please install Node.js (https://nodejs.org) or Python 3, then run this again.'",
    "",
  ].join("\n")
);

// a zip, using whatever the OS provides
try {
  if (process.platform === "win32") {
    execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${out}' -DestinationPath 'release/tessera.zip' -Force"`, { stdio: "inherit" });
  } else {
    execSync("zip -qr tessera.zip tessera", { cwd: "release", stdio: "inherit" });
  }
  console.log("\nCreated release/tessera.zip");
} catch {
  console.log("\nCould not create a zip automatically. Zip the folder release/tessera yourself.");
}
console.log(existsSync(join(out, "app", "index.html")) ? "Folder ready: release/tessera" : "Build output missing");
