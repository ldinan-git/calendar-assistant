// A tiny static file server with no dependencies, only Node itself.
//   node scripts/serve.mjs [folder] [port]
// Serves the built app (default: ./dist) and opens it in the browser. The packaged zip uses this same file.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { join, extname, normalize, resolve } from "node:path";
import { exec } from "node:child_process";

const root = resolve(process.argv[2] || "dist");
const startPort = Number(process.argv[3] || 5173);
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

function listen(port) {
  server.once("error", (e) => {
    if (e.code === "EADDRINUSE" && port < startPort + 20) listen(port + 1);
    else throw e;
  });
  server.listen(port, "127.0.0.1", () => {
    const url = `http://localhost:${port}/`;
    console.log(`\n  Tessera is running.\n\n  Finished app:  ${url}\n  New app:       ${url}fresh.html\n  Demo script:   ${url}demo.html\n\n  Press Ctrl+C to stop.\n`);
    const open = process.platform === "win32" ? `start "" "${url}"` : process.platform === "darwin" ? `open "${url}"` : `xdg-open "${url}"`;
    if (!process.env.NO_OPEN && !process.argv.includes("--no-open")) exec(open, () => {});
  });
}
listen(startPort);
