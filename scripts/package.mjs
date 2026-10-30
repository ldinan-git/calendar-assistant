// Builds a self-contained folder (and a zip, if the system can make one) that anyone can run without
// installing anything but Node.js (or Python as a fallback).
//   npm run package
// Output: release/tessera/  and  release/tessera.zip
import { execSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync, copyFileSync } from "node:fs";
import { join } from "node:path";

const out = join("release", "tessera");
rmSync("release", { recursive: true, force: true });
mkdirSync(join(out, "app"), { recursive: true });

console.log("Building...");
execSync("npx vite build", { stdio: "inherit" });
cpSync("dist", join(out, "app"), { recursive: true });
cpSync("documentation", join(out, "documentation"), { recursive: true });
copyFileSync("scripts/serve.mjs", join(out, "serve.mjs"));
copyFileSync("README.md", join(out, "PROJECT-README.md"));

const readme = `TESSERA: calendar agent (class project)
========================================

TO RUN IT (pick one):

  Windows:      double-click  start.bat
  Mac / Linux:  open a terminal in this folder and run   sh start.sh

It opens in your browser at http://localhost:5173/
Press Ctrl+C in the terminal window to stop it.

You need Node.js (https://nodejs.org) OR Python 3 installed. Nothing else, and no internet.

THE PAGES
  http://localhost:5173/             the finished product
  http://localhost:5173/fresh.html   the same app, starting blank
  http://localhost:5173/demo.html    the step-by-step demo script (copy buttons)
  http://localhost:5173/summary.html the walkthrough and all documentation

A MODEL IS OPTIONAL
  If Ollama (https://ollama.com) is running locally with a model such as llama3.2, Tessera uses it.
  If not, it silently uses its built-in rules and everything still works. Add ?dev=1 to a page address
  (for example http://localhost:5173/fresh.html?dev=1) to see which one is answering and to view the LLM trace.

WHAT TO READ
  documentation/11-steering-log.md        how the project was built with an AI, and where it was redirected
  documentation/12-prompt-iterations.md   the prompts, before and after, with real outputs
  documentation/10-demo-script.md         the demo
  PROJECT-README.md                       the project overview
  app/                                    the built web app (this is what gets served)
`;
writeFileSync(join(out, "README.txt"), readme);

writeFileSync(
  join(out, "start.bat"),
  [
    "@echo off",
    "cd /d \"%~dp0\"",
    "where node >nul 2>nul && (node serve.mjs app 5173 & goto :eof)",
    "where python >nul 2>nul && (start \"\" http://localhost:5173/ & python -m http.server 5173 --bind 127.0.0.1 --directory app & goto :eof)",
    "echo Please install Node.js (https://nodejs.org) or Python 3, then run this again.",
    "pause",
    "",
  ].join("\r\n")
);
writeFileSync(
  join(out, "start.sh"),
  [
    "#!/bin/sh",
    "cd \"$(dirname \"$0\")\"",
    "if command -v node >/dev/null 2>&1; then exec node serve.mjs app 5173; fi",
    "if command -v python3 >/dev/null 2>&1; then",
    "  (sleep 1; (open http://localhost:5173/ || xdg-open http://localhost:5173/) >/dev/null 2>&1) &",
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
