// A tiny static file server with no dependencies, only Node itself.
//   node serve.mjs [folder] [port] [start page] [--no-open] [--no-ollama]
//   e.g.  node serve.mjs app 5173 fresh.html
// Serves the built app (default folder: ./dist), opens it in the browser, and gets a local model ready if it can:
//   - Ollama running            -> uses it
//   - Ollama installed, stopped -> starts it
//   - no model downloaded       -> asks before downloading one (about 2 GB)
//   - Ollama not installed      -> carries on; the app uses its built-in rules and still works
// The packaged zip and `npm start` use this same file.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, normalize, resolve } from "node:path";
import { exec, spawn } from "node:child_process";
import { createInterface } from "node:readline";

const args = process.argv.slice(2).filter((a) => !a.startsWith("--"));
const flags = process.argv.slice(2).filter((a) => a.startsWith("--"));
const root = resolve(args[0] || "dist");
const startPort = Number(args[1] || 5173);
const startPage = args[2] || "";
const OLLAMA = process.env.OLLAMA_URL || "http://localhost:11434";
const MODEL = process.env.OLLAMA_MODEL || "llama3.2";
const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json", ".svg": "image/svg+xml", ".md": "text/markdown; charset=utf-8", ".png": "image/png", ".ico": "image/x-icon",
};

const server = createServer(async (req, res) => {
  try {
    let path = decodeURIComponent(new URL(req.url, "http://x").pathname);
    if (path.endsWith("/")) path += "index.html";
    const file = join(root, normalize(path).replace(/^([/\\]\.\.)+/, ""));
    if (!file.startsWith(root)) throw new Error("outside root");
    if (!(await stat(file)).isFile()) throw new Error("not a file");
    res.writeHead(200, { "Content-Type": TYPES[extname(file).toLowerCase()] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain" });
    res.end("Not found");
  }
});

/* ------------------------------ Ollama ------------------------------ */
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function models() {
  try {
    const res = await fetch(`${OLLAMA}/api/tags`, { signal: AbortSignal.timeout(1500) });
    return (await res.json()).models.map((m) => m.name);
  } catch {
    return null; // not reachable
  }
}

const ask = (q) =>
  new Promise((resolveAnswer) => {
    if (!process.stdin.isTTY) return resolveAnswer("n");
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    rl.question(q, (a) => {
      rl.close();
      resolveAnswer(a.trim().toLowerCase());
    });
  });

function run(cmd, cmdArgs, opts) {
  return new Promise((resolveRun) => {
    const p = spawn(cmd, cmdArgs, { shell: process.platform === "win32", ...opts });
    p.on("error", () => resolveRun(false));
    p.on("exit", (code) => resolveRun(code === 0));
  });
}

async function prepareOllama() {
  let have = await models();
  if (!have) {
    // installed but not running? try to start it
    const installed = await run("ollama", ["--version"], { stdio: "ignore" });
    if (!installed) {
      console.log("  Model:  Ollama is not installed, so Tessera uses its built-in rules. Everything still works.");
      console.log("          (For a live model: install Ollama from https://ollama.com, then run this again.)\n");
      return;
    }
    console.log("  Model:  starting Ollama...");
    spawn("ollama", ["serve"], { detached: true, stdio: "ignore", windowsHide: true, shell: process.platform === "win32" }).unref();
    for (let i = 0; i < 20 && !(have = await models()); i++) await sleep(750);
    if (!have) {
      console.log("  Model:  Ollama didn't start in time, so Tessera uses its built-in rules.\n");
      return;
    }
  }
  if (have.length === 0) {
    const a = await ask(`  Model:  Ollama has no model yet. Download ${MODEL} (about 2 GB, once)? [y/N] `);
    if (a === "y" || a === "yes") {
      const ok = await run("ollama", ["pull", MODEL], { stdio: "inherit" });
      have = ok ? await models() : [];
    }
    if (!have || have.length === 0) {
      console.log("  Model:  no model downloaded, so Tessera uses its built-in rules. (Later: ollama pull " + MODEL + ")\n");
      return;
    }
  }
  console.log(`  Model:  Ollama is ready (${have[0]}). Tessera will use it for free-form text.\n`);
}

/* ------------------------------ start ------------------------------ */
function listen(port) {
  server.once("error", (e) => {
    if (e.code === "EADDRINUSE" && port < startPort + 20) listen(port + 1);
    else throw e;
  });
  server.listen(port, "127.0.0.1", async () => {
    const base = `http://localhost:${port}/`;
    const url = base + startPage;
    console.log(`\n  Tessera is running.\n\n  Opening:       ${url}\n  Finished app:  ${base}\n  New app:       ${base}fresh.html\n  Demo script:   ${base}demo.html\n\n  Press Ctrl+C to stop.\n`);
    const open = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
    if (!process.env.NO_OPEN && !flags.includes("--no-open")) exec(open, () => {});
    if (!flags.includes("--no-ollama")) await prepareOllama();
  });
}
listen(startPort);
