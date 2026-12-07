// npm run host: the demo as a public web service (what Render runs). Serves the pages from dist/, so run `npm run build` first.
//   PORT                 set by the host (default 8788)
//   HOST                 default 0.0.0.0 (all interfaces, which a host needs)
//   CONNECTOR_API_KEY    the connector's static key; random per start if unset (Muse signs in with issued tokens and never uses it)
//   PUBLIC_BASE_URL      the public address; defaults to https://$RENDER_EXTERNAL_HOSTNAME on Render
//   ALLOWED_HOSTS        optional, comma-separated: only accept these Host headers. Off by default (see HOSTING.md)
import { existsSync } from "node:fs";
import { randomBytes } from "node:crypto";
import { fileURLToPath } from "node:url";
import { startDemo } from "./server.js";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
if (!existsSync(dist + "muse.html")) {
  console.error("There is no build to serve. Run `npm run build` first (the Render build command does this).");
  process.exit(1);
}

const port = Number(process.env.PORT || 8788);
const host = process.env.HOST || "0.0.0.0";
const external = process.env.RENDER_EXTERNAL_HOSTNAME;
const publicBaseUrl = process.env.PUBLIC_BASE_URL || (external ? `https://${external}` : undefined);
const allowedHosts = process.env.ALLOWED_HOSTS ? process.env.ALLOWED_HOSTS.split(",").map((h) => h.trim()).filter(Boolean) : undefined;
const apiKey = process.env.CONNECTOR_API_KEY || randomBytes(16).toString("hex");

let demo;
try {
  demo = await startDemo({ port, host, apiKey, ui: "static", staticDir: dist, publicBaseUrl, allowedHosts });
} catch (e) {
  if (e && e.code === "EADDRINUSE") {
    console.error(`Port ${port} is already in use.`);
    process.exit(1);
  }
  throw e;
}

const det = await demo.ollama.detect();
console.log(`calendar-agent is up on port ${demo.port}${publicBaseUrl ? ` (public address ${publicBaseUrl})` : ""}`);
console.log(`Rule interpretation: ${det.available ? `Ollama, model ${det.model}` : "built-in fixtures (no Ollama on this host, which is expected)"}`);

const stop = async () => {
  await demo.close();
  process.exit(0);
};
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
